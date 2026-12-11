import { useState } from 'react';
import { formatBRL, today } from '../utils/stock.js';

export default function PurchaseForm({ products, prefill, onSave }) {
  const [productId, setProductId] = useState(prefill?.productId ?? products[0]?.id ?? '');
  const [qty, setQty] = useState(prefill?.qty ?? '');
  const [unitCost, setUnitCost] = useState('');
  const [date, setDate] = useState(today());
  const [problem, setProblem] = useState('');

  if (products.length === 0) {
    return <p className="empty">Cadastre um produto na aba Estoque primeiro.</p>;
  }

  const total = Number(qty || 0) * Number(unitCost || 0);

  function submit(e) {
    e.preventDefault();
    if (!productId) return setProblem('Escolha um produto.');
    if (!(Number(qty) > 0)) return setProblem('A quantidade precisa ser maior que zero.');
    if (unitCost === '' || Number(unitCost) < 0) return setProblem('Informe o preço unitário.');
    if (!date) return setProblem('Informe a data.');
    setProblem('');
    onSave({
      productId: Number(productId),
      qty: Number(qty),
      unitCost: Number(unitCost),
      date,
    });
    setQty('');
    setUnitCost('');
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        Produto
        <select value={productId} onChange={(e) => setProductId(e.target.value)}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          Quantidade
          <input type="number" min="0" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label>
          Preço unitário (R$)
          <input type="number" min="0" step="0.01" inputMode="decimal" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
        </label>
      </div>
      <label>
        Data
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <p className="total">Total: {formatBRL(total)}</p>
      {problem && <p className="alert">{problem}</p>}
      <button type="submit" className="primary">Registrar compra</button>
    </form>
  );
}
