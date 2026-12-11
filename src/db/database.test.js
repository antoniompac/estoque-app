import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { openDB, createStore } from './database.js';

async function freshStore() {
  const db = await openDB(indexedDB, `test-${Math.random()}`);
  return createStore(db);
}

describe('database', () => {
  it('adiciona produto com estoque inicial zero por padrão', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Tinta Preta', minQty: 5 });
    const [product] = await store.listProducts();
    expect(product).toMatchObject({ id, name: 'Tinta Preta', minQty: 5, currentQty: 0 });
  });

  it('atualiza produto, incluindo estoque atual', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Tinta Preta', minQty: 5 });
    await store.updateProduct(id, { name: 'Tinta Branca', minQty: 3, currentQty: 2 });
    const [product] = await store.listProducts();
    expect(product).toMatchObject({ id, name: 'Tinta Branca', minQty: 3, currentQty: 2 });
  });

  it('remove produto', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2 });
    await store.deleteProduct(id);
    expect(await store.listProducts()).toEqual([]);
  });

  it('registrar compra soma ao estoque e grava histórico com total', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Verniz', minQty: 4, currentQty: 1 });
    await store.addPurchase({ productId: id, qty: 3, unitCost: 50, date: '2026-12-05' });
    const [product] = await store.listProducts();
    const [purchase] = await store.listPurchases();
    expect(product.currentQty).toBe(4);
    expect(purchase).toMatchObject({
      productId: id,
      productName: 'Verniz',
      qty: 3,
      unitCost: 50,
      total: 150,
      date: '2026-12-05',
    });
  });

  it('exporta e importa backup substituindo os dados atuais', async () => {
    const source = await freshStore();
    const id = await source.addProduct({ name: 'Primer', minQty: 2 });
    await source.addPurchase({ productId: id, qty: 2, unitCost: 30, date: '2026-11-20' });
    const backup = await source.exportAll();

    const target = await freshStore();
    await target.addProduct({ name: 'Lixo', minQty: 1 });
    await target.importAll(JSON.parse(JSON.stringify(backup)));

    const products = await target.listProducts();
    expect(products.map((p) => p.name)).toEqual(['Primer']);
    expect(await target.listPurchases()).toHaveLength(1);
  });

  it('rejeita importação com formato inválido sem apagar os dados', async () => {
    const store = await freshStore();
    await store.addProduct({ name: 'Cera', minQty: 1 });
    await expect(store.importAll({ foo: 1 })).rejects.toThrow('Arquivo de backup inválido.');
    expect((await store.listProducts()).map((p) => p.name)).toEqual(['Cera']);
  });
});
