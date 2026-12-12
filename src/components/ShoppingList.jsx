import { useState } from 'react';
import { itemsToBuy, purchaseOrderText } from '../utils/stock.js';

export default function ShoppingList({ products, suppliers, onBuy }) {
  const items = itemsToBuy(products);
  const [supplierId, setSupplierId] = useState('');
  const [orderText, setOrderText] = useState('');

  if (items.length === 0) {
    return <p className="empty">Estoque em dia. Nada para comprar.</p>;
  }

  async function generateOrder() {
    const supplier = suppliers.find((s) => s.id === Number(supplierId));
    const text = purchaseOrderText(items, supplier?.name);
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
          Fornecedor (opcional, só pro cabeçalho do pedido)
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={generateOrder}>Gerar e compartilhar</button>
        {orderText && <textarea className="order-text" readOnly value={orderText} />}
      </section>

      <ul className="list">
        {items.map((p) => (
          <li key={p.id} className="item low">
            <div className="item-head">
              {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
              <strong>{p.name}</strong>
              <span className="badge">falta {p.missing}</span>
            </div>
            <p className="muted">tem {p.currentQty} · mínimo {p.minQty}</p>
            <button className="primary" onClick={() => onBuy(p)}>Registrar compra</button>
          </li>
        ))}
      </ul>
    </>
  );
}
