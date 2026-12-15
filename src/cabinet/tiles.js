import { gritLabel, groupSandpapers, parseSandpaper } from '../utils/sandpaper.js';

const TYPE_TITLE = { roto: 'Lixa roto', seco: 'Lixa a seco', agua: 'Lixa d’água' };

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
  return [...lixas, ...items];
}

// Como mostrar e falar o produto: "Lixa d’água 1200" em vez de "Lixa de agua 1200".
export function productTitle(product) {
  const parsed = parseSandpaper(product.name);
  return parsed && /^\s*lixa/i.test(product.name) ? `${TYPE_TITLE[parsed.type]} ${gritLabel(parsed.grit)}` : product.name;
}

export const spoken = (title) => title.replace(/\b0+(?=\d)/g, '');
