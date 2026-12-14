import { describe, it, expect } from 'vitest';
import {
  brandComparison,
  brandsForProduct,
  isBrandExcluded,
  itemsToBuy,
  monthlyReport,
  monthOf,
  previousMonth,
  priceInsight,
  purchaseOrderText,
  sizesForProduct,
  supplierPriceComparison,
  supportedBrands,
} from './stock.js';

describe('itemsToBuy', () => {
  it('lista só produtos abaixo do mínimo, com a quantidade que falta', () => {
    const products = [
      { id: 1, name: 'Tinta Preta', minQty: 5, currentQty: 2 },
      { id: 2, name: 'Thinner', minQty: 3, currentQty: 3 },
      { id: 3, name: 'Verniz', minQty: 4, currentQty: 0 },
    ];
    expect(itemsToBuy(products)).toEqual([
      { id: 1, name: 'Tinta Preta', minQty: 5, currentQty: 2, missing: 3 },
      { id: 3, name: 'Verniz', minQty: 4, currentQty: 0, missing: 4 },
    ]);
  });

  it('ignora tintas por tonalidade, mesmo com estoque abaixo do mínimo', () => {
    const products = [
      { id: 1, name: 'Tinta Preta', minQty: 5, currentQty: 2 },
      { id: 2, name: 'Riviera', kind: 'tinta', minQty: 0, currentQty: 0 },
    ];
    expect(itemsToBuy(products)).toEqual([
      { id: 1, name: 'Tinta Preta', minQty: 5, currentQty: 2, missing: 3 },
    ]);
  });
});

describe('purchaseOrderText', () => {
  it('monta um texto com os itens em falta, sem fornecedor', () => {
    const items = [{ name: 'Tinta Preta', missing: 3 }, { name: 'Verniz', missing: 4 }];
    expect(purchaseOrderText(items)).toBe(
      'Pedido de compra\n\n- Tinta Preta: 3 un\n- Verniz: 4 un',
    );
  });

  it('inclui marca e tamanho de cada item para o fornecedor saber o que mandar', () => {
    const items = [
      { name: 'Thinner', preferredBrand: 'Itaqua IT37', packageSize: '5 litros', missing: 2 },
      { name: 'Lixa', packageSize: '18x40', missing: 1.5 },
    ];
    expect(purchaseOrderText(items)).toBe(
      'Pedido de compra\n\n- Thinner (Itaqua IT37 · 5 litros): 2 un\n- Lixa (18x40): 1,5 un',
    );
  });

  it('inclui o nome do fornecedor no cabeçalho quando informado', () => {
    const items = [{ name: 'Tinta Preta', missing: 3 }];
    expect(purchaseOrderText(items, 'Tintas SP')).toBe(
      'Pedido de compra - Tintas SP\n\n- Tinta Preta: 3 un',
    );
  });
});

describe('supportedBrands', () => {
  it('lista marcas distintas já compradas de um fornecedor', () => {
    const purchases = [
      { supplierId: 1, brand: 'Lazzuril' },
      { supplierId: 1, brand: 'Coral' },
      { supplierId: 1, brand: 'Lazzuril' },
      { supplierId: 2, brand: 'Suvinil' },
      { supplierId: 1, brand: '' },
    ];
    expect(supportedBrands(purchases, 1)).toEqual(['Coral', 'Lazzuril']);
  });
});

describe('brandsForProduct', () => {
  it('lista marcas distintas já compradas de um produto específico, ignorando outros produtos', () => {
    const purchases = [
      { productId: 1, brand: 'Lazzuril' },
      { productId: 1, brand: 'Coral' },
      { productId: 1, brand: 'Lazzuril' },
      { productId: 2, brand: 'Suvinil' },
      { productId: 1, brand: '' },
    ];
    expect(brandsForProduct(purchases, 1)).toEqual(['Coral', 'Lazzuril']);
  });
});

describe('sizesForProduct', () => {
  it('lista tamanhos distintos já comprados de um produto específico, ignorando outros produtos', () => {
    const purchases = [
      { productId: 1, packageSize: '5 litros' },
      { productId: 1, packageSize: '18x40' },
      { productId: 1, packageSize: '5 litros' },
      { productId: 2, packageSize: '900 ml' },
      { productId: 1, packageSize: '' },
    ];
    expect(sizesForProduct(purchases, 1)).toEqual(['18x40', '5 litros']);
  });
});

