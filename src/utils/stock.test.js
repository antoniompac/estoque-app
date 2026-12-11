import { describe, it, expect } from 'vitest';
import { itemsToBuy, monthlyReport, previousMonth, monthOf } from './stock.js';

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
