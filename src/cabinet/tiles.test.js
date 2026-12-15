import { describe, expect, it } from 'vitest';
import { cans, homeTiles, paintColor, paintRows, productTitle, recentTiles, spoken } from './tiles.js';

const p = (id, name, extra = {}) => ({ id, name, kind: 'insumo', preferredBrand: '', packageSize: '', photo: null, ...extra });

describe('botões do armário', () => {
  it('um botão por tipo de lixa e um por insumo, em ordem fixa', () => {
    const tiles = homeTiles([
      p(1, 'Thinner'),
      p(2, 'Lixa roto 150'),
      p(3, 'Lixa roto 080', { photo: 'foto-roto' }),
      p(4, 'Lixa de agua 1200'),
      p(5, 'Estopa', { photo: 'foto-estopa' }),
      p(6, 'Riviera', { kind: 'tinta' }),
      p(7, 'Lixa 120'),
    ]);
    expect(tiles.map((t) => t.title)).toEqual(['Lixa roto', 'Lixa d’água', 'Tintas', 'Estopa', 'Lixa 120', 'Thinner']);
    expect(tiles[0].photo).toBe('foto-roto');
    expect(tiles[0].grits.map((g) => g.label)).toEqual(['080', '150']);
  });
  it('mostra a marca só quando há dois produtos com o mesmo nome', () => {
    const tiles = homeTiles([p(1, 'Verniz', { preferredBrand: 'Wanda' }), p(2, 'Verniz', { preferredBrand: 'PPG' }), p(3, 'Fita', { preferredBrand: '3M' })]);
    expect(tiles.map((t) => t.detail)).toEqual(['', 'Wanda', 'PPG']);
  });
  it('o que saiu há pouco vira um botão por produto, com o número da lixa e a cor da tinta', () => {
    const products = [p(1, 'Thinner'), p(2, 'Lixa de agua 1200', { photo: 'f' }), p(3, 'Riviera', { kind: 'tinta', color: 'Prata', code: '040' })];
    expect(recentTiles(products, [3, 99, 2, 1]).map((t) => [t.title, t.detail, t.product.id])).toEqual([
      ['Riviera', 'Prata · 040', 3],
      ['Lixa d’água 1200', undefined, 2],
      ['Thinner', undefined, 1],
    ]);
  });
  it('tintas ficam num botão só, em ordem de cor, com a cor de verdade quando não há foto', () => {
    const paint = (id, name, color, extra = {}) => p(id, name, { kind: 'tinta', color, code: '', ...extra });
    const [tintas] = homeTiles([
      paint(1, 'Riviera', 'Prata', { code: '040' }),
      paint(2, 'Eclipse', 'Azul marinho'),
      paint(3, 'Glacial', 'Azul', { photo: 'foto' }),
      paint(4, 'Misteriosa', 'Perolizada'),
    ]);
    expect(tintas.title).toBe('Tintas');
    expect(tintas.paints.map((t) => [t.title, t.detail, t.swatch])).toEqual([
      ['Glacial', 'Azul', null],
      ['Eclipse', 'Azul marinho', '#172554'],
      ['Misteriosa', 'Perolizada', null],
      ['Riviera', 'Prata · 040', '#c3c8ce'],
    ]);
    expect(homeTiles([p(1, 'Fita')]).some((t) => t.paints)).toBe(false);
  });
  it('lista de tintas: as que têm lata primeiro, com quantas há; as que acabaram no fim', () => {
    const paint = (id, name, color, currentQty) => p(id, name, { kind: 'tinta', color, code: '', currentQty });
    const rows = paintRows([
      p(9, 'Thinner', { currentQty: 4 }),
      paint(1, 'Riviera', 'Prata', 2),
      paint(2, 'Glacial', 'Azul', 0),
      paint(3, 'Eclipse', 'Preto', 1),
      paint(4, 'Vulcano', 'Cinza', 0.25),
      paint(5, 'Amazon', 'Verde', 2.5),
    ]);
    expect(rows.map((r) => [r.title, r.stock, r.opened, r.gone])).toEqual([
      ['Vulcano', 'Lata aberta', '', false],
      ['Riviera', '2 latas', '', false],
      ['Eclipse', '1 lata', '', false],
      ['Amazon', '2 latas', '+ 1 aberta', false],
      ['Glacial', 'Acabou', '', true],
    ]);
    expect(rows[1].product.id).toBe(1);
    expect(paintRows([p(9, 'Thinner')])).toEqual([]);
  });
  it('conta latas no singular e no plural', () => {
    expect([1, 2, 10].map(cans)).toEqual(['1 lata', '2 latas', '10 latas']);
  });
  it('reconhece a cor escrita de jeitos diferentes', () => {
    expect(paintColor('Cinza Grafite')).toBe('#3f4650');
    expect(paintColor('BORDÔ')).toBe('#6b1023');
    expect(paintColor('Branca')).toBe('#ffffff');
    expect(paintColor('')).toBeNull();
  });
  it('fala o nome da tinta com a cor, sem repetir', () => {
    expect(productTitle(p(1, 'Riviera', { kind: 'tinta', color: 'Prata' }))).toBe('Riviera Prata');
    expect(productTitle(p(1, 'Preto Fosco', { kind: 'tinta', color: 'Preto' }))).toBe('Preto Fosco');
  });
  it('nome simples para ler e ouvir', () => {
    expect(productTitle(p(1, 'Lixa roto 080'))).toBe('Lixa roto 080');
    expect(spoken('Lixa roto 080')).toBe('Lixa roto 80');
    expect(productTitle(p(1, 'Thinner'))).toBe('Thinner');
    expect(spoken('Primer 2500')).toBe('Primer 2500');
  });
});
