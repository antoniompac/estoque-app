const DB_NAME = 'EstoqueDB';
const DB_VERSION = 1;

export function openDB(factory = indexedDB, name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
      const history = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
      history.createIndex('productId', 'productId');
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
    addProduct: ({ name, minQty, currentQty = 0 }) =>
      run(['products'], 'readwrite', (tx) =>
        req(tx.objectStore('products').add({ name, minQty, currentQty, createdAt: Date.now() })),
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

    addPurchase: ({ productId, qty, unitCost, date }) =>
      run(['products', 'history'], 'readwrite', async (tx) => {
        const products = tx.objectStore('products');
        const product = await req(products.get(productId));
        await req(
          tx.objectStore('history').add({
            productId,
            productName: product.name,
            qty,
            unitCost,
            total: qty * unitCost,
            date,
          }),
        );
        await req(products.put({ ...product, currentQty: product.currentQty + qty }));
      }),

    listPurchases: () =>
      run(['history'], 'readonly', (tx) => req(tx.objectStore('history').getAll())),

    exportAll: () =>
      run(['products', 'history'], 'readonly', async (tx) => ({
        version: 1,
        exportedAt: new Date().toISOString(),
        products: await req(tx.objectStore('products').getAll()),
        history: await req(tx.objectStore('history').getAll()),
      })),

    importAll: (data) => {
      if (!Array.isArray(data?.products) || !Array.isArray(data?.history)) {
        return Promise.reject(new Error('Arquivo de backup inválido.'));
      }
      return run(['products', 'history'], 'readwrite', async (tx) => {
        const products = tx.objectStore('products');
        const history = tx.objectStore('history');
        await req(products.clear());
        await req(history.clear());
        for (const item of data.products) await req(products.put(item));
        for (const item of data.history) await req(history.put(item));
      });
    },
  };
}
