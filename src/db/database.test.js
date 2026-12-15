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
    });
    expect(purchase.photo).toBeUndefined();
    expect(await store.listNotePhotos()).toEqual([
      { receiptId: purchase.receiptId, photo: 'data:image/jpeg;base64,xyz' },
    ]);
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
        noteNumber: 'Reserva 0045112',
      });
      expect(p.photo).toBeUndefined();
    }
    expect(await store.listNotePhotos()).toEqual([
      { receiptId: purchases[0].receiptId, photo: 'data:image/jpeg;base64,abc' },
    ]);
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

describe('database - correções', () => {
  it('apagar compra depois de usar o material não deixa estoque negativo', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 1, currentQty: 0 });
    await store.addPurchase({ productId, qty: 3, unitCost: 50, date: '2026-12-05' });
    await store.setStock(productId, 1, '2026-12-06');
    const [purchase] = await store.listPurchases();

    await store.deletePurchase(purchase.id);

    const [product] = await store.listProducts();
    expect(product.currentQty).toBe(0);
  });

  it('editar compra de produto já apagado não dá erro', async () => {
    const store = await freshStore();
    const productId = await store.addProduct({ name: 'Verniz', minQty: 1 });
    await store.addPurchase({ productId, qty: 2, unitCost: 50, date: '2026-12-05' });
    await store.deleteProduct(productId);
    const [purchase] = await store.listPurchases();

    await store.updatePurchase(purchase.id, { ...purchase, qty: 4, unitCost: 45 });

    const [updated] = await store.listPurchases();
    expect(updated).toMatchObject({ qty: 4, unitCost: 45, total: 180, productName: 'Verniz' });
    expect(await store.listProducts()).toEqual([]);
  });

  it('apagar o último item de uma nota apaga também a foto dela', async () => {
    const store = await freshStore();
    const a = await store.addProduct({ name: 'Lixa', minQty: 1 });
    const b = await store.addProduct({ name: 'Massa', minQty: 1 });
    await store.addPurchases({
      date: '2026-12-11',
      photo: 'FOTO',
      items: [
        { productId: a, qty: 1, unitCost: 2 },
        { productId: b, qty: 1, unitCost: 3 },
      ],
    });
    const [first, second] = await store.listPurchases();

    await store.deletePurchase(first.id);
    expect(await store.listNotePhotos()).toHaveLength(1);
    await store.deletePurchase(second.id);
    expect(await store.listNotePhotos()).toEqual([]);
  });

  it('nota com produto inexistente não grava nada pela metade', async () => {
    const store = await freshStore();
    const a = await store.addProduct({ name: 'Lixa', minQty: 1 });
    await expect(
      store.addPurchases({
        date: '2026-12-11',
        items: [
          { productId: a, qty: 1, unitCost: 2 },
          { productId: 999, qty: 1, unitCost: 3 },
        ],
      }),
    ).rejects.toThrow('Produto não encontrado.');
    expect(await store.listPurchases()).toEqual([]);
    expect((await store.listProducts())[0].currentQty).toBe(0);
  });
});

describe('database - baixas', () => {
  it('diminuir o estoque registra a diferença como baixa', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2, currentQty: 5 });

    await store.setStock(id, 3.5, '2026-12-14');

    const [product] = await store.listProducts();
    expect(product.currentQty).toBe(3.5);
    expect(await store.listUsage()).toEqual([
      expect.objectContaining({ productId: id, productName: 'Thinner', qty: 1.5, date: '2026-12-14' }),
    ]);
  });

  it('aumentar o estoque à mão não conta como baixa', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2, currentQty: 1 });
    await store.setStock(id, 4, '2026-12-14');
    expect((await store.listProducts())[0].currentQty).toBe(4);
    expect(await store.listUsage()).toEqual([]);
  });

  it('botões -1/+1 somam a partir do valor gravado, mesmo com toques seguidos', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Lixa', minQty: 2, currentQty: 3 });
    await Promise.all([
      store.adjustStock(id, -1, '2026-12-14'),
      store.adjustStock(id, -1, '2026-12-14'),
      store.adjustStock(id, 1, '2026-12-14'),
    ]);
    expect((await store.listProducts())[0].currentQty).toBe(2);
    expect((await store.listUsage()).map((u) => u.qty)).toEqual([1, 1]);
  });

  it('desfazer uma retirada devolve ao estoque uma vez só', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2, currentQty: 5 });
    await store.adjustStock(id, -2, '2026-12-14');
    await store.adjustStock(id, -1, '2026-12-15');
    const [first] = await store.listUsage();
    await store.deleteUsage(first.id);
    expect((await store.listProducts())[0].currentQty).toBe(4);
    expect((await store.listUsage()).map((u) => u.qty)).toEqual([1]);
    await expect(store.deleteUsage(first.id)).rejects.toThrow('já foi excluído');
    expect((await store.listProducts())[0].currentQty).toBe(4);
  });

  it('desfazer a retirada de um produto já apagado só tira o registro', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Thinner', minQty: 2, currentQty: 5 });
    await store.adjustStock(id, -2, '2026-12-14');
    await store.deleteProduct(id);
    await store.deleteUsage((await store.listUsage())[0].id);
    expect(await store.listUsage()).toEqual([]);
    expect(await store.listProducts()).toEqual([]);
  });

  it('não deixa o estoque ficar negativo', async () => {
    const store = await freshStore();
    const id = await store.addProduct({ name: 'Lixa', minQty: 2, currentQty: 0.5 });
    await store.adjustStock(id, -1, '2026-12-14');
    expect((await store.listProducts())[0].currentQty).toBe(0);
    expect((await store.listUsage())[0].qty).toBe(0.5);
  });
});

