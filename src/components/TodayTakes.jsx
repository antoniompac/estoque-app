import { useState } from 'react';
import { formatQty } from '../utils/numbers.js';

const timeOf = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

// Tudo o que saiu do estoque hoje (e o que voltou para o armário), com a hora e quem registrou. Sem nenhuma retirada, não ocupa a tela.
export default function TodayTakes({ usage, members, date, onUndo }) {
  const [open, setOpen] = useState(false);
  const takes = usage.filter((u) => u.date === date).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  if (takes.length === 0) return null;
  const names = new Map(members.map((m) => [m.userId, m.name]));

  return (
    <section className="takes">
      <button type="button" className="takes-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{takes.some((t) => t.qty < 0) ? 'Retiradas e devoluções de hoje' : 'Retiradas de hoje'}</span>
        <span className="badge ok">{takes.length}</span>
      </button>
      {open && (
        <ul>
          {takes.map((t) => (
            <li key={t.id}>
              <span className="muted">{timeOf(t.createdAt)}</span>
              <strong>
                {t.qty < 0 ? 'Devolveu ' : ''}
                {formatQty(Math.abs(t.qty))} {t.productName}
              </strong>
              <span className="muted">{names.get(t.createdBy) ?? ''}</span>
              {onUndo && (
                <button type="button" className="danger" aria-label={`Desfazer ${t.qty < 0 ? 'devolução' : 'retirada'} de ${t.productName}`} onClick={() => onUndo(t)}>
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
