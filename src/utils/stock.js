export function itemsToBuy(products) {
  return products
    .filter((p) => p.kind !== 'tinta' && p.currentQty < p.minQty)
    .map((p) => ({ ...p, missing: p.minQty - p.currentQty }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function monthOf(date) {
  return date.slice(0, 7);
}

export function previousMonth(month) {
  const [year, m] = month.split('-').map(Number);
  const d = new Date(year, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthlyReport(purchases, month) {
  const byProduct = new Map();
  for (const p of purchases) {
    if (monthOf(p.date) !== month) continue;
    const row = byProduct.get(p.productId) ?? { productName: p.productName, count: 0, qty: 0, total: 0 };
    row.count += 1;
    row.qty += p.qty;
    row.total += p.total;
    byProduct.set(p.productId, row);
  }
  const products = [...byProduct.values()].sort((a, b) => b.total - a.total);
  return { total: products.reduce((sum, r) => sum + r.total, 0), products };
}

export function supportedBrands(purchases, supplierId) {
  const brands = purchases
    .filter((p) => p.supplierId === supplierId && p.brand)
    .map((p) => p.brand);
  return [...new Set(brands)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function priceInsight(purchases, productId, brand = '') {
  const matches = purchases.filter(
    (p) => p.productId === productId && (!brand || p.brand === brand),
  );
  if (matches.length === 0) return null;
  const sorted = [...matches].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const last = sorted[0];
  const avgUnitCost = matches.reduce((sum, p) => sum + p.unitCost, 0) / matches.length;
  return {
    lastUnitCost: last.unitCost,
    lastDate: last.date,
    lastSupplierName: last.supplierName,
    avgUnitCost,
    count: matches.length,
  };
}

export function supplierPriceComparison(purchases) {
  const byKey = new Map();
  for (const p of purchases) {
    if (!p.brand || !p.supplierName) continue;
    const key = `${p.productName}|${p.brand}`;
    if (!byKey.has(key)) byKey.set(key, { productName: p.productName, brand: p.brand, suppliers: new Map() });
    const entry = byKey.get(key);
    const row = entry.suppliers.get(p.supplierName) ?? { qty: 0, total: 0 };
    row.qty += p.qty;
    row.total += p.total;
    entry.suppliers.set(p.supplierName, row);
  }
  const result = [];
  for (const { productName, brand, suppliers } of byKey.values()) {
    if (suppliers.size < 2) continue;
    const rows = [...suppliers.entries()]
      .map(([supplierName, r]) => ({ supplierName, avgUnit: r.total / r.qty }))
      .sort((a, b) => a.avgUnit - b.avgUnit);
    result.push({ productName, brand, rows });
  }
  return result.sort(
    (a, b) => a.productName.localeCompare(b.productName, 'pt-BR') || a.brand.localeCompare(b.brand, 'pt-BR'),
  );
}

export function brandsForProduct(purchases, productId) {
  const brands = purchases
    .filter((p) => p.productId === productId && p.brand)
    .map((p) => p.brand);
  return [...new Set(brands)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function sizesForProduct(purchases, productId) {
  const sizes = purchases
    .filter((p) => p.productId === productId && p.packageSize)
    .map((p) => p.packageSize);
  return [...new Set(sizes)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function isBrandExcluded(brand, excludedBrands = []) {
  if (!brand) return false;
  const b = brand.toLowerCase();
  return excludedBrands.some(
    (x) => x && (b.includes(x.toLowerCase()) || x.toLowerCase().includes(b)),
  );
}

export function purchaseOrderText(items, supplierName) {
  const header = supplierName ? `Pedido de compra - ${supplierName}` : 'Pedido de compra';
  const lines = items.map((i) => {
    const details = [i.preferredBrand, i.packageSize].filter(Boolean).join(' · ');
    const qty = String(Math.round(i.missing * 1000) / 1000).replace('.', ',');
    return `- ${i.name}${details ? ` (${details})` : ''}: ${qty} un`;
  });
  return [header, '', ...lines].join('\n');
}

export function brandComparison(purchases) {
  const byProduct = new Map();
  for (const p of purchases) {
    if (!p.brand) continue;
    if (!byProduct.has(p.productName)) byProduct.set(p.productName, new Map());
    const brands = byProduct.get(p.productName);
    const row = brands.get(p.brand) ?? { qty: 0, total: 0 };
    row.qty += p.qty;
    row.total += p.total;
    brands.set(p.brand, row);
  }
  const result = [];
  for (const [productName, brands] of byProduct) {
    if (brands.size < 2) continue;
    const rows = [...brands.entries()]
      .map(([brand, r]) => ({ brand, avgUnit: r.total / r.qty }))
      .sort((a, b) => a.avgUnit - b.avgUnit);
    result.push({ productName, rows });
  }
  return result.sort((a, b) => a.productName.localeCompare(b.productName, 'pt-BR'));
}

export function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function today() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
