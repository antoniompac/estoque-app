import { formatBRL } from '../utils/stock.js';

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export default function History({ purchases }) {
  if (purchases.length === 0) {
    return <p className="empty">Nenhuma compra registrada.</p>;
  }

  const sorted = [...purchases].sort((a, b) => (b.date.localeCompare(a.date)) || b.id - a.id);

  return (
    <section>
      <h2>Histórico</h2>
      <ul className="list">
        {sorted.map((p) => (
          <li key={p.id} className="item">
            <div className="item-head">
              <strong>{p.productName}</strong>
              <span className="muted">{formatDate(p.date)}</span>
            </div>
            <p className="muted">
              {p.qty} × {formatBRL(p.unitCost)} = <strong>{formatBRL(p.total)}</strong>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
