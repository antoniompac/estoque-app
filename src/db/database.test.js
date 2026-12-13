import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { openDB, createStore } from './database.js';

async function freshStore() {
  const db = await openDB(indexedDB, `test-${Math.random()}`);
  return createStore(db);
}

describe('database - produtos', () => {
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

  it('adiciona produto com foto', async () => {
    const store = await freshStore();
    await store.addProduct({ name: 'Tinta Preta', minQty: 5, photo: 'data:image/jpeg;base64,xyz' });
    const [product] = await store.listProducts();
    expect(product.photo).toBe('data:image/jpeg;base64,xyz');
  });

  it('adiciona produto com marca preferida e tamanho padrão', async () => {
    const store = await freshStore();
    await store.addProduct({ name: 'Thinner', minQty: 2, preferredBrand: 'Itaqua IT37', packageSize: '5 litros' });
    const [product] = await store.listProducts();
    expect(product).toMatchObject({ preferredBrand: 'Itaqua IT37', packageSize: '5 litros' });
  });

  it('adiciona tinta por tonalidade com marca, cor, código e tipo de compra', async () => {
    const store = await freshStore();
    await store.addProduct({
      name: 'Riviera',
      minQty: 0,
      kind: 'tinta',
      preferredBrand: 'Sherwin Williams',
      color: 'Prata',
      code: '040',
      purchaseType: 'maquina',
    });
    const [product] = await store.listProducts();
    expect(product).toMatchObject({
      name: 'Riviera',
      kind: 'tinta',
      preferredBrand: 'Sherwin Williams',
      color: 'Prata',
      code: '040',
      purchaseType: 'maquina',
    });
  });

  it('produto sem kind definido é tratado como insumo por padrão', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2 });
    const [product] = await store.listProducts();
    expect(product).toMatchObject({ id, kind: 'insumo' });
  });

  it('remove produto', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2 });
    await store.deleteProduct(id);
    expect(await store.listProducts()).toEqual([]);
  });
});

describe('database - fornecedores', () => {
  it('adiciona e lista fornecedores com marcas não vendidas', async () => {
    const store = await freshStore();
    await store.addSupplier({ name: 'Tintas SP', excludedBrands: ['Coral'] });
    const [supplier] = await store.listSuppliers();
    expect(supplier).toMatchObject({ name: 'Tintas SP', excludedBrands: ['Coral'] });
  });

  it('atualiza e remove fornecedor', async () => {
    const store = await freshStore();
    const id = await store.addSupplier({ name: 'Tintas SP', excludedBrands: [] });
    await store.updateSupplier(id, { excludedBrands: ['Lazzuril'] });
    expect((await store.listSuppliers())[0].excludedBrands).toEqual(['Lazzuril']);
    await store.deleteSupplier(id);
    expect(await store.listSuppliers()).toEqual([]);
  });
});

