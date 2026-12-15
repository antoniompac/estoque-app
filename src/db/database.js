import { returnedQty } from '../utils/activity.js';
import { splitNotePhotos } from '../utils/analysis.js';
import { roundQty } from '../utils/numbers.js';

const DB_NAME = 'EstoqueDB';
const DB_VERSION = 3;
const STORES = ['products', 'history', 'suppliers', 'notePhotos', 'usage'];

export function openDB(factory = indexedDB, name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (!db.objectStoreNames.contains('products')) {
        db.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('history')) {
        const history = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        history.createIndex('productId', 'productId');
      }
      if (!db.objectStoreNames.contains('suppliers')) {
        db.createObjectStore('suppliers', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('notePhotos')) {
        db.createObjectStore('notePhotos', { keyPath: 'receiptId' });
      }
      if (!db.objectStoreNames.contains('usage')) {
        const usage = db.createObjectStore('usage', { keyPath: 'id', autoIncrement: true });
        usage.createIndex('productId', 'productId');
      }
      const history = tx.objectStore('history');
      if (!history.indexNames.contains('receiptId')) history.createIndex('receiptId', 'receiptId');

      // Versões antigas guardavam a foto da nota repetida em cada item: passa a ficar uma por nota.
      if (event.oldVersion > 0 && event.oldVersion < 3) {
        const all = history.getAll();
        all.onsuccess = () => {
          const { rows, photos } = splitNotePhotos(all.result);
          const photoStore = tx.objectStore('notePhotos');
          for (const p of photos) photoStore.put(p);
          for (const r of rows) history.put(r);
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const req = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const newReceiptId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function createStore(db) {
  const run = (stores, mode, fn) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      Promise.resolve(fn(tx)).then(
        (value) => {
          result = value;
        },
        (error) => {
          try {
            tx.abort();
          } catch {
            // a transação já terminou
          }
          reject(error);
        },
      );
    });

  // Soma (ou tira) do estoque de um produto sem deixar negativo. Produto apagado é ignorado.
  async function addToStock(products, productId, delta) {
    const product = await req(products.get(productId));
    if (!product) return null;
    await req(products.put({ ...product, currentQty: Math.max(0, roundQty(product.currentQty + delta)) }));
    return product;
  }

  // Muda o estoque; se diminuiu, registra a diferença como baixa (uso do material).
  const changeStock = (id, compute, date) =>
    run(['products', 'usage'], 'readwrite', async (tx) => {
      const products = tx.objectStore('products');
      const product = await req(products.get(id));
      if (!product) throw new Error('Produto não encontrado.');
      const next = Math.max(0, roundQty(compute(product.currentQty)));
      const used = roundQty(product.currentQty - next);
      await req(products.put({ ...product, currentQty: next }));
      if (used > 0) {
        await req(
          tx.objectStore('usage').add({ productId: id, productName: product.name, qty: used, date, createdAt: Date.now() }),
        );
      }
    });

  async function dropPhotoIfUnused(tx, receiptId) {
    if (!receiptId) return;
    const left = await req(tx.objectStore('history').index('receiptId').count(receiptId));
    if (left === 0) await req(tx.objectStore('notePhotos').delete(receiptId));
  }

  const store = {
    cloud: false,

    async loadAll() {
      const [products, purchases, suppliers, usage, notePhotos] = await Promise.all([
        store.listProducts(),
        store.listPurchases(),
        store.listSuppliers(),
        store.listUsage(),
        store.listNotePhotos(),
      ]);
      return { products, purchases, suppliers, usage, notePhotos, offline: false };
    },

    addProduct: ({
      name,
      minQty,
      currentQty = 0,
      photo = null,
      preferredBrand = '',
      packageSize = '',
      kind = 'insumo',
      color = '',
      code = '',
      purchaseType = '',
    }) =>
      run(['products'], 'readwrite', (tx) =>
        req(
          tx.objectStore('products').add({
            name,
            minQty,
            currentQty,
            photo,
            preferredBrand,
            packageSize,
            kind,
            color,
            code,
            purchaseType,
            createdAt: Date.now(),
          }),
        ),
      ),

    updateProduct: (id, changes) =>
      run(['products'], 'readwrite', async (tx) => {
        const store = tx.objectStore('products');
        const current = await req(store.get(id));
        await req(store.put({ ...current, ...changes, id }));
      }),

    setStock: (id, value, date) => changeStock(id, () => value, date),

    adjustStock: (id, delta, date) => changeStock(id, (current) => current + delta, date),

    deleteProduct: (id) =>
      run(['products'], 'readwrite', (tx) => req(tx.objectStore('products').delete(id))),

    listProducts: () =>
      run(['products'], 'readonly', (tx) => req(tx.objectStore('products').getAll())),

    // Desfaz uma retirada: o registro sai do histórico e o estoque volta.
    deleteUsage: (id) =>
      run(['products', 'usage'], 'readwrite', async (tx) => {
        const usage = tx.objectStore('usage');
        const old = await req(usage.get(id));
        if (!old) throw new Error('Esse registro já foi excluído.');
        await req(usage.delete(id));
        await addToStock(tx.objectStore('products'), old.productId, returnedQty(old));
      }),

    listUsage: () => run(['usage'], 'readonly', (tx) => req(tx.objectStore('usage').getAll())),

    addSupplier: ({ name, excludedBrands = [] }) =>
      run(['suppliers'], 'readwrite', (tx) =>
        req(tx.objectStore('suppliers').add({ name, excludedBrands })),
      ),

    updateSupplier: (id, changes) =>
      run(['suppliers'], 'readwrite', async (tx) => {
        const store = tx.objectStore('suppliers');
        const current = await req(store.get(id));
        await req(store.put({ ...current, ...changes, id }));
      }),

    deleteSupplier: (id) =>
      run(['suppliers'], 'readwrite', (tx) => req(tx.objectStore('suppliers').delete(id))),

    listSuppliers: () =>
      run(['suppliers'], 'readonly', (tx) => req(tx.objectStore('suppliers').getAll())),

    addPurchase: ({
      productId,
      qty,
      unitCost,
      date,
      brand = '',
      packageSize = '',
      supplierId = null,
      supplierName = null,
      photo = null,
      noteNumber = '',
      receiptId = null,
    }) =>
      run(['products', 'history', 'notePhotos'], 'readwrite', async (tx) => {
        const product = await req(tx.objectStore('products').get(productId));
        if (!product) throw new Error('Produto não encontrado.');
        const receipt = receiptId ?? (photo ? newReceiptId() : null);
        if (photo) await req(tx.objectStore('notePhotos').put({ receiptId: receipt, photo }));
        await req(
          tx.objectStore('history').add({
            productId,
            productName: product.name,
            brand,
            packageSize,
            supplierId,
            supplierName,
            noteNumber,
            receiptId: receipt,
            qty,
            unitCost,
            total: qty * unitCost,
            date,
          }),
        );
        await addToStock(tx.objectStore('products'), productId, qty);
      }),

    addPurchases: ({ date, supplierId = null, supplierName = null, photo = null, noteNumber = '', items }) =>
      run(['products', 'history', 'notePhotos'], 'readwrite', async (tx) => {
        const products = tx.objectStore('products');
        const history = tx.objectStore('history');
        const receiptId = newReceiptId();
        if (photo) await req(tx.objectStore('notePhotos').put({ receiptId, photo }));
        for (const item of items) {
          const product = await req(products.get(item.productId));
          if (!product) throw new Error('Produto não encontrado.');
          await req(
            history.add({
              productId: item.productId,
              productName: product.name,
              brand: item.brand ?? '',
              packageSize: item.packageSize ?? '',
              supplierId,
              supplierName,
              noteNumber,
              receiptId,
              qty: item.qty,
              unitCost: item.unitCost,
              total: item.qty * item.unitCost,
              date,
            }),
          );
          await addToStock(products, item.productId, item.qty);
        }
      }),

    updatePurchase: (id, changes) =>
      run(['products', 'history'], 'readwrite', async (tx) => {
        const history = tx.objectStore('history');
        const products = tx.objectStore('products');
        const old = await req(history.get(id));
        const { photo, ...merged } = { ...old, ...changes, id };
        merged.total = merged.qty * merged.unitCost;

        if (old.productId === merged.productId) {
          if (old.qty !== merged.qty) await addToStock(products, merged.productId, merged.qty - old.qty);
        } else {
          await addToStock(products, old.productId, -old.qty);
          const newProduct = await addToStock(products, merged.productId, merged.qty);
          if (newProduct) merged.productName = newProduct.name;
        }

        await req(history.put(merged));
      }),

    deletePurchase: (id) =>
      run(['products', 'history', 'notePhotos'], 'readwrite', async (tx) => {
        const history = tx.objectStore('history');
        const old = await req(history.get(id));
        await req(history.delete(id));
        await addToStock(tx.objectStore('products'), old.productId, -old.qty);
        await dropPhotoIfUnused(tx, old.receiptId);
      }),

    listPurchases: () =>
      run(['history'], 'readonly', (tx) => req(tx.objectStore('history').getAll())),

    listNotePhotos: () =>
      run(['notePhotos'], 'readonly', (tx) => req(tx.objectStore('notePhotos').getAll())),

    exportAll: () =>
      run(STORES, 'readonly', async (tx) => ({
        version: 3,
        exportedAt: new Date().toISOString(),
        products: await req(tx.objectStore('products').getAll()),
        history: await req(tx.objectStore('history').getAll()),
        suppliers: await req(tx.objectStore('suppliers').getAll()),
        notePhotos: await req(tx.objectStore('notePhotos').getAll()),
        usage: await req(tx.objectStore('usage').getAll()),
      })),

    importAll: (data) => {
      if (!Array.isArray(data?.products) || !Array.isArray(data?.history)) {
        return Promise.reject(new Error('Arquivo de backup inválido.'));
      }
      const list = (key) => (Array.isArray(data?.[key]) ? data[key] : []);
      // Backups antigos têm a foto dentro de cada compra.
      const { rows, photos } = splitNotePhotos(data.history);
      const notePhotos = [...list('notePhotos'), ...photos];
      return run(STORES, 'readwrite', async (tx) => {
        for (const name of STORES) await req(tx.objectStore(name).clear());
        const fill = async (name, items) => {
          const store = tx.objectStore(name);
          for (const item of items) await req(store.put(item));
        };
        await fill('products', data.products);
        await fill('history', rows);
        await fill('suppliers', list('suppliers'));
        await fill('notePhotos', notePhotos);
        await fill('usage', list('usage'));
      });
    },
  };
  return store;
}
