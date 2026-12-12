import { formatBRL } from '../utils/stock.js';

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export default function History({ purchases, onEdit, onDelete }) {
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
              <strong>{p.productName}{p.brand ? ` · ${p.brand}` : ''}</strong>
              <span className="muted">{formatDate(p.date)}</span>
            </div>
            <p className="muted">
              {p.qty} × {formatBRL(p.unitCost)} = <strong>{formatBRL(p.total)}</strong>
              {p.supplierName ? ` · ${p.supplierName}` : ''}
            </p>
            {p.photo && <img src={p.photo} alt="Foto da nota" className="receipt-thumb" />}
            <div className="row">
              <button onClick={() => onEdit(p)}>Editar</button>
              <button className="danger" onClick={() => onDelete(p)}>Apagar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