describe('database - compras', () => {
  it('registrar compra soma ao estoque e grava histórico com marca, tamanho, fornecedor e foto', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 4, currentQty: 1 });
    const supplierId = await store.addSupplier({ name: 'Tintas SP', excludedBrands: [] });
    await store.addPurchase({
      productId,
      qty: 3,
      unitCost: 50,
      date: '2026-12-05',
      brand: 'Lazzuril',
      packageSize: '18 litros',
      supplierId,
      supplierName: 'Tintas SP',
      photo: 'data:image/jpeg;base64,xyz',
    });
    const [product] = await store.listProducts();
    const [purchase] = await store.listPurchases();
    expect(product.currentQty).toBe(4);
    expect(purchase).toMatchObject({
      productId,
      productName: 'Verniz',
      qty: 3,
      unitCost: 50,
      total: 150,
      date: '2026-12-05',
      brand: 'Lazzuril',
      packageSize: '18 litros',
      supplierId,
      supplierName: 'Tintas SP',
      photo: 'data:image/jpeg;base64,xyz',
    });
  });

  it('editar compra corrigindo a data não altera o estoque', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 4, currentQty: 0 });
    await store.addPurchase({ productId, qty: 3, unitCost: 50, date: '2026-12-05' });
    const [purchase] = await store.listPurchases();

    await store.updatePurchase(purchase.id, { ...purchase, date: '2026-12-01' });

    const [updated] = await store.listPurchases();
    const [product] = await store.listProducts();
    expect(updated.date).toBe('2026-12-01');
    expect(product.currentQty).toBe(3);
  });

  it('editar compra mudando a quantidade ajusta o estoque pela diferença', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 4, currentQty: 0 });
    await store.addPurchase({ productId, qty: 3, unitCost: 50, date: '2026-12-05' });
    const [purchase] = await store.listPurchases();

    await store.updatePurchase(purchase.id, { ...purchase, qty: 5 });

    const [product] = await store.listProducts();
    expect(product.currentQty).toBe(5);
  });

  it('registrar vários itens de uma mesma nota soma estoque de cada produto e compartilha foto/data/nota', async () => {
    const store = await freshStore();
    const tintaId = await store.addProduct({ name: 'Tinta Preta', minQty: 2, currentQty: 0 });
    const lixaId = await store.addProduct({ name: 'Lixa 220', minQty: 5, currentQty: 1 });
    const supplierId = await store.addSupplier({ name: 'Tintas ABC', excludedBrands: [] });

    await store.addPurchases({
      date: '2026-12-11',
      supplierId,
      supplierName: 'Tintas ABC',
      photo: 'data:image/jpeg;base64,abc',
      noteNumber: 'Reserva 0045112',
      items: [
        { productId: tintaId, brand: 'Brazilian', packageSize: '900 ml', qty: 1, unitCost: 32 },
        { productId: lixaId, brand: 'Norton', packageSize: '18x40', qty: 5, unitCost: 3.9 },
      ],
    });

    const products = await store.listProducts();
    const purchases = await store.listPurchases();
    expect(products.find((p) => p.id === tintaId).currentQty).toBe(1);
    expect(products.find((p) => p.id === lixaId).currentQty).toBe(6);
    expect(purchases).toHaveLength(2);
    expect(purchases[0].receiptId).toBe(purchases[1].receiptId);
    for (const p of purchases) {
      expect(p).toMatchObject({
        date: '2026-12-11',
        supplierId,
        supplierName: 'Tintas ABC',
        photo: 'data:image/jpeg;base64,abc',
        noteNumber: 'Reserva 0045112',
      });
    }
    expect(purchases.find((p) => p.productId === tintaId).packageSize).toBe('900 ml');
    expect(purchases.find((p) => p.productId === lixaId).packageSize).toBe('18x40');
  });

  it('apagar compra devolve a quantidade comprada ao estoque', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 4, currentQty: 2 });
    await store.addPurchase({ productId, qty: 3, unitCost: 50, date: '2026-12-05' });
    const [purchase] = await store.listPurchases();

    await store.deletePurchase(purchase.id);

    const [product] = await store.listProducts();
    expect(product.currentQty).toBe(2);
    expect(await store.listPurchases()).toEqual([]);
  });
});

describe('database - backup', () => {
  it('exporta e importa backup com produtos, compras e fornecedores', async () => {
    const source = await freshStore();
    const productId = await source.addProduct({ name: 'Primer', minQty: 2 });
    const supplierId = await source.addSupplier({ name: 'Tintas SP', excludedBrands: [] });
    await source.addPurchase({ productId, qty: 2, unitCost: 30, date: '2026-11-20', supplierId, supplierName: 'Tintas SP' });
    const backup = await source.exportAll();

    const target = await freshStore();
    await target.addProduct({ name: 'Lixo', minQty: 1 });
    await target.importAll(JSON.parse(JSON.stringify(backup)));

    const products = await target.listProducts();
    expect(products.map((p) => p.name)).toEqual(['Primer']);
    expect(await target.listPurchases()).toHaveLength(1);
    expect((await target.listSuppliers()).map((s) => s.name)).toEqual(['Tintas SP']);
  });

  it('rejeita importação com formato inválido sem apagar os dados', async () => {
    const store = await freshStore();
    await store.addProduct({ name: 'Cera', minQty: 1 });
    await expect(store.importAll({ foo: 1 })).rejects.toThrow('Arquivo de backup inválido.');
    expect((await store.listProducts()).map((p) => p.name)).toEqual(['Cera']);
  });
});
