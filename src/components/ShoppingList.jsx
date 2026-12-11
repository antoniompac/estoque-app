import { itemsToBuy } from '../utils/stock.js';

export default function ShoppingList({ products, onBuy }) {
  const items = itemsToBuy(products);

  if (items.length === 0) {
    return <p className="empty">Estoque em dia. Nada para comprar.</p>;
  }

  return (
    <>
      <p className="muted">{items.length} item(ns) abaixo do mínimo</p>
      <ul className="list">
        {items.map((p) => (
          <li key={p.id} className="item low">
            <div className="item-head">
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
