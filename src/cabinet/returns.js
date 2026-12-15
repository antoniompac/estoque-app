import { isSandpaper } from '../utils/sandpaper.js';
import { roundQty } from '../utils/numbers.js';

// Quanto sobrou, para o que vem em lata, galão ou pote.
export const LEVELS = [
  { qty: 0.25, label: 'Um pouco' },
  { qty: 0.5, label: 'Metade' },
  { qty: 0.75, label: 'Quase tudo' },
  { qty: 1, label: 'Tudo' },
];

const plain = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const COUNTED = /\b(fita|boina|disco|pano|pincel|rolo|luva|mascara|coador|estopa|papel|escova|espatula)/;
const CONTENT =
  /\b(tinta|verniz|primer|thinner|tiner|diluente|solvente|endurecedor|catalisador|desengraxante|selador|massa|cristalizador|polidor|polir|fosco|esmalte|cera|cola|removedor|fundo|finess|aguarras|alcool|silicone|batida|pasta)/;
const VOLUME = /\d\s*(ml|l|lts?|litros?|kg|g|gr|gramas?|quilos?|gal|galao|galoes)\b/;

// Líquidos e massas voltam pela metade; lixa, fita e coador voltam contados.
export function usesLevel(product) {
  if (product.kind === 'tinta') return true;
  const name = plain(product.name);
  if (isSandpaper(product) || COUNTED.test(name)) return false;
  return CONTENT.test(name) || VOLUME.test(plain(product.packageSize));
}

// O resto da lata que já voltou aberta: com 2,5 no estoque, a aberta tem 0,5.
export function openedPart(product) {
  return usesLevel(product) ? roundQty(product.currentQty % 1) : 0;
}

const RECENT_MS = 3 * 86400000;
const RECENT_SHOWN = 8;

// O que saiu por este tablet nos últimos dias. É quase sempre o que volta, então aparece primeiro na devolução.
export function createRecentTakes({ storage, key, now = Date.now }) {
  function read() {
    try {
      const list = JSON.parse(storage.getItem(key) ?? '[]');
      return Array.isArray(list) ? list.filter((x) => now() - x.at < RECENT_MS) : [];
    } catch {
      return [];
    }
  }

  function write(list) {
    try {
      storage.setItem(key, JSON.stringify(list.slice(0, 60)));
    } catch {
      // sem espaço: a devolução mostra a lista completa
    }
  }

  return {
    productIds: () => [...new Set(read().map((x) => x.productId))].slice(0, RECENT_SHOWN),
    add: (entry) => write([{ at: now(), ...entry }, ...read()]),
    remove: (id) => write(read().filter((x) => x.id !== id)),
    // Devolveu: sai da lista, para não devolver a mesma coisa duas vezes. Entrega o item para o "Errei" recolocar.
    useUp(productId) {
      const list = read();
      const used = list.find((x) => x.productId === productId) ?? null;
      if (used) write(list.filter((x) => x !== used));
      return used;
    },
  };
}
