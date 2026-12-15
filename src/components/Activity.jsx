import { useMemo, useState } from 'react';
import { activityByDay } from '../utils/activity.js';
import { formatQty } from '../utils/numbers.js';
import { formatBRL } from '../utils/stock.js';

const PAGE = 60;

const timeOf = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function dayTitle(date, today) {
  const [y, m, d] = date.split('-');
  return date === today ? 'Hoje' : `${d}/${m}/${y}`;
}

// Tudo o que entrou e saiu, para o dono desfazer o que foi registrado errado.
export default function Activity({ usage, purchases, members, today, onUndoUsage, onUndoPurchase }) {
  const [limit, setLimit] = useState(PAGE);
  const days = useMemo(() => activityByDay(usage, purchases), [usage, purchases]);
  const names = useMemo(() => new Map(members.map((m) => [m.userId, m.name])), [members]);
  const total = usage.length + purchases.length;

  if (total === 0) return <p className="empty">Nada no histórico ainda.</p>;

  let left = limit;
  return (
    <>
      <p className="muted activity-help">
        Registrou algo errado? Toque em <strong>Desfazer</strong>: o registro sai do histórico e o estoque é acertado.
      </p>
      {days.map(({ date, entries }) => {
        const shown = entries.slice(0, Math.max(0, left));
        left -= shown.length;
        if (shown.length === 0) return null;
        return (
          <section key={date} className="card activity">
            <h2>{dayTitle(date, today)}</h2>
            <ul>
              {shown.map(({ kind, key, item }) => (
                <li key={key}>
                  <div>
                    <strong>
                      {kind === 'usage' && item.qty > 0 ? '−' : '+'}
                      {formatQty(Math.abs(item.qty))} {item.productName}
                    </strong>
                    <span className="muted">
                      {(kind === 'usage'
                        ? [item.qty < 0 ? 'Devolução' : 'Retirada', item.createdAt && timeOf(item.createdAt), names.get(item.createdBy)]
                        : ['Compra', item.supplierName, formatBRL(item.total)]
                      )
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="danger"
                    aria-label={`Desfazer ${kind === 'purchase' ? 'compra' : item.qty < 0 ? 'devolução' : 'retirada'} de ${item.productName}`}
                    onClick={() => (kind === 'usage' ? onUndoUsage(item) : onUndoPurchase(item))}
                  >
                    Desfazer
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {total > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)}>Ver mais antigos</button>
      )}
    </>
  );
}
