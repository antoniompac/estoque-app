import { describe, expect, it } from 'vitest';
import { createRecentTakes, openedPart, usesLevel } from './returns.js';

const p = (name, extra = {}) => ({ id: 1, name, kind: 'insumo', packageSize: '', currentQty: 1, ...extra });

describe('devolução', () => {
  it('líquidos e massas perguntam quanto sobrou; o resto é contado', () => {
    const level = ['Verniz', 'Primer', 'Wash primer', 'Thinner de retoque', 'Diluente pu', 'Endurecedor', 'Desengraxante', 'Massa plastica', 'Massa poliéster', 'Massa de polir', 'Seladora para plástico', 'Preto fosco vinilico', 'Cristalizadora', 'Finess-it'];
    const counted = ['Fita', 'Coador', 'Estopa', 'Mascara', 'Máscara', 'Lixa roto 080', 'Lixa de agua 1200', 'Boina de polir', 'Fita adesiva', 'Parafuso'];
    expect(level.filter((n) => !usesLevel(p(n)))).toEqual([]);
    expect(counted.filter((n) => usesLevel(p(n)))).toEqual([]);
    expect(usesLevel(p('Riviera', { kind: 'tinta' }))).toBe(true);
    expect(usesLevel(p('Produto X', { packageSize: '900 ml' }))).toBe(true);
    expect(usesLevel(p('Produto X', { packageSize: '5 litros' }))).toBe(true);
    expect(usesLevel(p('Fita', { packageSize: '18x40' }))).toBe(false);
  });

  it('sabe quanto tem na lata aberta', () => {
    expect(openedPart(p('Verniz', { currentQty: 2.5 }))).toBe(0.5);
    expect(openedPart(p('Verniz', { currentQty: 0.75 }))).toBe(0.75);
    expect(openedPart(p('Verniz', { currentQty: 3 }))).toBe(0);
    expect(openedPart(p('Fita', { currentQty: 2.5 }))).toBe(0);
  });

  it('lembra o que saiu há pouco, sem repetir, e esquece depois de 3 dias', () => {
    const data = new Map();
    const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    let time = 1000;
    const recent = createRecentTakes({ storage, key: 'r', now: () => time });
    recent.add({ id: 'a', productId: 1 });
    time += 86400000;
    recent.add({ id: 'b', productId: 2 });
    recent.add({ id: 'c', productId: 1 });
    expect(recent.productIds()).toEqual([1, 2]);
    recent.remove('b');
    expect(recent.productIds()).toEqual([1]);
    const used = recent.useUp(1);
    expect(used.id).toBe('c');
    expect(recent.productIds()).toEqual([1]);
    recent.useUp(1);
    expect(recent.productIds()).toEqual([]);
    expect(recent.useUp(1)).toBe(null);
    recent.add(used);
    expect(recent.productIds()).toEqual([1]);
    time += 3 * 86400000;
    expect(recent.productIds()).toEqual([]);
    data.set('r', '{quebrado');
    expect(recent.productIds()).toEqual([]);
  });
});
