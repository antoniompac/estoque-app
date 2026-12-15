import { describe, expect, it } from 'vitest';
import { homeTiles, productTitle, spoken } from './tiles.js';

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
    expect(tiles.map((t) => t.title)).toEqual(['Lixa roto', 'Lixa d’água', 'Estopa', 'Lixa 120', 'Thinner']);
    expect(tiles[0].photo).toBe('foto-roto');
    expect(tiles[0].grits.map((g) => g.label)).toEqual(['080', '150']);
  });
  it('mostra a marca só quando há dois produtos com o mesmo nome', () => {
    const tiles = homeTiles([p(1, 'Verniz', { preferredBrand: 'Wanda' }), p(2, 'Verniz', { preferredBrand: 'PPG' }), p(3, 'Fita', { preferredBrand: '3M' })]);
    expect(tiles.map((t) => t.detail)).toEqual(['', 'Wanda', 'PPG']);
  });
  it('nome simples para ler e ouvir', () => {
    expect(productTitle(p(1, 'Lixa roto 080'))).toBe('Lixa roto 080');
    expect(spoken('Lixa roto 080')).toBe('Lixa roto 80');
    expect(productTitle(p(1, 'Thinner'))).toBe('Thinner');
    expect(spoken('Primer 2500')).toBe('Primer 2500');
  });
});
