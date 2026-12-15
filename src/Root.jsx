import { useCallback, useEffect, useState } from 'react';
import App from './App.jsx';
import Cabinet from './cabinet/Cabinet.jsx';
import Login from './components/Login.jsx';
import { cachedMembership, getMode, hasChosenMode, isNetworkError, loadMembership, setMode, storedUserId, supabase } from './cloud/client.js';
import { createRemoteStore } from './db/remote.js';
import { createStore, openDB } from './db/database.js';

// Decide de onde vêm os dados: só deste celular (local) ou da nuvem (com login).
export default function Root() {
  const [state, setState] = useState({ phase: 'loading' });

  const openLocal = useCallback(async ({ welcome = false } = {}) => {
    const store = createStore(await openDB());
    const [products, purchases] = await Promise.all([store.listProducts(), store.listPurchases()]);
    const hasData = products.length > 0 || purchases.length > 0;
    if (welcome && !hasData && !hasChosenMode()) {
      setState({ phase: 'welcome', localStore: store });
    } else {
      setState({ phase: 'local', store });
    }
  }, []);

  const showCloud = useCallback((info, extra = {}) => {
    const cacheName = info.role === 'cabinet' ? 'cabinet' : 'shop';
    setState({ phase: 'cloud', store: createRemoteStore(supabase(), info.shopId, cacheName), cloud: info, ...extra });
  }, []);

  const enterCloud = useCallback(async (session, notice = '') => {
    let info;
    try {
      info = await loadMembership(session.user.id);
    } catch (error) {
      if (!isNetworkError(error)) throw error;
      info = cachedMembership(session.user.id);
      if (!info) {
        setState({ phase: 'login', notice: 'Sem internet. Conecte para entrar pela primeira vez.' });
        return;
      }
    }
    if (!info) {
      await supabase().auth.signOut();
      setState({ phase: 'login', notice: 'Esta conta não faz parte de nenhuma oficina. Fale com o dono.' });
      return;
    }
    setMode('cloud');
    showCloud(info, { notice });
  }, [showCloud]);

  const start = useCallback(async () => {
    try {
      if (getMode() === 'cloud') {
        // Já entrou antes neste aparelho: abre na hora e confere a conta depois, com ou sem internet.
        const known = cachedMembership(storedUserId());
        if (known) {
          showCloud(known, { unchecked: true });
          return;
        }
        const { data } = await supabase().auth.getSession();
        if (!data.session) {
          setState({ phase: 'login' });
          return;
        }
        await enterCloud(data.session);
        return;
      }
      await openLocal({ welcome: true });
    } catch (e) {
      setState({ phase: 'error', message: e.message });
    }
  }, [enterCloud, openLocal, showCloud]);

  useEffect(() => {
    start();
  }, [start]);

  // Se a conta for apagada ou a sessão acabar no servidor, volta para a tela de entrar.
  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && getMode() === 'cloud') setState({ phase: 'login' });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Ao voltar para o app, confere se a pessoa ainda faz parte da oficina (o dono pode ter removido).
  const cloudUserId = state.phase === 'cloud' ? state.cloud.userId : null;
  const unchecked = Boolean(state.unchecked);
  const isCabinet = state.phase === 'cloud' && state.cloud.role === 'cabinet';
  useEffect(() => {
    if (!cloudUserId) return undefined;
    const recheck = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        if ((await loadMembership(cloudUserId)) === null) {
          await supabase().auth.signOut().catch(() => {});
          setState({ phase: 'login', notice: 'Sua conta foi removida da oficina. Fale com o dono.' });
        }
      } catch {
        // sem internet: confere da próxima vez
      }
    };
    if (unchecked) recheck();
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    // O tablet do armário fica sempre aberto e nunca "volta" para o app: confere de tempos em tempos.
    const timer = isCabinet ? setInterval(recheck, 10 * 60000) : null;
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [cloudUserId, isCabinet, unchecked]);

  async function signOut() {
    try {
      await supabase().auth.signOut();
    } catch {
      // sem internet: a sessão local é apagada mesmo assim
    }
    setState({ phase: 'login' });
  }

  function chooseLocal() {
    setMode('local');
    openLocal();
  }

  const { phase } = state;

  if (phase === 'loading') return <div className="page"><p className="empty">Abrindo...</p></div>;

  if (phase === 'error') {
    return (
      <div className="page">
        <main>
          <p className="alert">{state.message || 'Não foi possível abrir o app.'}</p>
          <button onClick={start}>Tentar de novo</button>
        </main>
      </div>
    );
  }

  if (phase === 'login' || phase === 'welcome') {
    return (
      <div className="page">
        <header className="header">
          <h1>Controle de Estoque</h1>
        </header>
        <main>
          <section className="card">
            <h2>Entrar</h2>
            {phase === 'welcome' && (
              <p className="muted">Se a sua oficina já usa o app em vários celulares, entre com a sua conta.</p>
            )}
            <Login notice={state.notice} onLoggedIn={(session) => enterCloud(session)} />
          </section>
          <button type="button" className="link" onClick={chooseLocal}>
            {phase === 'welcome' ? 'Usar só neste celular, sem conta' : 'Voltar a usar só neste celular'}
          </button>
        </main>
      </div>
    );
  }

  if (isCabinet) {
    return (
      <Cabinet
        key={state.cloud.userId}
        store={state.store}
        shopId={state.cloud.shopId}
        onOwnerLogin={(session) => enterCloud(session)}
      />
    );
  }

  return (
    <App
      key={phase === 'cloud' ? `cloud-${state.cloud.shopId}-${state.cloud.userId}` : 'local'}
      store={state.store}
      cloud={phase === 'cloud' ? state.cloud : null}
      notice={state.notice}
      onCloudReady={(session) => enterCloud(session, 'Pronto! Agora a oficina está na nuvem.')}
      onSwitchAccount={(session) => enterCloud(session)}
      onSignOut={signOut}
    />
  );
}
