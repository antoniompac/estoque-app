const DB_NAME = 'EstoqueDB';
const DB_VERSION = 2;

export function openDB(factory = indexedDB, name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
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

export function createStore(db) {
  const run = (stores, mode, fn) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      Promise.resolve(fn(tx)).then((value) => {
        result = value;
      }, reject);
    });

  return {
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

    deleteProduct: (id) =>
      run(['products'], 'readwrite', (tx) => req(tx.objectStore('products').delete(id))),

    listProducts: () =>
      run(['products'], 'readonly', (tx) => req(tx.objectStore('products').getAll())),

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
      run(['products', 'history'], 'readwrite', async (tx) => {
        const products = tx.objectStore('products');
        const product = await req(products.get(productId));
        await req(
          tx.objectStore('history').add({
            productId,
            productName: product.name,
            brand,
            packageSize,
            supplierId,
            supplierName,
            photo,
            noteNumber,
            receiptId,
            qty,
            unitCost,
            total: qty * unitCost,
            date,
          }),
        );
        await req(products.put({ ...product, currentQty: product.currentQty + qty }));
      }),

    addPurchases: ({ date, supplierId = null, supplierName = null, photo = null, noteNumber = '', items }) =>
      run(['products', 'history'], 'readwrite', async (tx) => {
        const products = tx.objectStore('products');
        const history = tx.objectStore('history');
        const receiptId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        for (const item of items) {
          const product = await req(products.get(item.productId));
          await req(
            history.add({
              productId: item.productId,
              productName: product.name,
              brand: item.brand ?? '',
              packageSize: item.packageSize ?? '',
              supplierId,
              supplierName,
              photo,
              noteNumber,
              receiptId,
              qty: item.qty,
              unitCost: item.unitCost,
              total: item.qty * item.unitCost,
              date,
            }),
          );
          await req(products.put({ ...product, currentQty: product.currentQty + item.qty }));
        }
      }),

    updatePurchase: (id, changes) =>
      run(['products', 'history'], 'readwrite', async (tx) => {
        const history = tx.objectStore('history');
        const products = tx.objectStore('products');
        const old = await req(history.get(id));
        const merged = { ...old, ...changes, id };
        merged.total = merged.qty * merged.unitCost;

        if (old.productId === merged.productId) {
          if (old.qty !== merged.qty) {
            const product = await req(products.get(merged.productId));
            await req(products.put({ ...product, currentQty: product.currentQty - old.qty + merged.qty }));
          }
        } else {
          const oldProduct = await req(products.get(old.productId));
          if (oldProduct) {
            await req(products.put({ ...oldProduct, currentQty: oldProduct.currentQty - old.qty }));
          }
          const newProduct = await req(products.get(merged.productId));
          await req(products.put({ ...newProduct, currentQty: newProduct.currentQty + merged.qty }));
          merged.productName = newProduct.name;
        }

        await req(history.put(merged));
      }),

    deletePurchase: (id) =>
      run(['products', 'history'], 'readwrite', async (tx) => {
        const history = tx.objectStore('history');
        const products = tx.objectStore('products');
        const old = await req(history.get(id));
        await req(history.delete(id));
        const product = await req(products.get(old.productId));
        if (product) {
          await req(products.put({ ...product, currentQty: product.currentQty - old.qty }));
        }
      }),

    listPurchases: () =>
      run(['history'], 'readonly', (tx) => req(tx.objectStore('history').getAll())),

    exportAll: () =>
      run(['products', 'history', 'suppliers'], 'readonly', async (tx) => ({
        version: 2,
        exportedAt: new Date().toISOString(),
        products: await req(tx.objectStore('products').getAll()),
        history: await req(tx.objectStore('history').getAll()),
        suppliers: await req(tx.objectStore('suppliers').getAll()),
      })),

    importAll: (data) => {
      if (!Array.isArray(data?.products) || !Array.isArray(data?.history)) {
        return Promise.reject(new Error('Arquivo de backup inválido.'));
      }
      const suppliers = Array.isArray(data?.suppliers) ? data.suppliers : [];
      return run(['products', 'history', 'suppliers'], 'readwrite', async (tx) => {
        const productsStore = tx.objectStore('products');
        const historyStore = tx.objectStore('history');
        const suppliersStore = tx.objectStore('suppliers');
        await req(productsStore.clear());
        await req(historyStore.clear());
        await req(suppliersStore.clear());
        for (const item of data.products) await req(productsStore.put(item));
        for (const item of data.history) await req(historyStore.put(item));
        for (const item of suppliers) await req(suppliersStore.put(item));
      });
    },
  };
}
