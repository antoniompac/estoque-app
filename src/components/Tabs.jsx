const TABS = [
  ['estoque', 'Estoque'],
  ['comprar', 'Comprar'],
  ['compras', 'Compras'],
  ['relatorio', 'Relatório'],
  ['mais', 'Mais'],
];

export default function Tabs({ current, onChange, badges = {} }) {
  return (
    <nav className="tabs">
      {TABS.map(([id, label]) => (
        <button
          key={id}
          className={id === current ? 'tab active' : 'tab'}
          onClick={() => onChange(id)}
        >
          {label}
          {badges[id] > 0 && <span className="tab-badge">{badges[id]}</span>}
        </button>
      ))}
    </nav>
  );
}
