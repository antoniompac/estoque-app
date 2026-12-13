import { useState } from 'react';

const PURCHASE_TYPE_LABEL = { maquina: 'Feita na máquina', pronta: 'Pronta' };

export default function PaintList({ products, onStock, onEdit, onDelete }) {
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
    (a, b) => a.color.localeCompare(b.color, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'),
  );

  return (
    <>
      <label>
        Buscar por cor, nome ou marca
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ex: prata, Riviera, PPG" />
      </label>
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
                  {hasStock ? `sobra: ${p.currentQty}` : 'sem sobra'}
                </span>
              </div>
              {p.purchaseType && <p className="muted">{PURCHASE_TYPE_LABEL[p.purchaseType]}</p>}
              <div className="row stock-row">
                <label>
                  Em estoque
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={p.currentQty}
                    onChange={(e) => onStock(p.id, e.target.value === '' ? 0 : Number(e.target.value))}
                  />
                </label>
                <button onClick={() => onEdit(p)}>Editar</button>
                <button className="danger" onClick={() => onDelete(p)}>Apagar</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