describe('database - atualização do app', () => {
  it('banco da versão anterior passa a guardar uma foto por nota, sem perder dados', async () => {
    const name = `old-${Math.random()}`;
    const old = await new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 2);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('products', { keyPath: 'id', autoIncrement: true }).add({
          name: 'Lixa',
          minQty: 1,
          currentQty: 4,
        });
        const h = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        h.createIndex('productId', 'productId');
        h.add({ productId: 1, productName: 'Lixa', qty: 2, unitCost: 3, total: 6, date: '2026-12-11', receiptId: 'r1', photo: 'FOTO' });
        h.add({ productId: 1, productName: 'Lixa', qty: 2, unitCost: 3, total: 6, date: '2026-12-11', receiptId: 'r1', photo: 'FOTO' });
        h.add({ productId: 1, productName: 'Lixa', qty: 1, unitCost: 3, total: 3, date: '2026-12-12', receiptId: null, photo: 'OUTRA' });
        db.createObjectStore('suppliers', { keyPath: 'id', autoIncrement: true });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    old.close();

    const store = createStore(await openDB(indexedDB, name));

    const purchases = await store.listPurchases();
    expect(purchases).toHaveLength(3);
    expect(purchases.every((p) => !('photo' in p))).toBe(true);
    expect(purchases.map((p) => p.receiptId)).toEqual(['r1', 'r1', 'single-3']);
    expect(await store.listNotePhotos()).toEqual([
      { receiptId: 'r1', photo: 'FOTO' },
      { receiptId: 'single-3', photo: 'OUTRA' },
    ]);
    expect((await store.listProducts())[0].currentQty).toBe(4);
  });
});

describe('database - backup', () => {
  it('importa backup antigo com foto dentro de cada compra', async () => {
    const store = await freshStore();
    await store.importAll({
      version: 2,
      products: [{ id: 1, name: 'Lixa', minQty: 1, currentQty: 2 }],
      history: [
        { id: 1, productId: 1, productName: 'Lixa', qty: 1, unitCost: 2, total: 2, date: '2026-12-11', receiptId: 'r1', photo: 'FOTO' },
        { id: 2, productId: 1, productName: 'Lixa', qty: 1, unitCost: 2, total: 2, date: '2026-12-11', receiptId: 'r1', photo: 'FOTO' },
      ],
      suppliers: [],
    });
    expect(await store.listNotePhotos()).toEqual([{ receiptId: 'r1', photo: 'FOTO' }]);
    expect((await store.listPurchases()).every((p) => !('photo' in p))).toBe(true);
  });

  it('backup leva fotos das notas e baixas junto', async () => {
    const source = await freshStore();
    const id = await source.addProduct({ name: 'Lixa', minQty: 1, currentQty: 5 });
    await source.addPurchase({ productId: id, qty: 1, unitCost: 2, date: '2026-12-11', photo: 'FOTO' });
    await source.setStock(id, 4, '2026-12-12');
    const backup = JSON.parse(JSON.stringify(await source.exportAll()));

    const target = await freshStore();
    await target.importAll(backup);
    expect(await target.listNotePhotos()).toHaveLength(1);
    expect(await target.listUsage()).toHaveLength(1);
  });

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
