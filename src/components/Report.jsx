import { useState } from 'react';
import {
  brandComparison,
  currentMonth,
  formatBRL,
  monthlyReport,
  monthOf,
  previousMonth,
  supplierPriceComparison,
  today,
} from '../utils/stock.js';
import { insights, monthLabel, monthlyTotals, purchasesCsv } from '../utils/analysis.js';
import { formatQty } from '../utils/numbers.js';
import { exportCsv } from '../utils/files.js';

function MonthChart({ purchases, month, onPick }) {
  const data = monthlyTotals(purchases, currentMonth(), 12);
  const max = Math.max(...data.map((d) => d.total), 1);
  const withSpend = data.filter((d) => d.total > 0);
  const avg = withSpend.length ? withSpend.reduce((s, d) => s + d.total, 0) / withSpend.length : 0;

  return (
    <section className="card">
      <h2>Gasto mês a mês</h2>
      <div className="bars" role="list">
        {data.map((d) => (
          <button
            key={d.month}
            type="button"
            role="listitem"
            className={d.month === month ? 'bar-col active' : 'bar-col'}
            onClick={() => onPick(d.month)}
            aria-label={`${monthLabel(d.month)}: ${formatBRL(d.total)}`}
            title={`${monthLabel(d.month)}: ${formatBRL(d.total)}`}
          >
            <span className="bar-track">
              <span className="bar" style={{ height: `${(d.total / max) * 100}%` }} />
            </span>
            <span className="bar-label">{monthLabel(d.month).slice(0, 3)}</span>
          </button>
        ))}
      </div>
      <p className="muted">
        {withSpend.length > 0
          ? `Média dos meses com compra: ${formatBRL(avg)}. Toque numa barra para ver o mês.`
          : 'As barras aparecem conforme você registra compras.'}
      </p>
    </section>
  );
}

function SupplierTable({ purchases, month }) {
  const bySupplier = new Map();
  for (const p of purchases) {
    if (monthOf(p.date) !== month) continue;
    const name = p.supplierName ?? 'Sem fornecedor';
    bySupplier.set(name, (bySupplier.get(name) ?? 0) + p.total);
  }
  if (bySupplier.size === 0) return null;
  const rows = [...bySupplier].sort((a, b) => b[1] - a[1]);
  return (
    <table>
      <thead>
        <tr>
          <th>Fornecedor</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, total]) => (
          <tr key={name}>
            <td>{name}</td>
            <td>{formatBRL(total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Report({ purchases, products, usage, onError }) {
  const [month, setMonth] = useState(currentMonth());
  const report = monthlyReport(purchases, month);
  const prev = monthlyReport(purchases, previousMonth(month));
  const diff = report.total - prev.total;
  const comparison = brandComparison(purchases);
  const bySupplier = supplierPriceComparison(purchases);
  const notes = insights({ purchases, products, usage, month, todayIso: today() });

  async function exportSpreadsheet() {
    try {
      await exportCsv(purchasesCsv(purchases), `compras-estoque-${today()}.csv`);
    } catch {
      onError('Não foi possível gerar a planilha.');
    }
  }

  return (
    <>
      <section className="card">
        <h2>Relatório de gastos</h2>
        <label>
          Mês
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>

        <div className="summary">
          <div>
            <span className="muted">Total no mês</span>
            <strong className="big">{formatBRL(report.total)}</strong>
          </div>
          <div>
            <span className="muted">Mês anterior</span>
            <strong>{formatBRL(prev.total)}</strong>
            {prev.total > 0 && (
              <span className={diff > 0 ? 'up' : 'down'}>
                {diff > 0 ? '↑' : diff < 0 ? '↓' : '='} {formatBRL(Math.abs(diff))}
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Análises</h2>
        {notes.length === 0 ? (
          <p className="muted">
            Ainda não há nada que chame atenção. As análises aparecem conforme você registra compras e dá
            baixa no que usa (botão − na aba Estoque).
          </p>
        ) : (
          <ul className="insights">
            {notes.map((n) => (
              <li key={n.title} className={`insight ${n.tone}`}>
                <strong>{n.title}</strong>
                <span>{n.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MonthChart purchases={purchases} month={month} onPick={setMonth} />

      <section className="card">
        <h2>Onde foi o dinheiro em {monthLabel(month)}</h2>
        {report.products.length === 0 ? (
          <p className="empty">Nenhuma compra neste mês.</p>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Qtd</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {report.products.map((r) => (
                  <tr key={r.productName}>
                    <td>{r.productName}</td>
                    <td>{formatQty(r.qty)}</td>
                    <td>{formatBRL(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <SupplierTable purchases={purchases} month={month} />
          </>
        )}
      </section>

      {comparison.length > 0 && (
        <section className="card">
          <h2>Comparação de preço por marca</h2>
          <p className="muted">Preço médio por unidade, considerando todo o histórico.</p>
          {comparison.map((c) => (
            <div key={c.productName} className="compare-row">
              <strong>{c.productName}</strong>
              <ul className="compare-list">
                {c.rows.map((r) => (
                  <li key={r.brand}>{r.brand}: {formatBRL(r.avgUnit)} / un</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {bySupplier.length > 0 && (
        <section className="card">
          <h2>Comparação de preço por fornecedor</h2>
          <p className="muted">Mesma marca comprada de mais de um fornecedor.</p>
          {bySupplier.map((c) => (
            <div key={`${c.productName}|${c.brand}`} className="compare-row">
              <strong>{c.productName} · {c.brand}</strong>
              <ul className="compare-list">
                {c.rows.map((r) => (
                  <li key={r.supplierName}>{r.supplierName}: {formatBRL(r.avgUnit)} / un</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h2>Planilha</h2>
        <p className="muted">Todas as compras num arquivo que abre no Excel ou no Google Planilhas.</p>
        <button onClick={exportSpreadsheet} disabled={purchases.length === 0}>Exportar planilha</button>
      </section>
    </>
  );
}
