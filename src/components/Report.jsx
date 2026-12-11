import { useState } from 'react';
import { currentMonth, formatBRL, monthlyReport, previousMonth } from '../utils/stock.js';

export default function Report({ purchases }) {
  const [month, setMonth] = useState(currentMonth());
  const report = monthlyReport(purchases, month);
  const prev = monthlyReport(purchases, previousMonth(month));
  const diff = report.total - prev.total;

  return (
    <section className="card">
      <h2>Relatório de gastos</h2>
      <label>
        Mês
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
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

      {report.products.length === 0 ? (
        <p className="empty">Nenhuma compra neste mês.</p>
      ) : (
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
                <td>{r.qty}</td>
                <td>{formatBRL(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
