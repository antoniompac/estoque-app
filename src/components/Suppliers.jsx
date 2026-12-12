import { useState } from 'react';
import { supportedBrands } from '../utils/stock.js';

function parseBrands(text) {
  return [...new Set(text.split(',').map((b) => b.trim()).filter(Boolean))];
}

export default function Suppliers({ suppliers, purchases, onSave, onDelete }) {
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [excluded, setExcluded] = useState('');
  const [problem, setProblem] = useState('');

  function startEdit(supplier) {
    setEditing(supplier);
    setName(supplier.name);
    setExcluded(supplier.excludedBrands.join(', '));
  }

  function cancel() {
    setEditing(null);
    setName('');
    setExcluded('');
  }

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setProblem('Informe o nome do fornecedor.');
    setProblem('');
    onSave(editing?.id ?? null, { name: name.trim(), excludedBrands: parseBrands(excluded) });
    cancel();
  }

  const sorted = [...suppliers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <>
      <section className="card">
        <h2>{editing ? 'Editar fornecedor' : 'Novo fornecedor'}</h2>
        <form className="form" onSubmit={submit}>
          <label>
            Nome
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Tintas São Paulo" />
          </label>
          <label>
            Marcas que ele NÃO vende (separadas por vírgula)
            <input
              value={excluded}
              onChange={(e) => setExcluded(e.target.value)}
              placeholder="Ex: Lazzuril, Coral"
            />
          </label>
          {problem && <p className="alert">{problem}</p>}
          <div className="row">
            <button type="submit" className="primary">{editing ? 'Salvar' : 'Adicionar'}</button>
            {editing && <button type="button" onClick={cancel}>Cancelar</button>}
          </div>
        </form>
      </section>

      {sorted.length === 0 ? (
        <p className="empty">Nenhum fornecedor cadastrado.</p>
      ) : (
        <ul className="list">
          {sorted.map((s) => {
            const carries = supportedBrands(purchases, s.id);
            return (
              <li key={s.id} className="item">
                <div className="item-head">
                  <strong>{s.name}</strong>
                </div>
                {carries.length > 0 && (
                  <p className="muted">
                    Já comprou:{' '}
                    {carries.map((b) => (
                      <span key={b} className="chip">{b}</span>
                    ))}
                  </p>
                )}
                {s.excludedBrands.length > 0 && (
                  <p className="muted">
                    Não vende:{' '}
                    {s.excludedBrands.map((b) => (
                      <span key={b} className="chip chip-off">{b}</span>
                    ))}
                  </p>
                )}
                <div className="row">
                  <button onClick={() => startEdit(s)}>Editar</button>
                  <button className="danger" onClick={() => onDelete(s)}>Apagar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
