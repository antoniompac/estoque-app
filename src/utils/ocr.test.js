import { describe, it, expect } from 'vitest';
import { moneyCandidates } from './ocr.js';

describe('moneyCandidates', () => {
  it('reconhece valores no formato brasileiro, do maior para o menor', () => {
    expect(moneyCandidates('TOTAL 45,00 QTD 3 UNIT 15,00')).toEqual([45, 15]);
  });

  it('ignora números sem duas casas decimais', () => {
    expect(moneyCandidates('Pedido numero 12345 data 10/12/2026')).toEqual([]);
  });

  it('remove valores repetidos', () => {
    expect(moneyCandidates('45,00 e também 45,00')).toEqual([45]);
  });
});
