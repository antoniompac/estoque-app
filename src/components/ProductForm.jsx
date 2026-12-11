import { useState } from 'react';

export default function ProductForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [minQty, setMinQty] = useState(initial?.minQty ?? '');
  const [currentQty, setCurrentQty] = useState(initial?.currentQty ?? 0);
  const [problem, setProblem] = useState('');

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setProblem('Informe o nome do produto.');
    if (minQty === '' || Number(minQty) < 0) return setProblem('Informe a quantidade mínima.');
    if (Number(currentQty) < 0) return setProblem('O estoque não pode ser negativo.');
    setProblem('');
    onSave({
      name: name.trim(),
      minQty: Number(minQty),
      currentQty: Number(currentQty),
    });
    if (!initial) {
      setName('');
      setMinQty('');
      setCurrentQty(0);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        Nome
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Tinta preta" />
      </label>
      <div className="row">
        <label>
          Mínimo
          <input type="number" min="0" inputMode="decimal" value={minQty} onChange={(e) => setMinQty(e.target.value)} />
        </label>
        <label>
          Em estoque
          <input type="number" min="0" inputMode="decimal" value={currentQty} onChange={(e) => setCurrentQty(e.target.value)} />
        </label>
      </div>
      {problem && <p className="alert">{problem}</p>}
      <div className="row">
        <button type="submit" className="primary">{initial ? 'Salvar' : 'Adicionar'}</button>
        {initial && (
          <button type="button" onClick={onCancel}>Cancelar</button>
        )}
      </div>
    </form>
  );
}
