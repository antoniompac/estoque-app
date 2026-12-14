import { useState } from 'react';
import { isBrandExcluded, itemsToBuy, purchaseOrderText } from '../utils/stock.js';
import { runningOut } from '../utils/analysis.js';
import { formatQty } from '../utils/numbers.js';

export default function ShoppingList({ products, suppliers, rates, onBuy }) {
  const items = itemsToBuy(products);
  const soon = runningOut(products, rates);
  const [supplierId, setSupplierId] = useState('');
  const [orderText, setOrderText] = useState('');
  const [skipped, setSkipped] = useState([]);

  const soonList = soon.length > 0 && (
    <section>
      <h2>Vão acabar em breve</h2>
      <p className="muted">Ainda estão no mínimo, mas pelo seu uso acabam nos próximos 15 dias.</p>
      <ul className="list">
        {soon.map((p) => (
          <li key={p.id} className="item soon">
            <div className="item-head">
              <strong>
                {p.name}
                {p.preferredBrand ? ` · ${p.preferredBrand}` : ''}
              </strong>
              <span className="badge soon">{p.daysLeft === 0 ? 'acabando' : `~${p.daysLeft} dias`}</span>
            </div>
            <p className="muted">tem {formatQty(p.currentQty)} · mínimo {formatQty(p.minQty)}</p>
            <button onClick={() => onBuy(p)}>Registrar compra</button>
          </li>
        ))}
      </ul>
    </section>
  );

  if (items.length === 0) {
    return (
      <>
        <p className="empty">Nada abaixo do mínimo.</p>
        {soonList}
      </>
    );
  }

  async function generateOrder() {
    const supplier = suppliers.find((s) => s.id === Number(supplierId));
    const available = supplier
      ? items.filter((p) => !isBrandExcluded(p.preferredBrand, supplier.excludedBrands))
      : items;
    const excluded = supplier ? items.filter((p) => !available.includes(p)) : [];
    setSkipped(excluded);
    const text = purchaseOrderText(available, supplier?.name);
    setOrderText(text);
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // usuário cancelou o compartilhamento; o texto já fica visível pra copiar
      }
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // sem permissão de clipboard; o texto já fica visível pra copiar à mão
      }
    }
  }

  return (
    <>
      <p className="muted">{items.length} item(ns) abaixo do mínimo</p>

      <section className="card">
        <h2>Gerar pedido</h2>
        <label>
          Fornecedor (opcional, filtra marcas que ele não vende)
          <select
            value={supplierId}
            onChange={(e) => {
              setSupplierId(e.target.value);
              setOrderText('');
              setSkipped([]);
            }}
          >
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={generateOrder}>Gerar e compartilhar</button>
        {skipped.length > 0 && (
          <p className="alert">
            Fora do pedido (fornecedor não trabalha com a marca): {skipped.map((p) => `${p.name} (${p.preferredBrand})`).join(', ')}
          </p>
        )}
        {orderText && <textarea className="order-text" readOnly value={orderText} />}
      </section>

      <ul className="list">
        {items.map((p) => (
          <li key={p.id} className="item low">
            <div className="item-head">
              {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
              <strong>
                {p.name}
                {p.preferredBrand ? ` · ${p.preferredBrand}` : ''}
                {p.packageSize ? ` · ${p.packageSize}` : ''}
              </strong>
              <span className="badge">falta {formatQty(p.missing)}</span>
            </div>
            <p className="muted">tem {formatQty(p.currentQty)} · mínimo {formatQty(p.minQty)}</p>
            <button className="primary" onClick={() => onBuy(p)}>Registrar compra</button>
          </li>
        ))}
      </ul>
      {soonList}
    </>
  );
}
