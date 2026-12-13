const TABS = [
  ['estoque', 'Estoque'],
  ['tintas', 'Tintas'],
  ['comprar', 'Comprar'],
  ['compras', 'Compras'],
  ['fornecedores', 'Fornecedores'],
  ['relatorio', 'Relatório'],
  ['backup', 'Backup'],
];

export default function Tabs({ current, onChange }) {
  return (
    <nav className="tabs">
      {TABS.map(([id, label]) => (
        <button
          key={id}
          className={id === current ? 'tab active' : 'tab'}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
