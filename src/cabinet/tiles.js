import { roundQty } from '../utils/numbers.js';
import { gritLabel, groupSandpapers, parseSandpaper } from '../utils/sandpaper.js';

const TYPE_TITLE = { roto: 'Lixa roto', seco: 'Lixa a seco', agua: 'Lixa d’água' };

// Cor de verdade para o botão da tinta sem foto. A ordem importa: "cinza grafite" é grafite, "azul marinho" é marinho.
const PAINT_COLORS = [
  ['grafite', '#3f4650'],
  ['chumbo', '#4b5563'],
  ['marinho', '#172554'],
  ['vinho', '#6b1023'],
  ['bordo', '#6b1023'],
  ['dourad', '#c9a227'],
  ['champagne', '#e4d3b0'],
  ['champanhe', '#e4d3b0'],
  ['bege', '#d9c3a0'],
  ['prata', '#c3c8ce'],
  ['cinza', '#808791'],
  ['branc', '#ffffff'],
  ['pret', '#111111'],
  ['vermelh', '#c81e1e'],
  ['laranja', '#ea6a0c'],
  ['amarel', '#f5c400'],
  ['verde', '#1f7a3a'],
  ['azul', '#1d4fb8'],
  ['rox', '#6b2fa0'],
  ['rosa', '#ec6fa5'],
  ['marrom', '#6b4226'],
];

export function paintColor(text) {
  const t = String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return PAINT_COLORS.find(([word]) => t.includes(word))?.[1] ?? null;
}

// Na mesma ordem da lista de tintas do app: por cor e depois por nome.
function paintTiles(products) {
  return products
    .filter((p) => p.kind === 'tinta')
    .sort((a, b) => (a.color ?? '').localeCompare(b.color ?? '', 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR') || a.id - b.id)
    .map((product) => ({
      key: `tinta-${product.id}`,
      title: product.name,
      detail: [product.color, product.code].filter(Boolean).join(' · '),
      photo: product.photo,
      swatch: product.photo ? null : paintColor(product.color) ?? paintColor(product.name),
      product,
    }));
}

export const cans = (n) => (n === 1 ? '1 lata' : `${n} latas`);

// Lista de tintas da tela inicial: as que têm lata primeiro, com quantas há. As que acabaram vão para o
// fim, mas continuam ali: é por elas que a pessoa devolve a sobra da última lata.
export function paintRows(products) {
  const rows = paintTiles(products).map((tile) => {
    const qty = roundQty(tile.product.currentQty);
    const whole = Math.floor(qty);
    const open = qty > whole;
    const gone = !(qty > 0);
    const stock = gone ? 'Acabou' : whole === 0 ? 'Lata aberta' : cans(whole);
    return { ...tile, gone, stock, opened: whole > 0 && open ? '+ 1 aberta' : '' };
  });
  return [...rows.filter((r) => !r.gone), ...rows.filter((r) => r.gone)];
}

// Botões da tela inicial do armário: um por tipo de lixa (com a foto de qualquer lixa desse tipo)
// e um por insumo, sempre na mesma ordem, para a pessoa decorar o lugar de cada um.
export function homeTiles(products) {
  const groups = groupSandpapers(products);
  const types = groups.filter((g) => g.id !== 'outras');
  const inTypes = new Set(types.flatMap((g) => g.items.map((i) => i.product.id)));
  const lixas = types.map((g) => ({
    key: `tipo-${g.id}`,
    title: TYPE_TITLE[g.id],
    photo: g.items.find((i) => i.product.photo)?.product.photo ?? null,
    grits: g.items.map(({ product, grit, showBrand }) => ({
      product,
      label: gritLabel(grit),
      detail: showBrand ? product.preferredBrand : '',
    })),
  }));
  const others = products.filter((p) => p.kind !== 'tinta' && !inTypes.has(p.id));
  const repeated = (p) => others.filter((o) => o.name.toLowerCase() === p.name.toLowerCase()).length > 1;
  const items = [...others]
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id - b.id)
    .map((product) => ({
      key: `produto-${product.id}`,
      title: product.name,
      detail: repeated(product) ? [product.preferredBrand, product.packageSize].filter(Boolean).join(' ') : '',
      photo: product.photo,
      product,
    }));
  const paints = paintTiles(products);
  const tintas = paints.length > 0 ? [{ key: 'tintas', title: 'Tintas', rainbow: true, paints }] : [];
  return [...lixas, ...tintas, ...items];
}

// Botões do que saiu há pouco, do mais novo para o mais antigo: um por produto, já com o número da lixa.
export function recentTiles(products, ids) {
  const paints = paintTiles(products);
  return ids
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean)
    .map(
      (product) =>
        paints.find((t) => t.product === product) ?? {
          key: `recente-${product.id}`,
          title: productTitle(product),
          photo: product.photo,
          product,
        },
    );
}

// Como mostrar e falar o produto: "Lixa d’água 1200" em vez de "Lixa de agua 1200".
export function productTitle(product) {
  if (product.kind === 'tinta') {
    const repeats = product.name.toLowerCase().includes((product.color ?? '').toLowerCase());
    return repeats ? product.name : `${product.name} ${product.color}`;
  }
  const parsed = parseSandpaper(product.name);
  return parsed && /^\s*lixa/i.test(product.name) ? `${TYPE_TITLE[parsed.type]} ${gritLabel(parsed.grit)}` : product.name;
}

export const spoken = (title) => title.replace(/\b0+(?=\d)/g, '');
