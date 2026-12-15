import { daysLeft } from './analysis.js';
import { formatQty } from './numbers.js';

// Consumo do produto em uma linha, para as listas do estoque. Sem histórico suficiente, devolve null.
export function usageLine(product, rates) {
  const rate = rates.get(product.id);
  if (!rate) return null;
  const perMonth = formatQty(Math.round(rate * 30 * 10) / 10);
  const left = daysLeft(product, rates);
  return `Usa ~${perMonth}/mês · ${left === 0 ? 'acabou' : `dura ~${left} dias`}`;
}
