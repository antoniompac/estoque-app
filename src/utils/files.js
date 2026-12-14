import { today } from './stock.js';

const BACKUP_KEY = 'estoque.lastBackupAt';

export function lastBackupAt() {
  try {
    const value = localStorage.getItem(BACKUP_KEY);
    return value ? Number(value) : null;
  } catch {
    return null;
  }
}

function markBackup() {
  try {
    localStorage.setItem(BACKUP_KEY, String(Date.now()));
  } catch {
    // sem acesso ao armazenamento do navegador; o lembrete só não fica salvo
  }
}

export function daysSinceBackup() {
  const at = lastBackupAt();
  return at === null ? null : Math.floor((Date.now() - at) / 86400000);
}

function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Abre o menu de compartilhar do celular (WhatsApp, Drive, e-mail...). Sem ele, baixa o arquivo.
// Devolve false se a pessoa fechou o menu sem escolher nada.
async function shareOrDownload(file, title) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
    }
  }
  download(file);
  return true;
}

// O Chrome só compartilha alguns tipos de arquivo; JSON não está entre eles, texto sim.
// O conteúdo continua sendo o mesmo backup, e a importação aceita os dois.
export async function exportBackup(store) {
  const data = JSON.stringify(await store.exportAll());
  const shareable = new File([data], `estoque-backup-${today()}.txt`, { type: 'text/plain' });
  const done = navigator.canShare?.({ files: [shareable] })
    ? await shareOrDownload(shareable, 'Backup do estoque')
    : await shareOrDownload(new File([data], `estoque-backup-${today()}.json`, { type: 'application/json' }), 'Backup do estoque');
  if (done) markBackup();
  return done;
}

export function exportCsv(text, name) {
  // BOM no início para o Excel abrir os acentos certos
  const file = new File(['﻿', text], name, { type: 'text/csv' });
  return shareOrDownload(file, 'Compras do estoque');
}

// Pede ao Chrome para não apagar os dados do app quando o celular ficar sem espaço.
export async function protectStorage() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
