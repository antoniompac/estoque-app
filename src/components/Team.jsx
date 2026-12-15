import { useCallback, useEffect, useState } from 'react';
import { APP_URL, callTeam, friendlyError, supabase } from '../cloud/client.js';

function accessText(shopName, name, email, password) {
  return [
    `Estoque da oficina ${shopName}`,
    '',
    `Link: ${APP_URL}`,
    `E-mail: ${email}`,
    `Senha: ${password}`,
    '',
    `${name}, abra o link no Chrome, toque em ⋮ e depois em "Instalar app". Entre com esse e-mail e senha.`,
  ].join('\n');
}

function AccessCard({ text, onClose }) {
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch {
      // fechou o menu; o texto continua na tela para copiar
    }
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // sem permissão: dá para copiar à mão
    }
  }
  return (
    <div className="notice">
      <strong>Mande estes dados para a pessoa:</strong>
      <textarea className="order-text" readOnly value={text} />
      <div className="row">
        <button className="primary" onClick={share}>Compartilhar</button>
        <button onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}

const ROLE_LABEL = { owner: 'dono', member: 'equipe', cabinet: 'armário' };

export default function Team({ cloud, onSwitchAccount, onSignOut, notify }) {
  const isOwner = cloud.role === 'owner';
  const [members, setMembers] = useState([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [access, setAccess] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase()
      .from('shop_members')
      .select('user_id, name, email, role, created_at')
      .eq('shop_id', cloud.shopId)
      .order('created_at');
    if (error) setProblem(friendlyError(error));
    else setMembers(data);
  }, [cloud.shopId]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action, okText) {
    setBusy(true);
    setProblem('');
    try {
      await action();
      await load();
      if (okText) notify(okText);
      return true;
    } catch (e) {
      setProblem(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return setProblem('Informe nome e e-mail.');
    if (password.length < 6) return setProblem('A senha precisa ter pelo menos 6 caracteres.');
    const ok = await act(() => callTeam('add', { name, email, password }), `${name.trim()} adicionado(a)!`);
    if (ok) {
      setAccess(accessText(cloud.shopName, name.trim(), email.trim().toLowerCase(), password));
      setName('');
      setEmail('');
      setPassword('');
    }
  }

  async function resetPassword(member) {
    const pw = window.prompt(`Nova senha para ${member.name || member.email} (mínimo 6 caracteres):`);
    if (pw === null) return;
    if (pw.length < 6) return setProblem('A senha precisa ter pelo menos 6 caracteres.');
    const ok = await act(() => callTeam('password', { userId: member.user_id, password: pw }), 'Senha trocada!');
    if (ok) setAccess(accessText(cloud.shopName, member.name || 'Olá', member.email, pw));
  }

  function remove(member) {
    if (!window.confirm(`Remover ${member.name || member.email}? A pessoa não vai mais conseguir entrar.`)) return;
    act(() => callTeam('remove', { userId: member.user_id }), 'Pessoa removida.');
  }

  async function changeMyPassword() {
    const pw = window.prompt('Sua nova senha (mínimo 6 caracteres):');
    if (pw === null) return;
    if (pw.length < 6) return setProblem('A senha precisa ter pelo menos 6 caracteres.');
    await act(async () => {
      const { error } = await supabase().auth.updateUser({ password: pw });
      if (error) throw new Error(friendlyError(error));
    }, 'Sua senha foi trocada!');
  }

  // Este aparelho troca a conta do dono pela do armário, que só consegue registrar retiradas.
  async function becomeCabinet() {
    if (
      !window.confirm(
        'Este aparelho vai virar a tela do armário.\n\nPara voltar ao app normal, segure o cadeado por 3 segundos e entre com a sua conta.',
      )
    ) return;
    setBusy(true);
    setProblem('');
    try {
      const account = await callTeam('cabinet');
      const { data, error } = await supabase().auth.signInWithPassword({ email: account.email, password: account.password });
      if (error) throw new Error(friendlyError(error));
      await onSwitchAccount(data.session);
    } catch (e) {
      setProblem(e.message);
      setBusy(false);
    }
  }

  function signOut() {
    if (!window.confirm('Sair da conta neste celular?')) return;
    onSignOut();
  }

  return (
    <>
      <section className="card">
        <h2>{cloud.shopName}</h2>
        <p className="muted">
          Você entrou como <strong>{cloud.name || cloud.email}</strong> ({isOwner ? 'dono' : 'equipe'}). Tudo o que
          alguém muda aparece na hora nos outros celulares.
        </p>
        <div className="row">
          <button onClick={changeMyPassword} disabled={busy}>Trocar minha senha</button>
          <button className="danger" onClick={signOut}>Sair da conta</button>
        </div>
      </section>

      {access && <AccessCard text={access} onClose={() => setAccess('')} />}
      {problem && <p className="alert">{problem}</p>}

      {isOwner && (
        <section className="card">
          <h2>Adicionar pessoa</h2>
          <form className="form" onSubmit={add}>
            <label>
              Nome
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: João" />
            </label>
            <label>
              E-mail
              <input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Senha para a pessoa (mín. 6)
              <input type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button type="submit" className="primary" disabled={busy}>{busy ? 'Aguarde...' : 'Adicionar'}</button>
          </form>
        </section>
      )}

      {isOwner && (
        <section className="card">
          <h2>Tela do armário</h2>
          <p className="muted">
            Para o tablet que fica no armário: mostra só as fotos dos produtos, para registrar o que foi retirado. Abra o
            app no tablet, entre com a sua conta e toque no botão abaixo.
          </p>
          <button onClick={becomeCabinet} disabled={busy}>Usar este aparelho no armário</button>
        </section>
      )}

      <h2>Equipe ({members.length})</h2>
      <ul className="list">
        {members.map((m) => (
          <li key={m.user_id} className="item">
            <div className="item-head">
              <strong>{m.name || m.email}</strong>
              <span className={m.role === 'owner' ? 'badge ok' : 'muted'}>{ROLE_LABEL[m.role] ?? m.role}</span>
            </div>
            <p className="muted">{m.role === 'cabinet' ? 'Só registra retiradas, no tablet do armário.' : m.email}</p>
            {isOwner && m.role !== 'owner' && (
              <div className="row">
                {m.role !== 'cabinet' && (
                  <button onClick={() => resetPassword(m)} disabled={busy}>Trocar senha</button>
                )}
                <button className="danger" onClick={() => remove(m)} disabled={busy}>Remover</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
