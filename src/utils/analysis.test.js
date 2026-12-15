import { describe, it, expect } from 'vitest';
import { formatQty, parseQty } from './numbers.js';
import {
  consumptionRates,
  insights,
  monthLabel,
  monthlyTotals,
  purchasesCsv,
  runningOut,
  splitNotePhotos,
} from './analysis.js';

describe('parseQty', () => {
  it('aceita vírgula ou ponto como decimal', () => {
    expect(parseQty('1,5')).toBe(1.5);
    expect(parseQty('1.5')).toBe(1.5);
    expect(parseQty(' 12 ')).toBe(12);
    expect(parseQty('0,25')).toBe(0.25);
  });

  it('aceita número no meio da digitação', () => {
    expect(parseQty('1,')).toBe(1);
    expect(parseQty('1.')).toBe(1);
  });

  it('entende milhar com ponto quando há vírgula decimal', () => {
    expect(parseQty('1.250,50')).toBe(1250.5);
  });

  it('recusa vazio, negativo e texto', () => {
    expect(parseQty('')).toBeNaN();
    expect(parseQty('-1')).toBeNaN();
    expect(parseQty('abc')).toBeNaN();
    expect(parseQty('1,5,3')).toBeNaN();
  });
});

describe('formatQty', () => {
  it('mostra decimal com vírgula e sem separador de milhar', () => {
    expect(formatQty(1.5)).toBe('1,5');
    expect(formatQty(2)).toBe('2');
    expect(formatQty(1250)).toBe('1250');
    expect(formatQty(0.1 + 0.2)).toBe('0,3');
  });
});

describe('consumptionRates', () => {
  const usage = [
    { productId: 1, qty: 2, date: '2026-11-01' },
    { productId: 1, qty: 4, date: '2026-11-20' },
    { productId: 2, qty: 1, date: '2026-11-25' },
  ];

  it('calcula o uso por dia desde o início do registro', () => {
    const rates = consumptionRates(usage, '2026-11-30');
    // 30 dias de registro (01/11 a 30/11): produto 1 usou 6, produto 2 usou 1
    expect(rates.get(1)).toBeCloseTo(6 / 30);
    expect(rates.get(2)).toBeCloseTo(1 / 30);
  });

  it('não calcula nada com menos de 7 dias de registro', () => {
    expect(consumptionRates(usage, '2026-11-05').size).toBe(0);
  });

  it('desconta o que foi devolvido', () => {
    const back = (productId, qty) => ({ productId, qty, date: '2026-11-26' });
    const rates = consumptionRates([...usage, back(1, -1.5), back(2, -0.25), back(2, -0.75)], '2026-11-30');
    expect(rates.get(1)).toBeCloseTo(4.5 / 30);
    expect(rates.has(2)).toBe(false);
  });

  it('considera só os últimos 90 dias', () => {
    const old = [{ productId: 1, qty: 100, date: '2026-01-01' }, ...usage];
    const rates = consumptionRates(old, '2026-11-30');
    expect(rates.get(1)).toBeCloseTo(6 / 90);
  });
});

describe('runningOut', () => {
  it('lista insumos que acabam no prazo e ainda não estão abaixo do mínimo', () => {
    const products = [
      { id: 1, name: 'Thinner', minQty: 2, currentQty: 3 },
      { id: 2, name: 'Lixa', minQty: 5, currentQty: 2 },
      { id: 3, name: 'Verniz', minQty: 1, currentQty: 10 },
      { id: 4, name: 'Riviera', kind: 'tinta', minQty: 0, currentQty: 1 },
    ];
    const rates = new Map([[1, 0.5], [2, 1], [3, 0.1], [4, 1]]);
    expect(runningOut(products, rates, 15)).toEqual([
      expect.objectContaining({ id: 1, daysLeft: 6 }),
    ]);
  });
});

describe('monthlyTotals', () => {
  it('soma o gasto dos últimos meses, do mais antigo ao mais recente', () => {
    const purchases = [
      { total: 100, date: '2026-12-02' },
      { total: 50, date: '2026-12-20' },
      { total: 30, date: '2026-10-05' },
      { total: 999, date: '2025-01-01' },
    ];
    expect(monthlyTotals(purchases, '2026-12', 3)).toEqual([
      { month: '2026-10', total: 30 },
      { month: '2026-11', total: 0 },
      { month: '2026-12', total: 150 },
    ]);
  });

  it('dá nome curto ao mês', () => {
    expect(monthLabel('2026-12')).toBe('dez/26');
    expect(monthLabel('2027-01')).toBe('jan/27');
  });
});

