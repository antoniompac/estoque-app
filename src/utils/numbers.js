// Lê um número digitado no celular: aceita "1,5" e "1.5"; com vírgula, ponto é milhar ("1.250,50").
// Devolve NaN se não for um número válido e não negativo.
export function parseQty(text) {
  let t = String(text ?? '').replace(/\s/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}

export function roundQty(n) {
  return Math.round(n * 1000) / 1000;
}

// Mostra uma quantidade para editar: vírgula decimal, sem separador de milhar.
export function formatQty(n) {
  return roundQty(Number(n) || 0).toLocaleString('pt-BR', {
    maximumFractionDigits: 3,
    useGrouping: false,
  });
}

// Texto de um campo de quantidade ou preço: aceita número vindo do banco ou texto digitado.
export function toInputText(value) {
  if (value === '' || value === null || value === undefined) return '';
  return typeof value === 'number' ? formatQty(value) : String(value);
}
