import { roundQty } from '../utils/numbers.js';

// Quanto cada registro mexe no estoque.
const changeOf = (op) => ({ take: -op.qty, return: op.qty })[op.op] ?? op.change ?? 0;

// O estoque como vai ficar quando esses registros chegarem na nuvem.
export function withPending(products, ops) {
  const changes = new Map();
  for (const op of ops) changes.set(op.productId, (changes.get(op.productId) ?? 0) + changeOf(op));
  if (changes.size === 0) return products;
  return products.map((p) =>
    changes.get(p.id) ? { ...p, currentQty: Math.max(0, roundQty(p.currentQty + changes.get(p.id))) } : p,
  );
}

// Fila das retiradas e devoluções do armário. Cada uma é gravada no aparelho antes de ir para a nuvem, então
// não se perde se a internet cair ou o tablet desligar. O número único (id) impede contar duas vezes.
export function createTakeQueue({ storage, key, send, isPermanent = () => false, onChange = () => {}, onSent = () => {} }) {
  let ops = read();
  let running = null;

  function read() {
    try {
      const list = JSON.parse(storage.getItem(key) ?? '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function save() {
    try {
      storage.setItem(key, JSON.stringify(ops));
    } catch {
      // sem espaço: continua na memória até conseguir enviar
    }
    onChange([...ops]);
  }

  async function sendAll() {
    while (ops.length > 0) {
      const op = ops[0];
      op.tried = true;
      save();
      let sent = true;
      try {
        await send(op);
      } catch (error) {
        // Sem internet ou servidor fora: tenta depois. Produto apagado: não adianta insistir.
        if (!isPermanent(error)) return;
        sent = false;
      }
      ops = ops.filter((x) => x !== op);
      save();
      if (sent) onSent(op);
    }
  }

  function flush() {
    running ??= sendAll().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    list: () => [...ops],
    size: () => ops.length,
    flush,
    take(take) {
      ops.push({ ...take, op: 'take' });
      save();
      return flush();
    },
    giveBack(item) {
      ops.push({ ...item, op: 'return' });
      save();
      return flush();
    },
    // change: quanto o estoque muda ao desfazer, para mostrar na hora.
    undo(id, { productId, change } = {}) {
      // Se nunca saiu do aparelho, basta tirar da fila. Se já tentou enviar, pode ter chegado: desfaz na nuvem.
      const waiting = ops.find((x) => x.op !== 'undo' && x.id === id);
      if (waiting && !waiting.tried) ops = ops.filter((x) => x !== waiting);
      else ops.push({ op: 'undo', id, productId, change });
      save();
      return flush();
    },
  };
}
