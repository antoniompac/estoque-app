import { useState } from 'react';
import { compressImage } from '../utils/image.js';

const PAINT_BRANDS = ['Brazilian', 'Maza', 'Sherwin Williams', 'PPG', 'Wanda', 'BT', 'Sky'];

export default function ProductForm({ kind, initial, onSave, onCancel }) {
  const isPaint = kind === 'tinta';
  const [name, setName] = useState(initial?.name ?? '');
  const [minQty, setMinQty] = useState(initial?.minQty ?? '');
  const [currentQty, setCurrentQty] = useState(initial?.currentQty ?? 0);
  const [photo, setPhoto] = useState(initial?.photo ?? null);
  const [preferredBrand, setPreferredBrand] = useState(initial?.preferredBrand ?? '');
  const [packageSize, setPackageSize] = useState(initial?.packageSize ?? '');
  const [color, setColor] = useState(initial?.color ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [purchaseType, setPurchaseType] = useState(initial?.purchaseType ?? '');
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
    if (!name.trim()) return setProblem(isPaint ? 'Informe o nome da tinta.' : 'Informe o nome do produto.');
    if (isPaint && !preferredBrand.trim()) return setProblem('Informe a marca.');
    if (isPaint && !color.trim()) return setProblem('Informe a cor.');
    if (!isPaint && (minQty === '' || Number(minQty) < 0)) return setProblem('Informe a quantidade mínima.');
    if (Number(currentQty) < 0) return setProblem('O estoque não pode ser negativo.');
    setProblem('');
    onSave({
      name: name.trim(),
      minQty: isPaint ? 0 : Number(minQty),
      currentQty: Number(currentQty),
      photo,
      preferredBrand: preferredBrand.trim(),
      packageSize: packageSize.trim(),
      kind,
      color: color.trim(),
      code: code.trim(),
      purchaseType,
    });
    if (!initial) {
      setName('');
      setMinQty('');
      setCurrentQty(0);
      setPhoto(null);
      setPreferredBrand('');
      setPackageSize('');
      setColor('');
      setCode('');
      setPurchaseType('');
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        {isPaint ? 'Nome da tinta' : 'Nome'}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isPaint ? 'Ex: Riviera, Eclipse' : 'Ex: Tinta preta'}
        />
      </label>
      {isPaint ? (
        <>
          <div className="row">
            <label>
              Marca
              <input
                value={preferredBrand}
                onChange={(e) => setPreferredBrand(e.target.value)}
                placeholder="Ex: Sherwin Williams"
                list="paint-brand-options"
              />
              <datalist id="paint-brand-options">
                {PAINT_BRANDS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </label>
            <label>
              Cor
              <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Ex: Prata, Azul" />
            </label>
          </div>
          <div className="row">
            <label>
              Código (opcional)
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex: 040" />
            </label>
            <label>
              Feita na máquina ou pronta (opcional)
              <select value={purchaseType} onChange={(e) => setPurchaseType(e.target.value)}>
                <option value="">—</option>
                <option value="maquina">Feita na máquina</option>
                <option value="pronta">Pronta</option>
              </select>
            </label>
          </div>
          <label>
            Em estoque (sobra)
            <input type="number" min="0" inputMode="decimal" value={currentQty} onChange={(e) => setCurrentQty(e.target.value)} />
          </label>
        </>
      ) : (
        <>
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
        </>
      )}
      <label>
        Foto {isPaint ? 'da tinta' : 'do produto'} (opcional, ajuda na conferência do estoque)
        <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
      </label>
      {photo && <img src={photo} alt={name || 'Foto'} className="receipt-preview" />}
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
