import { useState } from 'react';
import QtyInput from './QtyInput.jsx';
import { formatQty } from '../utils/numbers.js';

const PURCHASE_TYPE_LABEL = { maquina: 'Feita na máquina', pronta: 'Pronta' };

export default function PaintList({ products, onSet, onEdit }) {
  const [search, setSearch] = useState('');

  if (products.length === 0) {
    return <p className="empty">Nenhuma tinta cadastrada ainda.</p>;
  }

  const term = search.trim().toLowerCase();
  const filtered = products.filter((p) =>
    !term ||
    [p.name, p.color, p.preferredBrand, p.code].some((v) => v?.toLowerCase().includes(term)),
  );
  const sorted = [...filtered].sort(
    (a, b) => (a.color ?? '').localeCompare(b.color ?? '', 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'),
  );

  return (
    <>
      <input
        className="search"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por cor, nome ou marca"
        aria-label="Buscar tinta"
      />
      {sorted.length === 0 && <p className="empty">Nenhuma tinta encontrada.</p>}
      <ul className="list">
        {sorted.map((p) => {
          const hasStock = p.currentQty > 0;
          return (
            <li key={p.id} className={hasStock ? 'item' : 'item low'}>
              <div className="item-head">
                {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
                <strong>
                  {p.name} · {p.color}
                  {p.preferredBrand ? ` · ${p.preferredBrand}` : ''}
                  {p.code ? ` · ${p.code}` : ''}
                </strong>
                <span className={hasStock ? 'badge ok' : 'badge'}>
                  {hasStock ? `sobra: ${formatQty(p.currentQty)}` : 'sem sobra'}
                </span>
              </div>
              {p.purchaseType && <p className="muted">{PURCHASE_TYPE_LABEL[p.purchaseType]}</p>}
              <div className="stock-row">
                <label className="inline-label">
                  Sobra
                  <QtyInput value={p.currentQty} onCommit={(n) => onSet(p.id, n)} aria-label={`Sobra de ${p.name}`} />
                </label>
                <button type="button" onClick={() => onEdit(p)}>Editar</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
