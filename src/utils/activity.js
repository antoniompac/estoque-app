import { formatQty, roundQty } from './numbers.js';

// Retiradas e compras juntas, do mais novo para o mais antigo, separadas por dia.
// As compras só guardam a data (sem hora), então ficam depois das retiradas do mesmo dia.
export function activityByDay(usage, purchases) {
  const entries = [
    ...usage.map((item) => ({ kind: 'usage', key: `u${item.id}`, date: item.date, at: item.createdAt ?? 0, item })),
    ...purchases.map((item) => ({ kind: 'purchase', key: `p${item.id}`, date: item.date, at: 0, item })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at || b.item.id - a.item.id);
  const days = [];
  for (const entry of entries) {
    if (days.at(-1)?.date !== entry.date) days.push({ date: entry.date, entries: [] });
    days.at(-1).entries.push(entry);
  }
  return days;
}

// Quanto volta ao estoque ao desfazer uma retirada. No armário dá para registrar mais do que havia
// no estoque; nesse caso só volta o que saiu de verdade.
export const returnedQty = (usage) => usage.stockDrop ?? usage.qty;

// Frase para a pessoa conferir antes de desfazer.
export function undoEffect(product, delta) {
  if (!product) return 'O produto já foi apagado, então só o registro sai do histórico.';
  const next = Math.max(0, roundQty(product.currentQty + delta));
  return `O estoque de ${product.name} vai de ${formatQty(product.currentQty)} para ${formatQty(next)}.`;
}
