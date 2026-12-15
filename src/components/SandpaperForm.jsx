import { useState } from 'react';
import { parseQty } from '../utils/numbers.js';
import { findSandpaper, gritLabel, parseGrit, SANDPAPER_TYPES, sandpaperName, usualBrand } from '../utils/sandpaper.js';

// Lixa nova: a pessoa escolhe tipo e gramatura, e o app monta o nome no mesmo padrão das outras.
export default function SandpaperForm({ products, onSave }) {
  const [typeId, setTypeId] = useState(SANDPAPER_TYPES[0].id);
  const [grit, setGrit] = useState('');
  const [minQty, setMinQty] = useState('');
  const [currentQty, setCurrentQty] = useState('0');
  const [brand, setBrand] = useState(() => usualBrand(products));
  const [problem, setProblem] = useState('');
  const type = SANDPAPER_TYPES.find((t) => t.id === typeId);

  async function submit(e) {
    e.preventDefault();
    const gritNumber = parseGrit(grit);
    const min = parseQty(minQty);
    const stock = currentQty === '' ? 0 : parseQty(currentQty);
    if (Number.isNaN(gritNumber)) return setProblem('Informe a gramatura, ex: 080, 320 ou 1200.');
    if (Number.isNaN(min)) return setProblem('Informe a quantidade mínima, ex: 20.');
    if (Number.isNaN(stock)) return setProblem('Estoque inválido. Use números, ex: 20.');
    const name = sandpaperName(typeId, gritNumber);
    if (findSandpaper(products, typeId, gritNumber, brand)) {
      return setProblem(`"${name}"${brand.trim() ? ` da ${brand.trim()}` : ''} já está cadastrada. Mude a quantidade na lista abaixo.`);
    }
    setProblem('');
    const ok = await onSave({
      name,
      minQty: min,
      currentQty: stock,
      photo: null,
      preferredBrand: brand.trim(),
      packageSize: '',
      kind: 'insumo',
      color: '',
      code: '',
      purchaseType: '',
    });
    if (ok) {
      setGrit('');
      setCurrentQty('0');
    }
  }

  return (
    <form className="form" onSubmit={submit} onChange={() => setProblem('')}>
      <div className="row">
        <label>
          Tipo
          <select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            {SANDPAPER_TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label>
          Gramatura
          <input
            inputMode="numeric"
            autoComplete="off"
            value={grit}
            onChange={(e) => setGrit(e.target.value)}
            placeholder={`Ex: ${gritLabel(type.grits[0])}`}
            list="grit-options"
          />
          <datalist id="grit-options">
            {type.grits.map((g) => (
              <option key={g} value={gritLabel(g)} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="row">
        <label>
          Mínimo
          <input type="text" inputMode="decimal" autoComplete="off" value={minQty} onChange={(e) => setMinQty(e.target.value)} />
        </label>
        <label>
          Em estoque
          <input type="text" inputMode="decimal" autoComplete="off" value={currentQty} onChange={(e) => setCurrentQty(e.target.value)} />
        </label>
      </div>
      <label>
        Marca (opcional)
        <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Ex: Norton" />
      </label>
      {problem && <p className="alert">{problem}</p>}
      <button type="submit" className="primary">Adicionar</button>
    </form>
  );
}