describe('isBrandExcluded', () => {
  it('considera excluído quando a marca bate exatamente (ignorando maiúsculas)', () => {
    expect(isBrandExcluded('3M', ['3m', 'Coral'])).toBe(true);
  });

  it('considera excluído quando a marca exclusa está contida na marca/código do produto', () => {
    expect(isBrandExcluded('3M 2090', ['3M'])).toBe(true);
  });

  it('não considera excluído quando a marca não está na lista', () => {
    expect(isBrandExcluded('Lazzuril', ['3M', 'Coral'])).toBe(false);
  });

  it('não considera excluído quando não há marca informada', () => {
    expect(isBrandExcluded('', ['3M'])).toBe(false);
  });
});

describe('priceInsight', () => {
  const purchases = [
    { id: 1, productId: 1, brand: 'Itaqua IT37', unitCost: 74.9, date: '2026-11-01', supplierName: 'Tintas SP' },
    { id: 2, productId: 1, brand: 'Itaqua IT37', unitCost: 69.9, date: '2026-12-11', supplierName: 'Tintas ABC' },
    { id: 3, productId: 1, brand: 'Outra', unitCost: 50, date: '2026-12-05', supplierName: 'Tintas SP' },
    { id: 4, productId: 2, brand: 'Itaqua IT37', unitCost: 10, date: '2026-12-10', supplierName: 'Tintas SP' },
  ];

  it('traz a última compra e a média de preço de um produto+marca específicos', () => {
    expect(priceInsight(purchases, 1, 'Itaqua IT37')).toEqual({
      lastUnitCost: 69.9,
      lastDate: '2026-12-11',
      lastSupplierName: 'Tintas ABC',
      avgUnitCost: (74.9 + 69.9) / 2,
      count: 2,
    });
  });

  it('sem marca informada, considera todas as marcas do produto', () => {
    const insight = priceInsight(purchases, 1, '');
    expect(insight.count).toBe(3);
  });

  it('retorna null quando não há histórico para o produto', () => {
    expect(priceInsight(purchases, 99, '')).toBeNull();
  });
});

describe('supplierPriceComparison', () => {
  it('compara o preço médio da mesma marca entre fornecedores diferentes', () => {
    const purchases = [
      { productName: 'Thinner', brand: 'Itaqua IT37', supplierName: 'Tintas SP', qty: 1, total: 74.9 },
      { productName: 'Thinner', brand: 'Itaqua IT37', supplierName: 'Tintas ABC', qty: 1, total: 69.9 },
      { productName: 'Thinner', brand: 'Outra', supplierName: 'Tintas SP', qty: 1, total: 50 },
    ];
    expect(supplierPriceComparison(purchases)).toEqual([
      {
        productName: 'Thinner',
        brand: 'Itaqua IT37',
        rows: [
          { supplierName: 'Tintas ABC', avgUnit: 69.9 },
          { supplierName: 'Tintas SP', avgUnit: 74.9 },
        ],
      },
    ]);
  });
});

describe('brandComparison', () => {
  it('compara o preço médio por marca, só quando há mais de uma marca pro mesmo produto', () => {
    const purchases = [
      { productName: 'Tinta Preta', brand: 'Lazzuril', qty: 2, total: 100 },
      { productName: 'Tinta Preta', brand: 'Coral', qty: 1, total: 60 },
      { productName: 'Tinta Preta', brand: 'Lazzuril', qty: 1, total: 55 },
      { productName: 'Verniz', brand: 'Lazzuril', qty: 1, total: 40 },
    ];
    expect(brandComparison(purchases)).toEqual([
      {
        productName: 'Tinta Preta',
        rows: [
          { brand: 'Lazzuril', avgUnit: 155 / 3 },
          { brand: 'Coral', avgUnit: 60 },
        ],
      },
    ]);
  });
});

describe('monthlyReport', () => {
  const purchases = [
    { productId: 1, productName: 'Tinta', qty: 2, total: 100, date: '2026-12-03' },
    { productId: 1, productName: 'Tinta', qty: 1, total: 50, date: '2026-12-20' },
    { productId: 2, productName: 'Verniz', qty: 1, total: 300, date: '2026-12-10' },
    { productId: 1, productName: 'Tinta', qty: 1, total: 40, date: '2026-11-30' },
  ];

  it('soma o total do mês e agrupa por produto, do maior gasto para o menor', () => {
    const report = monthlyReport(purchases, '2026-12');
    expect(report.total).toBe(450);
    expect(report.products).toEqual([
      { productName: 'Verniz', count: 1, qty: 1, total: 300 },
      { productName: 'Tinta', count: 2, qty: 3, total: 150 },
    ]);
  });
});

describe('datas', () => {
  it('calcula o mês anterior, inclusive na virada do ano', () => {
    expect(previousMonth('2026-01')).toBe('2025-12');
    expect(previousMonth('2026-12')).toBe('2026-11');
  });

  it('extrai o mês de uma data YYYY-MM-DD', () => {
    expect(monthOf('2026-12-05')).toBe('2026-12');
  });
});
