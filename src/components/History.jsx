import { formatBRL } from '../utils/stock.js';
import { formatQty } from '../utils/numbers.js';

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function groupByReceipt(purchases) {
  const groups = new Map();
  for (const p of purchases) {
    const key = p.receiptId ?? `single-${p.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return [...groups.values()].sort((a, b) => {
    const [first] = a;
    const [second] = b;
    return second.date.localeCompare(first.date) || second.id - first.id;
  });
}

export default function History({ purchases, photos, onEdit, onDelete }) {
  if (purchases.length === 0) {
    return <p className="empty">Nenhuma compra registrada.</p>;
  }

  const groups = groupByReceipt(purchases);

  return (
    <section>
      <h2>Histórico</h2>
      <ul className="list">
        {groups.map((items) => {
          const [first] = items;
          const groupTotal = items.reduce((sum, p) => sum + p.total, 0);
          const photo = first.receiptId ? photos.get(first.receiptId) : null;
          return (
            <li key={first.receiptId ?? first.id} className="item">
              <div className="item-head">
                <strong>
                  {first.supplierName ?? 'Compra'}
                  {first.noteNumber ? ` · Nota ${first.noteNumber}` : ''}
                </strong>
                <span className="muted">{formatDate(first.date)}</span>
              </div>
              {photo && <img src={photo} alt="Foto da nota" className="receipt-thumb" />}
              <ul className="list">
                {items.map((p) => (
                  <li key={p.id} className="item">
                    <div className="item-head">
                      <strong>
                        {p.productName}
                        {p.brand ? ` · ${p.brand}` : ''}
                        {p.packageSize ? ` · ${p.packageSize}` : ''}
                      </strong>
                    </div>
                    <p className="muted">
                      {formatQty(p.qty)} × {formatBRL(p.unitCost)} = <strong>{formatBRL(p.total)}</strong>
                    </p>
                    <div className="row">
                      <button onClick={() => onEdit(p)}>Editar</button>
                      <button className="danger" onClick={() => onDelete(p)}>Apagar</button>
                    </div>
                  </li>
                ))}
              </ul>
              {items.length > 1 && <p className="total">Total da nota: {formatBRL(groupTotal)}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
