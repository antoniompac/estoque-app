import { useEffect, useState } from 'react';
import BigButton from './BigButton.jsx';
import { splitTaken, takenTitle } from './taken.js';

const FRESH_MS = 1500;

const roomFor = (width) => (width < 500 ? 2 : width < 1100 ? 3 : 4);

function useRoom() {
  const [room, setRoom] = useState(() => roomFor(window.innerWidth));
  useEffect(() => {
    const update = () => setRoom(roomFor(window.innerWidth));
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return room;
}

// Faixa no pé da tela inicial com o que a pessoa já marcou. Cada item já está gravado: "Terminei" só limpa
// a faixa para o próximo. O lugar dela fica guardado mesmo vazia, para os botões nunca mudarem de posição.
export default function TakenBar({ items, onFix, onFinish }) {
  const room = useRoom();
  const [open, setOpen] = useState(false);

  if (items.length === 0) {
    return (
      <div className="cab-taken-slot">
        <p className="cab-taken-hint">O que você pegar aparece aqui</p>
      </div>
    );
  }

  const { shown, hidden } = open ? { shown: items, hidden: 0 } : splitTaken(items, room);
  return (
    <div className="cab-taken-slot">
      <section className={open ? 'cab-taken open' : 'cab-taken'} role="status">
        <strong className="cab-taken-title">✓ {takenTitle(items)}</strong>
        <div className="cab-chips">
          {hidden > 0 && (
            <BigButton className="cab-chip rest" onPress={() => setOpen(true)} aria-label={`Ver mais ${hidden}`}>
              +{hidden}
            </BigButton>
          )}
          {shown.map((item) => (
            <BigButton
              key={item.id}
              className={['cab-chip', item.back && 'back', Date.now() - item.at < FRESH_MS && 'fresh'].filter(Boolean).join(' ')}
              onPress={() => onFix(item)}
            >
              <span className="cab-chip-name">
                {item.back && '↩ '}
                {item.what}
              </span>
              <span className="cab-x" aria-label="Tirar da lista">✕</span>
            </BigButton>
          ))}
          {open && <BigButton className="cab-chip rest" onPress={() => setOpen(false)}>Fechar</BigButton>}
        </div>
        <BigButton className="cab-finish" onPress={onFinish}>Terminei</BigButton>
      </section>
    </div>
  );
}
