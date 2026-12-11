import { useRef } from 'react';

export default function Backup({ store, onDone, onError, onRestored }) {
  const fileRef = useRef(null);

  async function exportData() {
    try {
      const data = await store.exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `estoque-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onDone('Backup exportado!');
    } catch (e) {
      onError(e.message);
    }
  }

  async function importData(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm('Importar este backup vai substituir TODOS os dados atuais. Continuar?')) return;
    try {
      const data = JSON.parse(await file.text());
      await store.importAll(data);
      await onRestored();
      onDone('Backup importado!');
    } catch (err) {
      onError(err.message.startsWith('Arquivo') ? err.message : 'Não foi possível ler o arquivo de backup.');
    }
  }

  return (
    <section className="card">
      <h2>Backup</h2>
      <p className="muted">
        Os dados ficam só neste celular. Exporte um backup de vez em quando e guarde o arquivo
        em outro lugar (Google Drive, e-mail, etc.).
      </p>
      <div className="row">
        <button className="primary" onClick={exportData}>Exportar backup</button>
        <button onClick={() => fileRef.current?.click()}>Importar backup</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} />
      </div>
    </section>
  );
}
