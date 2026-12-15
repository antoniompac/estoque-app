import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './cabinet.css';
import BigButton, { markScreenChange } from './BigButton.jsx';
import Login from '../components/Login.jsx';
import { today } from '../utils/stock.js';
import { goFullscreen, keepAwake, leaveFullscreen, speak } from './device.js';
import { createTakeQueue } from './queue.js';
import { LEVELS, createRecentTakes, openedPart, usesLevel } from './returns.js';
import { homeTiles, paintColor, productTitle, recentTiles, spoken } from './tiles.js';

const DONE_MS = 8000;
const UNDONE_MS = 3500;
const IDLE_MS = 60000;
const HOLD_MS = 3000;
const RETRY_MS = 20000;
const REFRESH_MS = 10 * 60000;
const RELOAD_MS = 6 * 3600000;
const FEW = [1, 2, 3, 4, 5];
const MANY = Array.from({ length: 15 }, (_, i) => i + 6);
const SEND = { take: 'cabinetTake', return: 'cabinetReturn' };

const sizeOf = (text) => (text.length > 16 ? 'long' : text.length > 10 ? 'medium' : '');

function Picture({ photo, title, swatch }) {
  if (photo) return <img src={photo} alt="" draggable={false} />;
  if (swatch) return <span className="cab-letter cab-swatch" style={{ background: swatch }} aria-hidden="true" />;
  return <span className="cab-letter" aria-hidden="true">{title.slice(0, 1)}</span>;
}

const swatchOf = (p) => (p.kind === 'tinta' && !p.photo ? paintColor(p.color) ?? paintColor(p.name) : null);

// Desenho de uma lata com o tanto que tem dentro.
function Can({ level }) {
  const height = 62 * level;
  return (
    <svg viewBox="0 0 80 100" className="cab-can" aria-hidden="true">
      <path d="M12 22C12 4 68 4 68 22" fill="none" stroke="#64748b" strokeWidth="4" />
      <rect x="10" y="22" width="60" height="70" rx="6" fill="#fff" stroke="#334155" strokeWidth="5" />
      <rect x="14" y={88 - height} width="52" height={height} fill="#15803d" />
    </svg>
  );
}

