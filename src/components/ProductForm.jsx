import { useState } from 'react';
import { compressImage } from '../utils/image.js';

export default function ProductForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [minQty, setMinQty] = useState(initial?.minQty ?? '');
  const [currentQty, setCurrentQty] = useState(initial?.currentQty ?? 0);
  const [photo, setPhoto] = useState(initial?.photo ?? null);
  const [preferredBrand, setPreferredBrand] = useState(initial?.preferredBrand ?? '');
  const [packageSize, setPackageSize] = useState(initial?.packageSize ?? '');
  const [problem, setProblem] = useState('');

  async function handlePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPhoto(await compressImage(file));
    } catch {
      setProblem('Não consegui processar essa foto.');
    }
  }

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
      photo,
      preferredBrand: preferredBrand.trim(),
      packageSize: packageSize.trim(),
    });
    if (!initial) {
      setName('');
      setMinQty('');
      setCurrentQty(0);
      setPhoto(null);
      setPreferredBrand('');
      setPackageSize('');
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
      <label>
        Marca/código preferido (opcional)
        <input
          value={preferredBrand}
          onChange={(e) => setPreferredBrand(e.target.value)}
          placeholder="Ex: Itaqua IT37"
        />
      </label>
      <label>
        Tamanho/medida padrão (opcional)
        <input
          value={packageSize}
          onChange={(e) => setPackageSize(e.target.value)}
          placeholder="Ex: 5 litros, 900 ml, 2 kg, 18x40"
        />
      </label>
      <label>
        Foto do produto (opcional, ajuda na conferência do estoque)
        <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
      </label>
      {photo && <img src={photo} alt={name || 'Foto do produto'} className="receipt-preview" />}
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
