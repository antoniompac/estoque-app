import { useState } from 'react';
import QtyInput from './QtyInput.jsx';
import { daysLeft } from '../utils/analysis.js';
import { formatQty } from '../utils/numbers.js';

function usageLine(product, rates) {
  const rate = rates.get(product.id);
  if (!rate) return null;
  const perMonth = formatQty(Math.round(rate * 30 * 10) / 10);
  const left = daysLeft(product, rates);
  return `Usa ~${perMonth}/mês · ${left === 0 ? 'acabou' : `dura ~${left} dias`}`;
}

export default function ProductList({ products, rates, onSet, onAdjust, onEdit }) {
  const [search, setSearch] = useState('');

  if (products.length === 0) {
    return <p className="empty">Nenhum produto cadastrado ainda.</p>;
  }

  const term = search.trim().toLowerCase();
  const filtered = products.filter(
    (p) => !term || [p.name, p.preferredBrand, p.packageSize].some((v) => v?.toLowerCase().includes(term)),
  );
  const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <>
      {products.length > 5 && (
        <input
          className="search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Buscar entre ${products.length} produtos`}
          aria-label="Buscar produto"
        />
      )}
      {sorted.length === 0 && <p className="empty">Nenhum produto encontrado.</p>}
      <ul className="list">
        {sorted.map((p) => {
          const low = p.currentQty < p.minQty;
          const usage = usageLine(p, rates);
          return (
            <li key={p.id} className={low ? 'item low' : 'item'}>
              <div className="item-head">
                {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
                <strong>
                  {p.name}
                  {p.preferredBrand ? ` · ${p.preferredBrand}` : ''}
                  {p.packageSize ? ` · ${p.packageSize}` : ''}
                </strong>
                <span className="muted nowrap">mín. {formatQty(p.minQty)}</span>
              </div>
              {usage && <p className="muted usage">{usage}</p>}
              <div className="stock-row">
                <div className="stepper">
                  <button type="button" aria-label={`Dar baixa de 1 em ${p.name}`} onClick={() => onAdjust(p.id, -1)}>
                    −
                  </button>
                  <QtyInput value={p.currentQty} onCommit={(n) => onSet(p.id, n)} aria-label={`Estoque de ${p.name}`} />
                  <button type="button" aria-label={`Somar 1 em ${p.name}`} onClick={() => onAdjust(p.id, 1)}>
                    +
                  </button>
                </div>
                <button type="button" onClick={() => onEdit(p)}>Editar</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
