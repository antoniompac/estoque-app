import { useEffect, useState } from 'react';
import { formatQty, parseQty } from '../utils/numbers.js';

// Campo de quantidade da lista: aceita vírgula e só grava quando a pessoa termina de digitar
// (sai do campo ou aperta OK no teclado), para "1,5" não virar "5" no meio do caminho.
export default function QtyInput({ value, onCommit, ...rest }) {
  const [draft, setDraft] = useState(formatQty(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(formatQty(value));
  }, [value, focused]);

  function commit() {
    const n = parseQty(draft);
    if (Number.isNaN(n)) {
      setDraft(formatQty(value));
      return;
    }
    if (n !== value) onCommit(n);
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      {...rest}
    />
  );
}
