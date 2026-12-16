import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './cabinet.css';
import BigButton, { markScreenChange } from './BigButton.jsx';
import TakenBar from './TakenBar.jsx';
import Login from '../components/Login.jsx';
import { today } from '../utils/stock.js';
import { goFullscreen, keepAwake, leaveFullscreen, speak } from './device.js';
import { createTakeQueue, withPending } from './queue.js';
import { LEVELS, createRecentTakes, openedPart, usesLevel } from './returns.js';
import { cans, homeTiles, paintColor, paintRows, productTitle, recentTiles, spoken } from './tiles.js';

const IDLE_MS = 60000;
// Quem esqueceu o "Terminei": depois disso a faixa se limpa para o próximo.
const TAKEN_MS = 2 * 60000;
// Um envio normal leva menos que isso; só depois avisa que está sem internet.
const STUCK_MS = 3000;
const HOLD_MS = 3000;
const RETRY_MS = 20000;
const REFRESH_SOON_MS = 800;
const REFRESH_MS = 10 * 60000;
const RELOAD_MS = 6 * 3600000;
const FEW = [1, 2, 3, 4, 5];
const MANY = Array.from({ length: 15 }, (_, i) => i + 6);
const SEND = { take: 'cabinetTake', return: 'cabinetReturn' };

// wide: tem uma palavra comprida, que não dá para quebrar em duas linhas.
const sizeOf = (text) =>
  [text.length > 16 ? 'long' : text.length > 10 ? 'medium' : '', text.split(/\s+/).some((w) => w.length > 10) ? 'wide' : ''].join(' ');

function Picture({ photo, title, swatch }) {
  if (photo) return <img src={photo} alt="" draggable={false} />;
  if (swatch) return <span className="cab-letter cab-swatch" style={{ background: swatch }} aria-hidden="true" />;
  return <span className="cab-letter" aria-hidden="true">{title.slice(0, 1)}</span>;
}

const isPaint = (p) => p.kind === 'tinta';
const swatchOf = (p) => (isPaint(p) && !p.photo ? paintColor(p.color) ?? paintColor(p.name) : null);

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

// Lista que, se não couber toda, ganha um botão "Ver mais" para rolar. No fim ele vira "Voltar ao começo",
// sem sumir: se sumisse, a lista andaria debaixo do dedo.
function Scroller({ className, items, children }) {
  const scroller = useRef(null);
  const button = useRef(null);
  const [more, setMore] = useState(null);
  const check = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    // A altura da lista sem o botão, para ele não aparecer só por causa dele mesmo.
    const room = button.current ? button.current.getBoundingClientRect().bottom - el.getBoundingClientRect().top : el.clientHeight;
    if (el.scrollHeight - room <= 24) setMore(null);
    else setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 24 ? 'down' : 'top');
  }, []);
  useEffect(() => {
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [check, items]);

  return (
    <>
      <div className={className} ref={scroller} onScroll={check}>
        {children}
      </div>
      {more && (
        <div className="cab-more-box" ref={button}>
          <BigButton
            className={more === 'down' ? 'cab-more' : 'cab-more top'}
            onPress={() => {
              const el = scroller.current;
              el.scrollTo({ top: more === 'down' ? el.scrollTop + el.clientHeight * 0.8 : 0, behavior: 'smooth' });
            }}
          >
            {more === 'down' ? '↓ Ver mais' : '↑ Voltar ao começo'}
          </BigButton>
        </div>
      )}
    </>
  );
}

// Grade de botões grandes.
function TileGrid({ tiles, onOpen, few = false }) {
  return (
    <Scroller className={few ? 'cab-grid few' : 'cab-grid'} items={tiles}>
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
    </Scroller>
  );
}

