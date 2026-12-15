import { useEffect, useState } from 'react';
import Login from './Login.jsx';
import { callTeam, friendlyError, loadMembership, setMode, supabase } from '../cloud/client.js';
import { createRemoteStore } from '../db/remote.js';

// Passa o app deste celular para a nuvem: na primeira vez cria a oficina e envia os dados daqui;
// se a oficina já existe, é só entrar com a conta criada pelo dono.
export default function CloudSetup({ localStore, hasLocalData, onReady }) {
  const [status, setStatus] = useState('checking');
  const [shopName, setShopName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [problem, setProblem] = useState('');
  const [needLogin, setNeedLogin] = useState(false);

  function check() {
    setStatus('checking');
    setProblem('');
    callTeam('status')
      .then((r) => setStatus(r.configured ? 'join' : 'setup'))
      .catch((e) => {
        setProblem(e.message);
        setStatus('error');
      });
  }

  useEffect(check, []);

  async function upload(session) {
    const info = await loadMembership(session.user.id);
    if (!info) throw new Error('Conta criada, mas a oficina não foi encontrada. Tente de novo.');
    const remote = createRemoteStore(supabase(), info.shopId);
    setProgress('Lendo os dados deste celular...');
    const data = await localStore.exportAll();
    await remote.importAll(data, setProgress);
    setMode('cloud');
    await onReady(session);
  }

  async function setup(e) {
    e.preventDefault();
    if (!shopName.trim() || !name.trim()) return setProblem('Informe o nome da oficina e o seu nome.');
    if (!email.trim()) return setProblem('Informe seu e-mail.');
    if (password.length < 6) return setProblem('A senha precisa ter pelo menos 6 caracteres.');
    if (password !== password2) return setProblem('As duas senhas estão diferentes.');
    setBusy(true);
    setProblem('');
    let accountCreated = false;
    try {
      setProgress('Criando a oficina e a sua conta...');
      await callTeam('setup', { shopName, name, email, password });
      accountCreated = true;
      setProgress('Entrando...');
      const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw new Error(friendlyError(error));
      setStatus('uploading');
      await upload(data.session);
    } catch (err) {
      setProblem(err.message);
      // A conta já existe: daqui em diante só falta enviar os dados.
      if (accountCreated) setStatus('retry');
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  async function retryUpload() {
    setBusy(true);
    setProblem('');
    try {
      const { data } = await supabase().auth.getSession();
      if (!data.session) {
        setNeedLogin(true);
        return;
      }
      await upload(data.session);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  async function joined(session) {
    setMode('cloud');
    await onReady(session);
  }

  return (
    <section className="card">
      <h2>Usar em vários celulares</h2>
      {status === 'checking' && <p className="muted">Verificando...</p>}

      {status === 'error' && (
        <>
          <p className="alert">{problem}</p>
          <button onClick={check}>Tentar de novo</button>
        </>
      )}

      {status === 'setup' && (
        <form className="form" onSubmit={setup}>
          <p className="muted">
            Os dados passam a ficar na internet, e cada pessoa da oficina entra com e-mail e senha.
            {hasLocalData ? ' Tudo o que está neste celular (produtos, compras, fotos) vai junto.' : ''} Você
            será o dono: é quem cria as contas da equipe.
          </p>
          <label>
            Nome da oficina
            <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Ex: Funilaria do Antônio" />
          </label>
          <label>
            Seu nome
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <label>
            Seu e-mail
            <input type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div className="row">
            <label>
              Senha (mín. 6)
              <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label>
              Repita a senha
              <input type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
            </label>
          </div>
          {problem && <p className="alert">{problem}</p>}
          {progress && <p className="muted">{progress}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Aguarde...' : 'Criar oficina e enviar os dados'}
          </button>
        </form>
      )}

      {(status === 'uploading' || status === 'retry') && (
        <>
          {progress && <p className="muted">{progress}</p>}
          {problem && <p className="alert">{problem}</p>}
          {status === 'retry' && !needLogin && (
            <button className="primary" onClick={retryUpload} disabled={busy}>
              {busy ? 'Enviando...' : 'Tentar enviar de novo'}
            </button>
          )}
          {status === 'retry' && needLogin && (
            <>
              <p className="muted">A oficina foi criada. Entre com o e-mail e a senha que você escolheu para enviar os dados.</p>
              <Login onLoggedIn={upload} />
            </>
          )}
        </>
      )}

      {status === 'join' && (
        <>
          <p className="muted">
            A oficina já está na nuvem. Entre com a conta que o dono criou para você.
            {hasLocalData ? ' Os dados que estão só neste celular não serão enviados; eles continuam guardados aqui.' : ''}
          </p>
          <Login onLoggedIn={joined} />
        </>
      )}
    </section>
  );
}
