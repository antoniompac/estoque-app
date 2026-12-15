import QtyInput from './QtyInput.jsx';
import { formatQty } from '../utils/numbers.js';
import { gritLabel, groupSandpapers } from '../utils/sandpaper.js';
import { usageLine } from '../utils/usageLine.js';

export default function SandpaperList({ products, rates, onSet, onAdjust, onEdit }) {
  const groups = groupSandpapers(products);
  if (groups.length === 0) return <p className="empty">Nenhuma lixa cadastrada ainda.</p>;

  return groups.map((group) => {
    const low = group.items.filter(({ product: p }) => p.currentQty < p.minQty).length;
    return (
      <section key={group.id} className="card sand-card">
        <div className="item-head">
          <h2>{group.label}</h2>
          {low > 0 && <span className="badge">{low} abaixo do mínimo</span>}
        </div>
        <ul className="sand-list">
          {group.items.map(({ product: p, grit, showBrand }) => (
            <li key={p.id} className={p.currentQty < p.minQty ? 'sand-row low' : 'sand-row'}>
              <div className="sand-name">
                {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
                <strong>{grit === null ? p.name : gritLabel(grit)}</strong>
                <span className="muted">
                  {showBrand && p.preferredBrand ? `${p.preferredBrand} · ` : ''}mín. {formatQty(p.minQty)}
                </span>
              </div>
              <div className="stepper">
                <button type="button" aria-label={`Dar baixa de 1 em ${p.name}`} onClick={() => onAdjust(p.id, -1)}>
                  −
                </button>
                <QtyInput value={p.currentQty} onCommit={(n) => onSet(p.id, n)} aria-label={`Estoque de ${p.name}`} />
                <button type="button" aria-label={`Somar 1 em ${p.name}`} onClick={() => onAdjust(p.id, 1)}>
                  +
                </button>
              </div>
              <button type="button" aria-label={`Editar ${p.name}`} onClick={() => onEdit(p)}>Editar</button>
              {usageLine(p, rates) && <p className="muted sand-usage">{usageLine(p, rates)}</p>}
            </li>
          ))}
        </ul>
      </section>
    );
  });
}
