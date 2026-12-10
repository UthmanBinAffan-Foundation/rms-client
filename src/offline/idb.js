// ============================================================================
// Maliit na IndexedDB wrapper (walang dependency).
//   kv    → { key, value }  (catalog, pricing, cache)
//   queue → offline na benta na hindi pa naipapadala (keyPath: key = Idempotency-Key)
// ============================================================================
const DB_NAME = "rdt-offline";
const VERSION = 1;
let dbp = null;

const open = () => {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv", { keyPath: "key" });
      if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  });
  return dbp;
};

const run = async (store, mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const out = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(out?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
};

export const kvGet = async (key) => (await run("kv", "readonly", (s) => s.get(key)))?.value;
// Plain JSON lang ang sine-save (hindi ma-clone ng IndexedDB ang reactive proxy ng Vue)
const plain = (v) => JSON.parse(JSON.stringify(v));
export const kvSet = (key, value) => run("kv", "readwrite", (s) => s.put({ key, value: plain(value) }));
export const kvDel = (key) => run("kv", "readwrite", (s) => s.delete(key));

export const qAll = async () => (await run("queue", "readonly", (s) => s.getAll())) || [];
export const qPut = (item) => run("queue", "readwrite", (s) => s.put(plain(item)));
export const qDel = (key) => run("queue", "readwrite", (s) => s.delete(key));
