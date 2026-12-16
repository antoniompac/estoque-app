// Os itens que aparecem na faixa: se não couberem todos, os últimos, com um lugar guardado para o "+3".
export function splitTaken(items, room) {
  if (items.length <= room) return { shown: items, hidden: 0 };
  const shown = items.slice(1 - room);
  return { shown, hidden: items.length - shown.length };
}

export function takenTitle(items) {
  if (items.every((x) => !x.back)) return 'Você pegou';
  return items.every((x) => x.back) ? 'Você devolveu' : 'Anotado';
}

const ECHO_MS = 600;
const SAME_PLACE = 70;

// O segundo toque de um toque duplo cai no mesmo lugar, mas a tela já trocou: não vale.
// Quem toca depressa em outro botão não é segurado.
export function isEcho(last, tap, screenChangedAt) {
  if (!last || screenChangedAt < last.at || tap.at - screenChangedAt >= ECHO_MS) return false;
  return Math.hypot(tap.x - last.x, tap.y - last.y) < SAME_PLACE;
}
