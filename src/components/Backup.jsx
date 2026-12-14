import { useRef } from 'react';
import { daysSinceBackup } from '../utils/files.js';

function lastBackupText() {
  const days = daysSinceBackup();
  if (days === null) return 'Nenhum backup feito neste celular ainda.';
  if (days === 0) return 'Último backup: hoje.';
  if (days === 1) return 'Último backup: ontem.';
  return `Último backup: há ${days} dias.`;
}

export default function Backup({ store, protectedStorage, onExport, onError, onRestored }) {
  const fileRef = useRef(null);

  async function importData(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm('Importar este backup vai substituir TODOS os dados atuais. Continuar?')) return;
    try {
      const data = JSON.parse(await file.text());
      await store.importAll(data);
      await onRestored('Backup importado!');
    } catch (err) {
      onError(err.message.startsWith('Arquivo') ? err.message : 'Não foi possível ler o arquivo de backup.');
    }
  }

  return (
    <section className="card">
      <h2>Backup</h2>
      <p className="muted">
        Os dados ficam só neste celular. Faça backup de vez em quando: o botão abre o compartilhar do
        celular para mandar o arquivo para o WhatsApp, Google Drive ou e-mail.
      </p>
      <p>
        <strong>{lastBackupText()}</strong>
      </p>
      <div className="row">
        <button className="primary" onClick={onExport}>Fazer backup</button>
        <button onClick={() => fileRef.current?.click()}>Importar backup</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,text/plain,.json,.txt"
          hidden
          onChange={importData}
        />
      </div>
      {protectedStorage === true && (
        <p className="muted">✓ O Chrome não vai apagar os dados do app sozinho.</p>
      )}
      {protectedStorage === false && (
        <p className="muted">
          O Chrome ainda pode apagar os dados se o celular ficar sem espaço. Instalar o app na tela
          inicial costuma resolver; enquanto isso, mantenha o backup em dia.
        </p>
      )}
    </section>
  );
}
