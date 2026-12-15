import { describe, expect, it } from 'vitest';
import { createTakeQueue, withPending } from './queue.js';

function setup({ saved } = {}) {
  const data = new Map(saved ? [['q', saved]] : []);
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const state = { online: true, sent: [], settled: [], waiting: [], data };
  const open = () =>
    createTakeQueue({
      storage,
      key: 'q',
      isPermanent: (e) => e.code === 'P0001',
      send: async (op) => {
        await Promise.resolve();
        if (!state.online) throw new Error('Failed to fetch');
        if (op.productId === 999) throw Object.assign(new Error('Produto não encontrado.'), { code: 'P0001' });
        state.sent.push(`${op.op}:${op.id}`);
      },
      onChange: (ops) => {
        state.waiting = ops;
      },
      onSent: (op) => state.settled.push(op),
    });
  return { state, open };
}

describe('fila do armário', () => {
  it('com internet envia na hora e esvazia', async () => {
    const { state, open } = setup();
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    expect(state.sent).toEqual(['take:a']);
    expect(q.size()).toBe(0);
  });

  it('sem internet guarda, sobrevive a desligar o tablet e envia em ordem depois', async () => {
    const { state, open } = setup();
    state.online = false;
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.take({ id: 'b', productId: 2, qty: 3 });
    expect(q.size()).toBe(2);
    state.online = true;
    const again = open();
    expect(again.size()).toBe(2);
    await again.flush();
    expect(state.sent).toEqual(['take:a', 'take:b']);
    expect(again.size()).toBe(0);
  });

  it('desfazer o que ainda nem foi tentado só tira da fila', async () => {
    const { state, open } = setup();
    state.online = false;
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.take({ id: 'b', productId: 2, qty: 1 });
    await q.undo('b');
    state.online = true;
    await q.flush();
    expect(state.sent).toEqual(['take:a']);
  });

  it('desfazer o que pode ter chegado manda o desfazer depois da retirada', async () => {
    const { state, open } = setup();
    state.online = false;
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.undo('a');
    state.online = true;
    await q.flush();
    expect(state.sent).toEqual(['take:a', 'undo:a']);
  });

  it('desfazer enquanto está enviando também funciona', async () => {
    const { state, open } = setup();
    const q = open();
    q.take({ id: 'a', productId: 1, qty: 1 });
    await q.undo('a');
    await q.flush();
    expect(state.sent).toEqual(['take:a', 'undo:a']);
  });

  it('devolução segue a mesma fila, em ordem, e também pode ser desfeita', async () => {
    const { state, open } = setup();
    state.online = false;
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.giveBack({ id: 'b', productId: 1, qty: 0.5 });
    await q.giveBack({ id: 'c', productId: 1, qty: 1 });
    await q.undo('c');
    state.online = true;
    await q.flush();
    await q.undo('b');
    expect(state.sent).toEqual(['take:a', 'return:b', 'undo:b']);
  });

  it('produto apagado não trava as outras retiradas', async () => {
    const { state, open } = setup();
    const q = open();
    await q.take({ id: 'x', productId: 999, qty: 1 });
    await q.take({ id: 'a', productId: 1, qty: 1 });
    expect(state.sent).toEqual(['take:a']);
    expect(q.size()).toBe(0);
  });

  it('mostra o estoque já com o que ainda não foi para a nuvem', async () => {
    const { state, open } = setup();
    const products = [{ id: 1, currentQty: 2 }, { id: 2, currentQty: 1 }, { id: 3, currentQty: 7 }];
    const shown = () => withPending(products, state.waiting).map((p) => p.currentQty);
    state.online = false;
    const q = open();
    expect(withPending(products, [])).toBe(products);
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.giveBack({ id: 'b', productId: 1, qty: 0.5 });
    await q.take({ id: 'c', productId: 2, qty: 5 });
    expect(shown()).toEqual([1.5, 0, 7]);
    await q.undo('b', { productId: 1, change: -0.5 });
    await q.undo('c', { productId: 2, change: 5 });
    expect(shown()).toEqual([1, 1, 7]);
    expect(withPending(products, state.waiting)[2]).toBe(products[2]);
  });

  it('avisa o que chegou na nuvem, para o número não piscar, e não avisa o que foi recusado', async () => {
    const { state, open } = setup();
    const q = open();
    await q.take({ id: 'a', productId: 1, qty: 1 });
    await q.take({ id: 'x', productId: 999, qty: 1 });
    await q.undo('a', { productId: 1, change: 1 });
    expect(state.settled.map((op) => op.id)).toEqual(['a', 'a']);
    expect(withPending([{ id: 1, currentQty: 2 }], state.settled)[0].currentQty).toBe(2);
    expect(state.waiting).toEqual([]);
  });

  it('registro estragado no aparelho não impede de abrir', () => {
    expect(setup({ saved: '{quebrado' }).open().size()).toBe(0);
  });
});
