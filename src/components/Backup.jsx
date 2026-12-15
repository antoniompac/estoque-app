import { useRef, useState } from 'react';
import { daysSinceBackup } from '../utils/files.js';

function lastBackupText() {
  const days = daysSinceBackup();
  if (days === null) return 'Nenhum backup feito neste celular ainda.';
  if (days === 0) return 'Último backup: hoje.';
  if (days === 1) return 'Último backup: ontem.';
  return `Último backup: há ${days} dias.`;
}

export default function Backup({ store, cloud = null, protectedStorage, onExport, onError, onRestored }) {
  const fileRef = useRef(null);
  const [progress, setProgress] = useState('');
  const canImport = !cloud || cloud.role === 'owner';

  async function importData(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const warning = cloud
      ? 'Importar este backup vai substituir TODOS os dados da oficina, em todos os celulares. Continuar?'
      : 'Importar este backup vai substituir TODOS os dados atuais. Continuar?';
    if (!window.confirm(warning)) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      onError('Não foi possível ler o arquivo de backup.');
      return;
    }
    setProgress('Importando...');
    try {
      await store.importAll(data, setProgress);
      await onRestored('Backup importado!');
    } catch (err) {
      onError(err.message || 'Não foi possível importar o backup.');
    } finally {
      setProgress('');
    }
  }

  return (
    <section className="card">
      <h2>Backup</h2>
      {cloud ? (
        <p className="muted">
          Os dados ficam guardados na internet e aparecem em todos os celulares da oficina. Se quiser
          uma cópia extra, o botão abre o compartilhar do celular para mandar o arquivo para o
          WhatsApp, Google Drive ou e-mail.
        </p>
      ) : (
        <p className="muted">
          Os dados ficam só neste celular. Faça backup de vez em quando: o botão abre o compartilhar do
          celular para mandar o arquivo para o WhatsApp, Google Drive ou e-mail.
        </p>
      )}
      <p>
        <strong>{lastBackupText()}</strong>
      </p>
      <div className="row">
        <button className="primary" onClick={onExport} disabled={Boolean(progress)}>Fazer backup</button>
        {canImport && (
          <button onClick={() => fileRef.current?.click()} disabled={Boolean(progress)}>Importar backup</button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,text/plain,.json,.txt"
          hidden
          onChange={importData}
        />
      </div>
      {progress && <p className="muted">{progress}</p>}
      {!cloud && protectedStorage === true && (
        <p className="muted">✓ O Chrome não vai apagar os dados do app sozinho.</p>
      )}
      {!cloud && protectedStorage === false && (
        <p className="muted">
          O Chrome ainda pode apagar os dados se o celular ficar sem espaço. Instalar o app na tela
          inicial costuma resolver; enquanto isso, mantenha o backup em dia.
        </p>
      )}
    </section>
  );
}
