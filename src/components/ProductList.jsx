export default function ProductList({ products, onStock, onEdit, onDelete }) {
  if (products.length === 0) {
    return <p className="empty">Nenhum produto cadastrado ainda.</p>;
  }

  const sorted = [...products].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <ul className="list">
      {sorted.map((p) => {
        const low = p.currentQty < p.minQty;
        return (
          <li key={p.id} className={low ? 'item low' : 'item'}>
            <div className="item-head">
              {p.photo && <img src={p.photo} alt={p.name} className="product-thumb" />}
              <strong>
                {p.name}
                {p.preferredBrand ? ` · ${p.preferredBrand}` : ''}
                {p.packageSize ? ` · ${p.packageSize}` : ''}
              </strong>
              <span className="muted">mín. {p.minQty}</span>
            </div>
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
  );
}