describe('purchasesCsv', () => {
  it('gera planilha separada por ponto e vírgula, com decimal brasileiro', () => {
    const csv = purchasesCsv([
      {
        id: 1,
        date: '2026-12-05',
        supplierName: 'Tintas; SP',
        noteNumber: '123',
        productName: 'Verniz "HS"',
        brand: 'Lazzuril',
        packageSize: '900 ml',
        qty: 1.5,
        unitCost: 50.25,
        total: 75.375,
      },
    ]);
    const [header, row] = csv.split('\r\n');
    expect(header).toBe('Data;Fornecedor;Nota;Produto;Marca;Tamanho;Quantidade;Preço unitário;Total');
    expect(row).toBe('05/12/2026;"Tintas; SP";123;"Verniz ""HS""";Lazzuril;900 ml;1,5;50,25;75,38');
  });
});

describe('splitNotePhotos', () => {
  it('tira a foto das compras e guarda uma só por nota', () => {
    const { rows, photos } = splitNotePhotos([
      { id: 1, receiptId: 'r1', photo: 'A' },
      { id: 2, receiptId: 'r1', photo: 'A' },
      { id: 3, receiptId: null, photo: 'B' },
      { id: 4, receiptId: null, photo: null },
    ]);
    expect(photos).toEqual([
      { receiptId: 'r1', photo: 'A' },
      { receiptId: 'single-3', photo: 'B' },
    ]);
    expect(rows.map((r) => r.receiptId)).toEqual(['r1', 'r1', 'single-3', null]);
    expect(rows.every((r) => !('photo' in r))).toBe(true);
  });
});

describe('insights', () => {
  const products = [
    { id: 1, name: 'Thinner', minQty: 2, currentQty: 2 },
    { id: 2, name: 'Verniz', minQty: 1, currentQty: 3 },
  ];
  const purchases = [
    { id: 1, productId: 2, productName: 'Verniz', brand: 'Lazzuril', supplierName: 'Loja A', qty: 2, unitCost: 50, total: 100, date: '2026-09-10' },
    { id: 2, productId: 2, productName: 'Verniz', brand: 'Lazzuril', supplierName: 'Loja B', qty: 2, unitCost: 40, total: 80, date: '2026-10-10' },
    { id: 3, productId: 1, productName: 'Thinner', brand: '', supplierName: 'Loja A', qty: 4, unitCost: 25, total: 100, date: '2026-11-10' },
    { id: 4, productId: 2, productName: 'Verniz', brand: 'Lazzuril', supplierName: 'Loja A', qty: 4, unitCost: 60, total: 240, date: '2026-12-05' },
  ];
  const usage = [
    { productId: 1, qty: 3, date: '2026-11-15' },
    { productId: 1, qty: 3, date: '2026-12-01' },
  ];
  const result = insights({ purchases, products, usage, month: '2026-12', todayIso: '2026-12-15' });
  const text = result.map((i) => `${i.title} ${i.detail}`).join('\n');

  it('compara o mês com a média dos 3 meses anteriores', () => {
    // média de set/out/nov = (100 + 80 + 100) / 3 = 93,33; dezembro = 240
    expect(text).toMatch(/157% acima da média/);
  });

  it('avisa quando o preço subiu em relação às compras anteriores', () => {
    // Verniz Lazzuril: último 60, média anterior 45
    expect(text).toMatch(/Verniz \(Lazzuril\) subiu 33%/);
  });

  it('não compara preço de tamanhos de embalagem diferentes', () => {
    const mixed = [
      { id: 1, productId: 1, productName: 'Thinner', brand: 'Itaqua', packageSize: '900 ml', supplierName: 'Loja A', qty: 1, unitCost: 20, total: 20, date: '2026-11-01' },
      { id: 2, productId: 1, productName: 'Thinner', brand: 'Itaqua', packageSize: '5 litros', supplierName: 'Loja B', qty: 1, unitCost: 90, total: 90, date: '2026-12-01' },
    ];
    const out = insights({ purchases: mixed, products: [], usage: [], month: '2026-12', todayIso: '2026-12-15' });
    expect(out.map((i) => i.title).join('|')).not.toMatch(/subiu|mais barato/);
  });

  it('mostra quanto daria para economizar no fornecedor mais barato', () => {
    // Loja B média 40; Loja A média (100+240)/6 = 56,67 → pagou 16,67 a mais em 6 un = 100
    expect(text).toMatch(/Loja B/);
    expect(text).toMatch(/R\$\s?100,00/);
  });

  it('sugere mínimo maior quando o consumo não cabe no mínimo atual', () => {
    // Thinner: 6 usados em 31 dias → ~0,19/dia → 15 dias = 3 > mínimo 2
    expect(text).toMatch(/Thinner/);
    expect(text).toMatch(/mínimo 3/);
  });
});
