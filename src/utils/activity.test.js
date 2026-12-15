import { describe, expect, it } from 'vitest';
import { activityByDay, returnedQty, undoEffect } from './activity.js';

describe('histórico', () => {
  it('junta retiradas e compras por dia, do mais novo para o mais antigo', () => {
    const usage = [
      { id: 1, date: '2026-12-14', createdAt: 100 },
      { id: 2, date: '2026-12-15', createdAt: 200 },
      { id: 3, date: '2026-12-15', createdAt: 300 },
    ];
    const purchases = [
      { id: 1, date: '2026-12-15' },
      { id: 2, date: '2026-11-01' },
    ];
    expect(activityByDay(usage, purchases).map((d) => [d.date, d.entries.map((e) => e.key)])).toEqual([
      ['2026-12-15', ['u3', 'u2', 'p1']],
      ['2026-12-14', ['u1']],
      ['2026-11-01', ['p2']],
    ]);
    expect(activityByDay([], [])).toEqual([]);
  });

  it('volta só o que saiu de verdade do estoque', () => {
    expect(returnedQty({ qty: 5, stockDrop: 2 })).toBe(2);
    expect(returnedQty({ qty: 5, stockDrop: 0 })).toBe(0);
    expect(returnedQty({ qty: 5, stockDrop: null })).toBe(5);
    expect(returnedQty({ qty: 5 })).toBe(5);
  });

  it('mostra para quanto o estoque vai, sem ficar negativo', () => {
    expect(undoEffect({ name: 'Thinner', currentQty: 3 }, 1.5)).toBe('O estoque de Thinner vai de 3 para 4,5.');
    expect(undoEffect({ name: 'Thinner', currentQty: 3 }, -5)).toBe('O estoque de Thinner vai de 3 para 0.');
    expect(undoEffect(undefined, 1)).toMatch(/já foi apagado/);
  });
});
