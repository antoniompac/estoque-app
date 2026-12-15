import { useState } from 'react';
import { friendlyError, supabase } from '../cloud/client.js';

export default function Login({ notice, onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return setProblem('Informe e-mail e senha.');
    setBusy(true);
    setProblem('');
    const { data, error } = await supabase().auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      setBusy(false);
      setProblem(friendlyError(error));
      return;
    }
    try {
      await onLoggedIn(data.session);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      {notice && <p className="alert">{notice}</p>}
      <label>
        E-mail
        <input
          type="email"
          inputMode="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label>
        Senha
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {problem && <p className="alert">{problem}</p>}
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Entrando...' : 'Entrar'}</button>
      <p className="muted">A conta de cada pessoa é criada pelo dono da oficina, no app dele: Mais → Equipe.</p>
    </form>
  );
}