// Tintas sempre à vista na tela inicial, com quantas latas há de cada uma.
function PaintList({ rows, onOpen }) {
  return (
    <section className="cab-paints">
      <h2>Tintas</h2>
      <Scroller className="cab-rows" items={rows}>
        {rows.map((row) => (
          <BigButton key={row.key} className={row.gone ? 'cab-row gone' : 'cab-row'} onPress={() => onOpen(row)}>
            <Picture photo={row.photo} title={row.title} swatch={row.swatch} />
            <span className="cab-row-name">
              {row.title}
              {row.detail && <small>{row.detail}</small>}
            </span>
            <span className="cab-row-stock">
              {row.stock}
              {row.opened && <small>{row.opened}</small>}
            </span>
          </BigButton>
        ))}
      </Scroller>
    </section>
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

// Tela do tablet preso no armário: toca no que pegou, toca na quantidade, e já pode tocar no próximo.
// Cada item é gravado na hora; a faixa de baixo mostra o que já foi e deixa corrigir.
export default function Cabinet({ store, shopId, onOwnerLogin }) {
  const [products, setProducts] = useState(null);
  const [problem, setProblem] = useState('');
  const [screen, setScreen] = useState({ name: 'home' });
  // O que foi registrado aqui e ainda não chegou na nuvem.
  const [waiting, setWaiting] = useState([]);
  const pending = waiting.length;
  const [stuck, setStuck] = useState(false);
  const [taken, setTaken] = useState([]);
  const soon = useRef(null);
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

  const refreshSoon = useCallback(() => {
    clearTimeout(soon.current);
    soon.current = setTimeout(refresh, REFRESH_SOON_MS);
  }, [refresh]);

  const [queue] = useState(() =>
    createTakeQueue({
      storage: window.localStorage,
      key: `estoque.cabinet.${shopId}`,
      send: (op) => (op.op === 'undo' ? store.cabinetUndo(op.id) : store[SEND[op.op]](op)),
      isPermanent: (e) => e.code === 'P0001',
      onChange: setWaiting,
      // Já desconta na cópia daqui, para o número não voltar atrás enquanto a nuvem não responde.
      onSent: (op) => {
        setProducts((now) => now && withPending(now, [op]));
        refreshSoon();
      },
    }),
  );

  const [recent] = useState(() =>
    createRecentTakes({ storage: window.localStorage, key: `estoque.cabinet.${shopId}.recent` }),
  );

  useEffect(() => keepAwake(), []);

  useEffect(() => {
    setWaiting(queue.list());
    // Abre na hora com a última cópia; a nuvem atualiza por cima quando responder.
    store.loadCached().then((data) => data && setProducts((now) => now ?? data.products));
    refresh();
    queue.flush();
    const unsubscribe = store.subscribe(refreshSoon);
    const onOnline = () => {
      queue.flush();
      refresh();
    };
    window.addEventListener('online', onOnline);
    const retry = setInterval(() => queue.size() > 0 && queue.flush(), RETRY_MS);
    const reload = setInterval(refresh, REFRESH_MS);
    return () => {
      clearTimeout(soon.current);
      clearInterval(retry);
      clearInterval(reload);
      unsubscribe();
      window.removeEventListener('online', onOnline);
    };
  }, [queue, refresh, refreshSoon, store]);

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

  useEffect(() => {
    if (pending === 0) return setStuck(false);
    const timer = setTimeout(() => setStuck(true), STUCK_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (screen.name !== 'home' || taken.length === 0) return undefined;
    const timer = setTimeout(() => setTaken([]), TAKEN_MS);
    return () => clearTimeout(timer);
  }, [screen, taken]);

  // Cada tela volta sozinha para o começo. No começo, de tempos em tempos, busca a versão nova do app.
  useEffect(() => {
    if (screen.name === 'home') {
      if (taken.length > 0) return undefined;
      const timer = setInterval(() => {
        if (Date.now() - openedAt.current > RELOAD_MS && navigator.onLine && queue.size() === 0) window.location.reload();
      }, REFRESH_MS);
      return () => clearInterval(timer);
    }
    const timer = setTimeout(goHome, screen.name === 'owner' ? IDLE_MS * 3 : IDLE_MS);
    return () => clearTimeout(timer);
  }, [screen, taken, goHome, queue]);

  const stocked = useMemo(() => withPending(products ?? [], waiting), [products, waiting]);
  const tiles = useMemo(() => homeTiles(stocked), [stocked]);
  // Na tela inicial as tintas têm a lista delas; o botão "Tintas" só serve na devolução.
  const supplies = useMemo(() => tiles.filter((t) => !t.paints), [tiles]);
  const paints = useMemo(() => paintRows(stocked), [stocked]);

  // back: está devolvendo, não pegando.
  function choose(product, back) {
    const title = productTitle(product);
    if (back && usesLevel(product)) {
      speak(`${spoken(title)}. Quanto sobrou?`);
      return go({ name: 'level', product, title, back });
    }
    speak(`${spoken(title)}. ${isPaint(product) ? 'Quantas latas' : 'Quantos'}?`);
    go({ name: 'qty', product, title, back });
  }

  function startReturn() {
    goFullscreen();
    speak('O que você devolveu?');
    const list = recentTiles(stocked, recent.productIds());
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

  // label: como mostrar a quantidade quando não é um número inteiro ("Metade", "Lata aberta").
  function finish(qty, label) {
    const id = crypto.randomUUID();
    const { product, title, back } = screen;
    const amount = label ?? (isPaint(product) ? cans(qty) : null);
    const item = { id, productId: product.id, qty, date: today(), at: new Date().toISOString() };
    let used = null;
    if (back) {
      queue.giveBack(item);
      used = recent.useUp(product.id);
    } else {
      queue.take(item);
      recent.add({ id, productId: product.id });
    }
    const what = amount ? `${amount} · ${title}` : `${qty} ${title}`;
    speak(`${back ? 'Anotado! Devolveu' : 'Anotado!'} ${spoken(what).replace(' · ', ', ')}.`);
    const restore = { productId: product.id, change: back ? -qty : qty };
    setTaken((list) => [...list, { id, at: Date.now(), product, what, back: Boolean(back), used, restore }]);
    goHome();
  }

  function undo(item) {
    queue.undo(item.id, item.restore);
    if (item.used) recent.add(item.used);
    else recent.remove(item.id);
    setTaken((list) => list.filter((x) => x.id !== item.id));
    speak('Tudo bem. Não contei.');
    goHome();
  }

  function askUndo(item) {
    speak('Tirar da lista?');
    go({ name: 'fix', item });
  }

  function finishAll() {
    speak('Tudo anotado.');
    setTaken([]);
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

  if (screen.name === 'fix') {
    const { item } = screen;
    const swatch = swatchOf(item.product);
    return (
      <div className="cab cab-fix">
        <h1>Tirar da lista?</h1>
        {item.product.photo && <img src={item.product.photo} alt="" className="cab-photo" draggable={false} />}
        {swatch && <span className="cab-photo cab-swatch" style={{ background: swatch }} />}
        <p className="cab-what">{item.back ? `Devolveu ${item.what}` : item.what}</p>
        <div className="cab-actions">
          <BigButton className="cab-undo" onPress={() => undo(item)}>Errei, tirar</BigButton>
          <BigButton className="cab-keep" onPress={goHome}>Está certo</BigButton>
        </div>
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
    const paint = isPaint(screen.product);
    return (
      <div className={cab}>
        <header className="cab-head">
          <h1>{`${paint ? 'Quantas latas' : 'Quantos'} você ${screen.back ? 'devolveu' : 'pegou'}?`}</h1>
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
        <div className="cab-foot">
          <BigButton className="cab-back" onPress={goHome}>← Voltar</BigButton>
          {paint && !screen.back && (
            <BigButton className="cab-back cab-give" onPress={() => choose(screen.product, true)}>↩ Devolver</BigButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="cab">
      <header className="cab-head">
        <h1>{taken.length > 0 ? 'Mais alguma coisa?' : 'O que você pegou?'}</h1>
        {tiles.length > 0 && <BigButton className="cab-give" onPress={startReturn}>↩ Devolver</BigButton>}
        <Lock onOpen={openOwner} />
      </header>
      {products === null && <p className="cab-empty">{problem || 'Abrindo...'}</p>}
      {products !== null && tiles.length === 0 && <p className="cab-empty">Nenhum produto cadastrado ainda.</p>}
      <div className="cab-home">
        <div className={paints.length > 0 ? 'cab-supplies tight' : 'cab-supplies'}>
          <TileGrid key="home" tiles={supplies} onOpen={openTile} />
        </div>
        {paints.length > 0 && <PaintList rows={paints} onOpen={openTile} />}
      </div>
      <TakenBar items={taken} onFix={askUndo} onFinish={finishAll} />
      {stuck && <p className="cab-pending">Sem internet · {pending} para enviar</p>}
    </div>
  );
}
