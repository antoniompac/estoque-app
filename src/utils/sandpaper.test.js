import { describe, expect, it } from 'vitest';
import {
  findSandpaper,
  groupSandpapers,
  isSandpaper,
  parseGrit,
  parseSandpaper,
  sandpaperName,
  usualBrand,
} from './sandpaper.js';

const product = (id, name, extra = {}) => ({ id, name, kind: 'insumo', preferredBrand: 'Norton', currentQty: 20, minQty: 20, ...extra });

describe('isSandpaper', () => {
  it('reconhece pelo começo do nome', () => {
    expect(isSandpaper(product(1, 'Lixa roto 080'))).toBe(true);
    expect(isSandpaper(product(1, 'LIXA 320'))).toBe(true);
    expect(isSandpaper(product(1, '  lixas a seco'))).toBe(true);
  });
  it('não confunde com lixadeira, outros insumos ou tinta', () => {
    expect(isSandpaper(product(1, 'Lixadeira roto orbital'))).toBe(false);
    expect(isSandpaper(product(1, 'Suporte para lixa'))).toBe(false);
    expect(isSandpaper(product(1, 'Lixa', { kind: 'tinta' }))).toBe(false);
  });
});

describe('parseSandpaper', () => {
  it('entende os nomes já cadastrados', () => {
    expect(parseSandpaper('Lixa roto 080')).toEqual({ type: 'roto', grit: 80 });
    expect(parseSandpaper('Lixa a seco 320')).toEqual({ type: 'seco', grit: 320 });
    expect(parseSandpaper('Lixa de agua 1200')).toEqual({ type: 'agua', grit: 1200 });
  });
  it('aceita outras formas de escrever', () => {
    expect(parseSandpaper("Lixa d'água 2000")).toEqual({ type: 'agua', grit: 2000 });
    expect(parseSandpaper('lixa dagua 1500')).toEqual({ type: 'agua', grit: 1500 });
    expect(parseSandpaper('Lixa Roto Orbital P400')).toEqual({ type: 'roto', grit: 400 });
    expect(parseSandpaper('Lixa seca 225x275 600')).toEqual({ type: 'seco', grit: 600 });
  });
  it('sem tipo ou sem gramatura não adivinha', () => {
    expect(parseSandpaper('Lixa 320')).toBeNull();
    expect(parseSandpaper('Lixa roto')).toBeNull();
  });
});

describe('nome e gramatura', () => {
  it('monta o nome do mesmo jeito que os já cadastrados', () => {
    expect(sandpaperName('roto', 80)).toBe('Lixa roto 080');
    expect(sandpaperName('seco', 320)).toBe('Lixa a seco 320');
    expect(sandpaperName('agua', 1200)).toBe('Lixa de agua 1200');
  });
  it('lê a gramatura digitada', () => {
    expect(parseGrit('080')).toBe(80);
    expect(parseGrit(' 1200 ')).toBe(1200);
    expect(Number.isNaN(parseGrit('8'))).toBe(true);
    expect(Number.isNaN(parseGrit('12,5'))).toBe(true);
    expect(Number.isNaN(parseGrit(''))).toBe(true);
  });
});

describe('groupSandpapers', () => {
  it('separa por tipo e ordena pela gramatura, sem perder nenhuma lixa', () => {
    const list = [
      product(1, 'Lixa de agua 2000'),
      product(2, 'Lixa roto 800'),
      product(3, 'Lixa a seco 150'),
      product(4, 'Lixa roto 080'),
      product(5, 'Lixa de agua 1200'),
      product(6, 'Lixa ferro'),
      product(7, 'Thinner'),
    ];
    const groups = groupSandpapers(list);
    expect(groups.map((g) => [g.id, g.items.map((i) => i.product.id)])).toEqual([
      ['roto', [4, 2]],
      ['seco', [3]],
      ['agua', [5, 1]],
      ['outras', [6]],
    ]);
  });
  it('mostra a marca só quando a mesma gramatura aparece duas vezes', () => {
    const [roto] = groupSandpapers([
      product(1, 'Lixa roto 080'),
      product(2, 'Lixa roto 080', { preferredBrand: '3M' }),
      product(3, 'Lixa roto 150'),
    ]);
    expect(roto.items.map((i) => i.showBrand)).toEqual([true, true, false]);
  });
});

describe('lixa repetida e marca', () => {
  const list = [product(1, 'Lixa roto 080'), product(2, 'Lixa a seco 080', { preferredBrand: '3M' }), product(3, 'Lixa roto 150')];
  it('acha a mesma lixa da mesma marca', () => {
    expect(findSandpaper(list, 'roto', 80, 'norton ')?.id).toBe(1);
    expect(findSandpaper(list, 'roto', 80, '3M')).toBeUndefined();
    expect(findSandpaper(list, 'roto', 220, 'Norton')).toBeUndefined();
  });
  it('sugere a marca mais usada nas lixas', () => {
    expect(usualBrand(list)).toBe('Norton');
    expect(usualBrand([])).toBe('');
  });
});
