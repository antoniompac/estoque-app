import { describe, expect, it } from 'vitest';
import { isEcho, splitTaken, takenTitle } from './taken.js';

const items = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const ids = (list) => list.map((x) => x.id);

describe('faixa do que já foi marcado', () => {
  it('mostra tudo quando cabe; se não cabe, os últimos e quantos ficaram de fora', () => {
    expect(splitTaken(items(4), 4)).toEqual({ shown: items(4), hidden: 0 });
    const many = splitTaken(items(7), 4);
    expect(ids(many.shown)).toEqual([5, 6, 7]);
    expect(many.hidden).toBe(4);
    expect(splitTaken([], 4)).toEqual({ shown: [], hidden: 0 });
  });

  it('o título diz se ele pegou, devolveu ou fez os dois', () => {
    expect(takenTitle([{ back: false }, { back: false }])).toBe('Você pegou');
    expect(takenTitle([{ back: true }])).toBe('Você devolveu');
    expect(takenTitle([{ back: true }, { back: false }])).toBe('Anotado');
  });
});

describe('toque repetido', () => {
  const tap = { x: 500, y: 400, at: 1000 };
  it('ignora o segundo toque no mesmo lugar logo depois de a tela trocar', () => {
    expect(isEcho(tap, { x: 510, y: 395, at: 1150 }, 1010)).toBe(true);
    expect(isEcho(tap, { x: 540, y: 430, at: 1500 }, 1010)).toBe(true);
  });
  it('aceita toque rápido em outro lugar', () => {
    expect(isEcho(tap, { x: 800, y: 400, at: 1150 }, 1010)).toBe(false);
  });
  it('aceita tocar no mesmo lugar depois de um tempo, ou se a tela não trocou', () => {
    expect(isEcho(tap, { x: 500, y: 400, at: 1700 }, 1010)).toBe(false);
    expect(isEcho(tap, { x: 500, y: 400, at: 1150 }, 0)).toBe(false);
    expect(isEcho(null, { x: 500, y: 400, at: 1150 }, 1010)).toBe(false);
  });
});
