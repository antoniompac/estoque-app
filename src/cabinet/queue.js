// Fila das retiradas e devoluções do armário. Cada uma é gravada no aparelho antes de ir para a nuvem, então
// não se perde se a internet cair ou o tablet desligar. O número único (id) impede contar duas vezes.
export function createTakeQueue({ storage, key, send, isPermanent = () => false, onChange = () => {} }) {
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
    onChange(ops.length);
  }

  async function sendAll() {
    while (ops.length > 0) {
      const op = ops[0];
      op.tried = true;
      save();
      try {
        await send(op);
      } catch (error) {
        // Sem internet ou servidor fora: tenta depois. Produto apagado: não adianta insistir.
        if (!isPermanent(error)) return;
      }
      ops = ops.filter((x) => x !== op);
      save();
    }
  }

  function flush() {
    running ??= sendAll().finally(() => {
      running = null;
    });
    return running;
  }

  return {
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
    undo(id) {
      // Se nunca saiu do aparelho, basta tirar da fila. Se já tentou enviar, pode ter chegado: desfaz na nuvem.
      const waiting = ops.find((x) => x.op !== 'undo' && x.id === id);
      if (waiting && !waiting.tried) ops = ops.filter((x) => x !== waiting);
      else ops.push({ op: 'undo', id });
      save();
      return flush();
    },
  };
}