// Grade de botões grandes. Se não couber tudo, um botão "Ver mais" rola a lista.
function TileGrid({ tiles, onOpen, few = false }) {
  const scroller = useRef(null);
  const [hasMore, setHasMore] = useState(false);
  const check = useCallback(() => {
    const el = scroller.current;
    setHasMore(Boolean(el) && el.scrollHeight - el.scrollTop - el.clientHeight > 24);
  }, []);
  useEffect(() => {
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [check, tiles]);

  return (
    <>
      <div className={few ? 'cab-grid few' : 'cab-grid'} ref={scroller} onScroll={check}>
        {tiles.map((tile) => (
          <BigButton
            key={tile.key}
            className={tile.photo || tile.swatch || tile.rainbow ? 'cab-tile' : 'cab-tile no-photo'}
            onPress={() => onOpen(tile)}
          >
            {tile.photo && <img src={tile.photo} alt="" draggable={false} />}
            {tile.swatch && <span className="cab-paint" style={{ background: tile.swatch }} />}
            {tile.rainbow && <span className="cab-paint cab-rainbow" />}
            <span className={`cab-name ${sizeOf(tile.title)}`}>
              {tile.title}
              {tile.detail && <small>{tile.detail}</small>}
            </span>
          </BigButton>
        ))}
      </div>
      {hasMore && (
        <BigButton
          className="cab-more"
          onPress={() => scroller.current.scrollBy({ top: scroller.current.clientHeight * 0.8, behavior: 'smooth' })}
        >
          ↓ Ver mais
        </BigButton>
      )}
    </>
  );
}

// Cadeado: só abre segurando 3 segundos, para ninguém sair da tela sem querer.
function Lock({ onOpen }) {
  const timer = useRef(null);
  const [holding, setHolding] = useState(false);
  const stop = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={holding ? 'cab-lock holding' : 'cab-lock'}
      aria-label="Área do dono: segure por 3 segundos"
      onPointerDown={() => {
        setHolding(true);
        timer.current = setTimeout(onOpen, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <path
          fill="currentColor"
          d="M17 9V7A5 5 0 0 0 7 7v2H6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1h-1ZM9 7a3 3 0 0 1 6 0v2H9V7Z"
        />
      </svg>
    </button>
  );
}

// Tela do tablet preso no armário: toca no que pegou, toca na quantidade, pronto.
export default function Cabinet({ store, shopId, onOwnerLogin }) {
  const [products, setProducts] = useState(null);
  const [problem, setProblem] = useState('');
  const [screen, setScreen] = useState({ name: 'home' });
  const [pending, setPending] = useState(0);
  const openedAt = useRef(Date.now());

  const go = useCallback((next) => {
    markScreenChange();
    setScreen(next);
  }, []);
  const goHome = useCallback(() => go({ name: 'home' }), [go]);

  const refresh = useCallback(async () => {
    try {
      const data = await store.loadAll();
      setProducts(data.products);
      setProblem('');
    } catch (e) {
      setProblem(e.message);
    }
  }, [store]);

  const [queue] = useState(() =>
    createTakeQueue({
      storage: window.localStorage,
      key: `estoque.cabinet.${shopId}`,
      send: (op) => (op.op === 'undo' ? store.cabinetUndo(op.id) : store[SEND[op.op]](op)),
      isPermanent: (e) => e.code === 'P0001',
      onChange: setPending,
    }),
  );

  const [recent] = useState(() =>
    createRecentTakes({ storage: window.localStorage, key: `estoque.cabinet.${shopId}.recent` }),
  );

  useEffect(() => keepAwake(), []);

  useEffect(() => {
    setPending(queue.size());
    // Abre na hora com a última cópia; a nuvem atualiza por cima quando responder.
    store.loadCached().then((data) => data && setProducts((now) => now ?? data.products));
    refresh();
    queue.flush();
    let soon = null;
    const unsubscribe = store.subscribe(() => {
      clearTimeout(soon);
      soon = setTimeout(refresh, 800);
    });
    const onOnline = () => {
      queue.flush();
      refresh();
    };
    window.addEventListener('online', onOnline);
    const retry = setInterval(() => queue.size() > 0 && queue.flush(), RETRY_MS);
    const reload = setInterval(refresh, REFRESH_MS);
    return () => {
      clearTimeout(soon);
      clearInterval(retry);
      clearInterval(reload);
      unsubscribe();
      window.removeEventListener('online', onOnline);
    };
  }, [queue, refresh, store]);

  // Botão "voltar" do Android: volta para o começo em vez de fechar o app.
  useEffect(() => {
    window.history.pushState({ cabinet: true }, '');
    const onBack = () => {
      window.history.pushState({ cabinet: true }, '');
      goHome();
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [goHome]);

  // Cada tela volta sozinha para o começo. No começo, de tempos em tempos, busca a versão nova do app.
  useEffect(() => {
    if (screen.name === 'home') {
      const timer = setInterval(() => {
        if (Date.now() - openedAt.current > RELOAD_MS && navigator.onLine && queue.size() === 0) window.location.reload();
      }, REFRESH_MS);
      return () => clearInterval(timer);
    }
    const ms = { done: DONE_MS, undone: UNDONE_MS }[screen.name] ?? (screen.name === 'owner' ? IDLE_MS * 3 : IDLE_MS);
    const timer = setTimeout(goHome, ms);
    return () => clearTimeout(timer);
  }, [screen, goHome, queue]);

  const tiles = useMemo(() => homeTiles(products ?? []), [products]);

  // back: está devolvendo, não pegando.
  function choose(product, back) {
    const title = productTitle(product);
    if (back && usesLevel(product)) {
      speak(`${spoken(title)}. Quanto sobrou?`);
      return go({ name: 'level', product, title, back });
    }
    speak(`${spoken(title)}. Quantos?`);
    go({ name: 'qty', product, title, back });
  }

  function startReturn() {
    goFullscreen();
    speak('O que você devolveu?');
    const list = recentTiles(products ?? [], recent.productIds());
    go(list.length > 0 ? { name: 'recent', tiles: list, back: true } : { name: 'all', back: true });
  }

  function openTile(tile) {
    goFullscreen();
    const { back } = screen;
    if (tile.product) return choose(tile.product, back);
    if (tile.paints) {
      speak('Qual tinta?');
      return go({ name: 'paints', back });
    }
    speak(`${tile.title}. Qual número?`);
    go({ name: 'grit', tile, back });
  }

  // amount: como mostrar a quantidade quando não é um número inteiro ("Metade", "Lata aberta").
  function finish(qty, amount = String(qty)) {
    const id = crypto.randomUUID();
    const { product, title, back } = screen;
    const item = { id, productId: product.id, qty, date: today(), at: new Date().toISOString() };
    let used = null;
    if (back) {
      queue.giveBack(item);
      used = recent.useUp(product.id);
    } else {
      queue.take(item);
      recent.add({ id, productId: product.id });
    }
    const what = amount === String(qty) ? `${qty} ${title}` : `${amount} · ${title}`;
    speak(`${back ? 'Pronto! Devolveu' : 'Pronto!'} ${spoken(what).replace(' · ', ', ')}.`);
    go({ name: 'done', id, what, back, used, photo: product.photo, swatch: swatchOf(product) });
  }

  function undo() {
    queue.undo(screen.id);
    if (screen.used) recent.add(screen.used);
    else recent.remove(screen.id);
    speak('Tudo bem. Não contei.');
    go({ name: 'undone' });
  }

  function openOwner() {
    leaveFullscreen();
    go({ name: 'owner' });
  }

  if (screen.name === 'owner') {
    return (
      <div className="page">
        <header className="header">
          <h1>Área do dono</h1>
        </header>
        <main>
          <section className="card">
            <h2>Sair da tela do armário</h2>
            <p className="muted">Entre com a sua conta para usar este aparelho com o app normal.</p>
            {pending > 0 && (
              <p className="alert">
                {pending} {pending === 1 ? 'registro ainda não foi enviado' : 'registros ainda não foram enviados'}. Espere a
                internet voltar antes de sair; se sair agora, só serão enviados quando esta tela abrir de novo.
              </p>
            )}
            <Login onLoggedIn={onOwnerLogin} />
          </section>
          <button type="button" onClick={goHome}>Voltar para o armário</button>
        </main>
      </div>
    );
  }

  if (screen.name === 'done') {
    return (
      <div className="cab cab-done" role="status">
        <p className="cab-ok">{screen.back ? '✓ Devolvido!' : '✓ Pronto!'}</p>
        {screen.photo && <img src={screen.photo} alt="" className="cab-photo" draggable={false} />}
        {screen.swatch && <span className="cab-photo cab-swatch" style={{ background: screen.swatch }} />}
        <p className="cab-what">{screen.what}</p>
        <div className="cab-actions">
          <BigButton className="cab-undo" onPress={undo}>Errei</BigButton>
          <BigButton className="cab-next" onPress={goHome}>Certo</BigButton>
        </div>
      </div>
    );
  }

  if (screen.name === 'undone') {
    return (
      <div className="cab cab-undone" role="status">
        <p className="cab-ok">Tudo bem!</p>
        <p className="cab-what">Não contei nada.</p>
      </div>
    );
  }

  const cab = screen.back ? 'cab cab-return' : 'cab';

  if (screen.name === 'recent' || screen.name === 'all') {
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>O que você devolveu?</h1>
        </header>
        <TileGrid key={screen.name} tiles={screen.tiles ?? tiles} onOpen={openTile} few={Boolean(screen.tiles)} />
        <div className="cab-foot">
          <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
          {screen.name === 'recent' && (
            <BigButton className="cab-back" onPress={() => go({ name: 'all', back: true })}>Não está aqui</BigButton>
          )}
        </div>
      </div>
    );
  }

  if (screen.name === 'level') {
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>Quanto sobrou?</h1>
        </header>
        <div className="cab-split">
          <div className="cab-chosen">
            <Picture photo={screen.product.photo} title={screen.title} swatch={swatchOf(screen.product)} />
            <strong>{screen.title}</strong>
          </div>
          <div className="cab-numbers cab-levels">
            {LEVELS.map(({ qty, label }) => (
              <BigButton key={qty} className="cab-number" onPress={() => finish(qty, label)}>
                <Can level={qty} />
                {label}
              </BigButton>
            ))}
          </div>
        </div>
        <div className="cab-foot">
          <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
          <BigButton className="cab-back" onPress={() => go({ ...screen, name: 'qty' })}>Mais de 1</BigButton>
        </div>
      </div>
    );
  }

  if (screen.name === 'paints') {
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>Qual tinta?</h1>
        </header>
        <TileGrid key="paints" tiles={tiles.find((t) => t.paints)?.paints ?? []} onOpen={openTile} />
        <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
      </div>
    );
  }

  if (screen.name === 'grit') {
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>Qual número?</h1>
        </header>
        <div className="cab-split">
          <div className="cab-chosen">
            <Picture photo={screen.tile.photo} title={screen.tile.title} />
            <strong>{screen.tile.title}</strong>
            <span>O número está atrás da lixa</span>
          </div>
          <div className="cab-numbers">
            {screen.tile.grits.map((g) => (
              <BigButton key={g.product.id} className="cab-number" onPress={() => choose(g.product, screen.back)}>
                {g.label}
                {g.detail && <small>{g.detail}</small>}
              </BigButton>
            ))}
          </div>
        </div>
        <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
      </div>
    );
  }

  if (screen.name === 'qty') {
    // Tem uma lata aberta no armário: ela vira um botão, no lugar do 5 (que vai para o "Mais").
    const opened = screen.back ? 0 : openedPart(screen.product);
    const few = opened ? FEW.slice(0, -1) : FEW;
    const many = opened ? [FEW.at(-1), ...MANY.slice(0, -1)] : MANY;
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>{screen.back ? 'Quantos você devolveu?' : 'Quantos você pegou?'}</h1>
        </header>
        <div className="cab-split">
          <div className="cab-chosen">
            <Picture photo={screen.product.photo} title={screen.title} swatch={swatchOf(screen.product)} />
            <strong>{screen.title}</strong>
          </div>
          <div className={screen.more ? 'cab-numbers many' : 'cab-numbers'}>
            {opened > 0 && !screen.more && (
              <BigButton className="cab-number cab-opened" onPress={() => finish(opened, 'Lata aberta')}>
                <Can level={opened} />
                Lata aberta
              </BigButton>
            )}
            {(screen.more ? many : few).map((n) => (
              <BigButton key={n} className="cab-number" onPress={() => finish(n)}>{n}</BigButton>
            ))}
            {!screen.more && (
              <BigButton className="cab-number cab-plus" onPress={() => go({ ...screen, more: true })}>Mais</BigButton>
            )}
          </div>
        </div>
        <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
      </div>
    );
  }

  return (
    <div className="cab">
      <header className="cab-head">
        <h1>O que você pegou?</h1>
        {tiles.length > 0 && <BigButton className="cab-give" onPress={startReturn}>↩ Devolver</BigButton>}
        <Lock onOpen={openOwner} />
      </header>
      {products === null && <p className="cab-empty">{problem || 'Abrindo...'}</p>}
      {products !== null && tiles.length === 0 && <p className="cab-empty">Nenhum produto cadastrado ainda.</p>}
      <TileGrid key="home" tiles={tiles} onOpen={openTile} />
      {pending > 0 && <p className="cab-pending">Sem internet · {pending} para enviar</p>}
    </div>
  );
}
