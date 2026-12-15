import { describe, expect, it } from 'vitest';
import { createTakeQueue } from './queue.js';

function setup({ saved } = {}) {
  const data = new Map(saved ? [['q', saved]] : []);
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const state = { online: true, sent: [], data };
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

  it('registro estragado no aparelho não impede de abrir', () => {
    expect(setup({ saved: '{quebrado' }).open().size()).toBe(0);
  });
});
