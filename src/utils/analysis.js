import { formatBRL, monthlyReport, monthOf, previousMonth } from './stock.js';
import { formatQty, roundQty } from './numbers.js';

const DAY = 86400000;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY);
}

export function monthLabel(month) {
  const [y, m] = month.split('-');
  return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// Consumo por dia de cada produto, a partir das baixas registradas. Devoluções são baixas negativas e descontam.
// Conta do primeiro registro de baixa (de qualquer produto) até hoje, no máximo 90 dias.
// Com menos de 7 dias de registro ainda não dá para estimar, e o mapa volta vazio.
export function consumptionRates(usage, todayIso, windowDays = 90) {
  const rates = new Map();
  if (usage.length === 0) return rates;
  const earliest = usage.reduce((min, u) => (u.date < min ? u.date : min), usage[0].date);
  const span = Math.min(windowDays, daysBetween(earliest, todayIso) + 1);
  if (span < 7) return rates;
  for (const u of usage) {
    const age = daysBetween(u.date, todayIso);
    if (age < 0 || age >= windowDays) continue;
    rates.set(u.productId, (rates.get(u.productId) ?? 0) + u.qty);
  }
  for (const [id, total] of rates) {
    if (roundQty(total) > 0) rates.set(id, total / span);
    else rates.delete(id);
  }
  return rates;
}

export function daysLeft(product, rates) {
  const rate = rates.get(product.id);
  if (!rate) return null;
  return Math.floor(product.currentQty / rate);
}

// Insumos que ainda estão no mínimo ou acima, mas devem acabar dentro do prazo.
export function runningOut(products, rates, horizonDays = 15) {
  return products
    .filter((p) => p.kind !== 'tinta' && p.currentQty >= p.minQty)
    .map((p) => ({ ...p, daysLeft: daysLeft(p, rates) }))
    .filter((p) => p.daysLeft !== null && p.daysLeft <= horizonDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function monthlyTotals(purchases, endMonth, count = 12) {
  const months = [endMonth];
  while (months.length < count) months.unshift(previousMonth(months[0]));
  const totals = new Map(months.map((m) => [m, 0]));
  for (const p of purchases) {
    const m = monthOf(p.date);
    if (totals.has(m)) totals.set(m, totals.get(m) + p.total);
  }
  return months.map((month) => ({ month, total: totals.get(month) }));
}

function csvField(value) {
  const text = String(value ?? '');
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const money = (n) => (Number(n) || 0).toFixed(2).replace('.', ',');

export function purchasesCsv(purchases) {
  const header = ['Data', 'Fornecedor', 'Nota', 'Produto', 'Marca', 'Tamanho', 'Quantidade', 'Preço unitário', 'Total'];
  const sorted = [...purchases].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const rows = sorted.map((p) =>
    [
      formatDate(p.date),
      p.supplierName ?? '',
      p.noteNumber ?? '',
      p.productName,
      p.brand ?? '',
      p.packageSize ?? '',
      formatQty(p.qty),
      money(p.unitCost),
      money(p.total),
    ]
      .map(csvField)
      .join(';'),
  );
  return [header.join(';'), ...rows].join('\r\n');
}

// Compras antigas guardavam a foto da nota em cada item. Aqui a foto sai do item e fica uma só por nota.
export function splitNotePhotos(historyRows) {
  const photos = new Map();
  const rows = historyRows.map((row) => {
    const { photo, ...rest } = row;
    if (!photo) return rest;
    const receiptId = row.receiptId ?? `single-${row.id}`;
    if (!photos.has(receiptId)) photos.set(receiptId, photo);
    return { ...rest, receiptId };
  });
  return { rows, photos: [...photos].map(([receiptId, photo]) => ({ receiptId, photo })) };
}

const label = (p) => {
  const details = [p.brand, p.packageSize].filter(Boolean).join(' · ');
  return details ? `${p.productName} (${details})` : p.productName;
};
// Preço só se compara entre compras do mesmo produto, marca e tamanho de embalagem.
const sameItemKey = (p) => `${p.productId}|${p.brand ?? ''}|${p.packageSize ?? ''}`;
const pct = (ratio) => `${Math.round(Math.abs(ratio - 1) * 100)}%`;

function monthVsAverage(purchases, month) {
  const current = monthlyReport(purchases, month).total;
  const previous = [];
  let m = month;
  for (let i = 0; i < 3; i++) {
    m = previousMonth(m);
    const total = monthlyReport(purchases, m).total;
    if (total > 0) previous.push(total);
  }
  if (previous.length === 0 || current === 0) return [];
  const avg = previous.reduce((s, t) => s + t, 0) / previous.length;
  const ratio = current / avg;
  if (Math.abs(ratio - 1) < 0.15) return [];
  const up = ratio > 1;
  return [
    {
      tone: up ? 'warn' : 'good',
      title: `Gasto de ${monthLabel(month)} está ${pct(ratio)} ${up ? 'acima' : 'abaixo'} da média`,
      detail: `${formatBRL(current)} no mês, contra média de ${formatBRL(avg)} nos ${previous.length} mês(es) anteriores com compra.`,
    },
  ];
}

function priceRises(purchases, month) {
  const groups = new Map();
  for (const p of purchases) {
    const key = sameItemKey(p);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const result = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const last = sorted.at(-1);
    if (monthOf(last.date) !== month) continue;
    const before = sorted.slice(0, -1);
    const avg = before.reduce((s, p) => s + p.unitCost, 0) / before.length;
    if (!(avg > 0)) continue;
    const ratio = last.unitCost / avg;
    if (ratio < 1.1) continue;
    result.push({
      tone: 'warn',
      title: `${label(last)} subiu ${pct(ratio)}`,
      detail: `Última compra ${formatBRL(last.unitCost)}${last.supplierName ? ` na ${last.supplierName}` : ''}; antes, média de ${formatBRL(avg)}.`,
    });
  }
  return result;
}

function supplierSavings(purchases) {
  const groups = new Map();
  for (const p of purchases) {
    if (!p.supplierName) continue;
    const key = sameItemKey(p);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const result = [];
  for (const items of groups.values()) {
    const bySupplier = new Map();
    for (const p of items) {
      const row = bySupplier.get(p.supplierName) ?? { qty: 0, total: 0 };
      row.qty += p.qty;
      row.total += p.total;
      bySupplier.set(p.supplierName, row);
    }
    if (bySupplier.size < 2) continue;
    const avgs = [...bySupplier].map(([name, r]) => ({ name, avg: r.total / r.qty }));
    avgs.sort((a, b) => a.avg - b.avg);
    const cheapest = avgs[0];
    const extra = items
      .filter((p) => p.supplierName !== cheapest.name)
      .reduce((s, p) => s + Math.max(0, p.unitCost - cheapest.avg) * p.qty, 0);
    if (extra < 5) continue;
    const others = avgs.slice(1).map((a) => `${formatBRL(a.avg)} na ${a.name}`).join(', ');
    result.push({
      tone: 'info',
      extra,
      title: `${label(items[0])} sai mais barato na ${cheapest.name}`,
      detail: `Média de ${formatBRL(cheapest.avg)} por unidade, contra ${others}. Comprando sempre lá, você teria gasto ${formatBRL(extra)} a menos.`,
    });
  }
  return result.sort((a, b) => b.extra - a.extra).map(({ extra, ...rest }) => rest);
}

function minimumAdvice(products, rates, coverDays = 15) {
  const result = [];
  for (const p of products) {
    if (p.kind === 'tinta') continue;
    const rate = rates.get(p.id);
    if (!rate) continue;
    const perMonth = formatQty(Math.round(rate * 30 * 10) / 10);
    const suggested = Math.ceil(rate * coverDays);
    const lasts = Math.floor(p.minQty / rate);
    if (suggested > p.minQty) {
      result.push({
        tone: 'warn',
        title: `${p.name}: mínimo baixo para o seu uso`,
        detail: `Você usa ~${perMonth} por mês. O mínimo ${formatQty(p.minQty)} dá para ~${lasts} dias. Sugestão: mínimo ${suggested} (${coverDays} dias de uso).`,
      });
    } else if (lasts > 60 && p.minQty > suggested * 2) {
      result.push({
        tone: 'info',
        title: `${p.name}: mínimo alto, dinheiro parado`,
        detail: `Você usa ~${perMonth} por mês, e o mínimo ${formatQty(p.minQty)} dura ~${lasts} dias. Dá para baixar para ${Math.max(1, suggested)}.`,
      });
    }
  }
  return result;
}

function runningOutAdvice(products, rates) {
  return runningOut(products, rates).map((p) => ({
    tone: 'warn',
    title: `${p.name} deve acabar em ~${p.daysLeft} dias`,
    detail: `Tem ${formatQty(p.currentQty)} e você usa ~${formatQty(Math.round(rates.get(p.id) * 30 * 10) / 10)} por mês.`,
  }));
}

function concentration(purchases, month) {
  const report = monthlyReport(purchases, month);
  if (report.products.length < 4 || report.total === 0) return [];
  const top = report.products.slice(0, 3);
  const share = top.reduce((s, r) => s + r.total, 0) / report.total;
  if (share < 0.5) return [];
  return [
    {
      tone: 'info',
      title: `3 produtos fazem ${Math.round(share * 100)}% do gasto do mês`,
      detail: `${top.map((r) => `${r.productName} (${formatBRL(r.total)})`).join(', ')}. Negociar o preço deles é o que mais faz diferença.`,
    },
  ];
}

function supplierShare(purchases, month) {
  const bySupplier = new Map();
  let total = 0;
  for (const p of purchases) {
    if (monthOf(p.date) !== month) continue;
    total += p.total;
    const name = p.supplierName ?? 'Sem fornecedor';
    bySupplier.set(name, (bySupplier.get(name) ?? 0) + p.total);
  }
  if (bySupplier.size < 2 || total === 0) return [];
  const [name, value] = [...bySupplier].sort((a, b) => b[1] - a[1])[0];
  return [
    {
      tone: 'info',
      title: `${name} levou ${Math.round((value / total) * 100)}% das compras do mês`,
      detail: `${formatBRL(value)} de ${formatBRL(total)}.`,
    },
  ];
}

// Cruza compras, estoque e baixas e devolve observações em português, das mais urgentes para as informativas.
export function insights({ purchases, products, usage, month, todayIso }) {
  const rates = consumptionRates(usage, todayIso);
  const all = [
    ...runningOutAdvice(products, rates),
    ...monthVsAverage(purchases, month),
    ...priceRises(purchases, month),
    ...minimumAdvice(products, rates),
    ...supplierSavings(purchases),
    ...concentration(purchases, month),
    ...supplierShare(purchases, month),
  ];
  const order = { warn: 0, info: 1, good: 2 };
  return all.sort((a, b) => order[a.tone] - order[b.tone]);
}
