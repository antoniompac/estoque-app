// As lixas são insumos comuns: o app reconhece o tipo e a gramatura pelo nome
// ("Lixa roto 080"), então nada muda no banco nem no que já estava cadastrado.
export const SANDPAPER_TYPES = [
  { id: 'roto', label: 'Roto orbital', prefix: 'Lixa roto', match: /\b(roto|orbital)\b/, grits: [80, 150, 220, 320, 400, 600, 800] },
  { id: 'seco', label: 'Quadrada a seco', prefix: 'Lixa a seco', match: /\bsec[oa]\b/, grits: [80, 150, 220, 320, 400, 600, 800] },
  { id: 'agua', label: 'Quadrada d’água', prefix: 'Lixa de agua', match: /\bd?agua\b/, grits: [1200, 1500, 2000] },
];

const plain = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export function isSandpaper(product) {
  return product.kind !== 'tinta' && /^lixas?\b/.test(plain(product.name));
}

const validGrit = (n) => Number.isInteger(n) && n >= 16 && n <= 10000;

export function parseGrit(text) {
  const clean = String(text ?? '').trim();
  const n = /^\d+$/.test(clean) ? Number(clean) : NaN;
  return validGrit(n) ? n : NaN;
}

export function parseSandpaper(name) {
  const text = plain(name);
  const type = SANDPAPER_TYPES.find((t) => t.match.test(text));
  const grit = Number(/\b[pg]?(\d{2,5})\b/.exec(text)?.[1]);
  return type && validGrit(grit) ? { type: type.id, grit } : null;
}

export const gritLabel = (grit) => String(grit).padStart(3, '0');

export function sandpaperName(typeId, grit) {
  return `${SANDPAPER_TYPES.find((t) => t.id === typeId).prefix} ${gritLabel(grit)}`;
}

// Um grupo por tipo, da gramatura mais grossa para a mais fina. O que começa com "Lixa" mas não
// dá para classificar vai para "Outras lixas", para nunca sumir da tela.
export function groupSandpapers(products) {
  const groups = [...SANDPAPER_TYPES, { id: 'outras', label: 'Outras lixas' }].map(({ id, label }) => ({ id, label, items: [] }));
  for (const product of products) {
    if (!isSandpaper(product)) continue;
    const parsed = parseSandpaper(product.name);
    groups.find((g) => g.id === (parsed?.type ?? 'outras')).items.push({ product, grit: parsed?.grit ?? null });
  }
  for (const group of groups) {
    group.items.sort((a, b) => a.grit - b.grit || a.product.name.localeCompare(b.product.name, 'pt-BR'));
    for (const item of group.items) {
      item.showBrand = item.grit !== null && group.items.filter((x) => x.grit === item.grit).length > 1;
    }
  }
  return groups.filter((g) => g.items.length > 0);
}

export function findSandpaper(products, typeId, grit, brand) {
  return products.find((p) => {
    if (!isSandpaper(p)) return false;
    const parsed = parseSandpaper(p.name);
    return parsed?.type === typeId && parsed.grit === grit && plain(p.preferredBrand) === plain(brand);
  });
}

export function usualBrand(products) {
  const count = new Map();
  for (const p of products) {
    if (isSandpaper(p) && p.preferredBrand) count.set(p.preferredBrand, (count.get(p.preferredBrand) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}
