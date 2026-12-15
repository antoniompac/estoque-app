import { useState } from 'react';
import { formatQty } from '../utils/numbers.js';

const timeOf = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

// Tudo o que saiu do estoque hoje, com a hora e quem tirou. Sem nenhuma retirada, não ocupa a tela.
export default function TodayTakes({ usage, members, date, onUndo }) {
  const [open, setOpen] = useState(false);
  const takes = usage.filter((u) => u.date === date).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  if (takes.length === 0) return null;
  const names = new Map(members.map((m) => [m.userId, m.name]));

  return (
    <section className="takes">
      <button type="button" className="takes-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Retiradas de hoje</span>
        <span className="badge ok">{takes.length}</span>
      </button>
      {open && (
        <ul>
          {takes.map((t) => (
            <li key={t.id}>
              <span className="muted">{timeOf(t.createdAt)}</span>
              <strong>
                {formatQty(t.qty)} {t.productName}
              </strong>
              <span className="muted">{names.get(t.createdBy) ?? ''}</span>
              {onUndo && (
                <button type="button" className="danger" aria-label={`Desfazer retirada de ${t.productName}`} onClick={() => onUndo(t)}>
                  Desfazer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
