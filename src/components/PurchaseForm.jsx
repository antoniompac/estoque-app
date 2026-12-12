import { useState } from 'react';
import { formatBRL, today } from '../utils/stock.js';
import { compressImage } from '../utils/image.js';
import { moneyCandidates, recognizeText } from '../utils/ocr.js';

export default function PurchaseForm({ products, suppliers, prefill, initial, onSave, onCancel }) {
  const [productId, setProductId] = useState(initial?.productId ?? prefill?.productId ?? products[0]?.id ?? '');
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [qty, setQty] = useState(initial?.qty ?? prefill?.qty ?? '');
  const [unitCost, setUnitCost] = useState(initial?.unitCost ?? '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [photo, setPhoto] = useState(initial?.photo ?? null);
  const [reading, setReading] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [problem, setProblem] = useState('');

  if (products.length === 0) {
    return <p className="empty">Cadastre um produto na aba Estoque primeiro.</p>;
  }

  const total = Number(qty || 0) * Number(unitCost || 0);

  async function handlePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    setCandidates([]);
    try {
      const dataUrl = await compressImage(file);
      setPhoto(dataUrl);
      setReading(true);
      const text = await recognizeText(dataUrl);
      setCandidates(moneyCandidates(text));
    } catch {
      setProblem('Não consegui ler a foto automaticamente. Pode digitar os valores direto.');
    } finally {
      setReading(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (!productId) return setProblem('Escolha um produto.');
    if (!(Number(qty) > 0)) return setProblem('A quantidade precisa ser maior que zero.');
    if (unitCost === '' || Number(unitCost) < 0) return setProblem('Informe o preço unitário.');
    if (!date) return setProblem('Informe a data.');
    setProblem('');
    const supplier = suppliers.find((s) => s.id === Number(supplierId));
    onSave({
      id: initial?.id,
      productId: Number(productId),
      qty: Number(qty),
      unitCost: Number(unitCost),
      date,
      brand: brand.trim(),
      supplierId: supplierId ? Number(supplierId) : null,
      supplierName: supplier?.name ?? null,
      photo,
    });
    if (!initial) {
      setQty('');
      setUnitCost('');
      setBrand('');
      setPhoto(null);
      setCandidates([]);
    }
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
          Marca
          <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Ex: Lazzuril" />
        </label>
        <label>
          Fornecedor
          <select value={supplierId ?? ''} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label>
          Quantidade
          <input type="number" min="0" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label>
          Preço unitário (R$)
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </label>
      </div>
      <label>
        Data
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      <label>
        Foto da nota (opcional)
        <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
      </label>
      {photo && <img src={photo} alt="Foto da nota" className="receipt-preview" />}
      {reading && <p className="muted">Lendo a foto...</p>}
      {candidates.length > 0 && (
        <div className="chips">
          <span className="muted">Valores encontrados, toque para usar como preço unitário:</span>
          {candidates.map((v) => (
            <button
              key={v}
              type="button"
              className="chip chip-button"
              onClick={() => setUnitCost(String(v))}
            >
              {formatBRL(v)}
            </button>
          ))}
        </div>
      )}

      <p className="total">Total: {formatBRL(total)}</p>
      {problem && <p className="alert">{problem}</p>}
      <div className="row">
        <button type="submit" className="primary">{initial ? 'Salvar' : 'Registrar compra'}</button>
        {initial && <button type="button" onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}
