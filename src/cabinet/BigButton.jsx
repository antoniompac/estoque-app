import { useRef } from 'react';
import { isEcho } from './taken.js';

// Botão para mãos sem prática: aceita toque demorado e dedo que escorrega um pouco (o clique comum do
// Android ignora os dois), e ignora o segundo toque de um toque duplo quando a tela acabou de trocar.
const SLIP = 30;
let screenChangedAt = 0;
let lastTap = null;

export function markScreenChange() {
  screenChangedAt = Date.now();
}

export default function BigButton({ onPress, className = '', children, ...rest }) {
  const start = useRef(null);
  return (
    <button
      type="button"
      className={className}
      onPointerDown={(e) => {
        const tap = { x: e.clientX, y: e.clientY, at: Date.now() };
        start.current = isEcho(lastTap, tap, screenChangedAt) ? null : tap;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLIP) return;
        lastTap = { ...s, at: Date.now() };
        onPress();
      }}
      onClick={(e) => {
        // Só teclado e leitor de tela chegam aqui sem toque (detail 0); o dedo já foi tratado acima.
        if (e.detail === 0) onPress();
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
