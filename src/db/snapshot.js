// Cópia dos dados da nuvem guardada no celular, para consultar sem internet.
// Banco separado do EstoqueDB, para não mexer nos dados locais de quem não usa a nuvem.
const NAME = 'EstoqueCache';

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function saveSnapshot(key, value) {
  try {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // sem espaço ou sem acesso: só não terá a cópia para usar sem internet
  }
}

export async function loadSnapshot(key) {
  try {
    const db = await open();
    const value = await new Promise((resolve, reject) => {
      const r = db.transaction('kv').objectStore('kv').get(key);
      r.onsuccess = () => resolve(r.result ?? null);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return value;
  } catch {
    return null;
  }
}
