import { reactive } from "vue";
import api from "../services/api.js";
import { kvGet, kvSet, qAll, qPut, qDel } from "./idb.js";

// ============================================================================
// Offline mode ng POS
//   • Catalog: buong listahan isang beses, tapos delta (?since=) bawat 15 min /
//     pagbalik ng internet. Naka-save sa IndexedDB kada tenant.
//   • Queue: mga benta habang offline. Ipinapadala nang isa-isa (parehong
//     Idempotency-Key kapag nag-retry → hindi madodoble). Maikling ack lang.
//   • Tipid sa egress: walang polling kapag walang naghihintay.
// ============================================================================

export const offline = reactive({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  catalogReady: false,
  catalogAt: null,      // huling matagumpay na sync ng catalog
  pending: 0,           // naghihintay maipadala (ng user na ito)
  failed: 0,            // tinanggihan ng server — kailangang suriin
  syncing: false,
  lastError: "",
  items: [],            // queue ng user na ito (para sa listahan)
});

const CATALOG_EVERY_MS = 15 * 60_000;
const FLUSH_EVERY_MS = 60_000;
let ctx = null;          // { tenantId, userId }
let catalog = null;      // { since, products: Map, pricing }
let timers = [];

const catKey = () => `catalog:${ctx.tenantId}`;
const isNetErr = (e) => !e?.response;

// Tinatawag ng api.js interceptor: may sagot → online; walang sagot → offline
export const markNetwork = (ok) => {
  if (ok && !offline.online) { offline.online = true; flushQueue(); syncCatalog(); }
  else if (!ok) offline.online = false;
};

// ---------------------------------------------------------------- catalog
async function loadCatalog() {
  const saved = await kvGet(catKey()).catch(() => null);
  catalog = saved ? { ...saved, products: new Map(saved.products.map((p) => [p._id, p])) } : { since: null, products: new Map(), pricing: null };
  offline.catalogReady = catalog.products.size > 0;
  offline.catalogAt = saved?.syncedAt || null;
}

export async function syncCatalog() {
  if (!ctx) return;
  try {
    const { data } = await api.get("/sync/catalog", { params: catalog?.since ? { since: catalog.since } : {} });
    if (data.full) catalog.products = new Map();
    for (const p of data.products) catalog.products.set(p._id, p);
    for (const id of data.removed) catalog.products.delete(id);
    catalog.since = data.serverTime;
    catalog.pricing = data.pricing;
    const syncedAt = new Date().toISOString();
    await kvSet(catKey(), { since: catalog.since, pricing: catalog.pricing, syncedAt, products: [...catalog.products.values()] });
    offline.catalogReady = catalog.products.size > 0;
    offline.catalogAt = syncedAt;
  } catch { /* offline o error — susubukan ulit mamaya */ }
}

export const localProduct = (id) => catalog?.products.get(String(id)) || null;
export const localPricing = () => catalog?.pricing || null;

const norm = (s) => String(s || "").toLowerCase();
// Hanap sa lokal na catalog (pangalan, SKU, alias, barcode) — para sa ProductPicker
export function searchLocal(q, limit = 10) {
  if (!catalog) return [];
  const t = norm(q).trim();
  if (!t) return [];
  const words = t.split(/\s+/);
  const out = [];
  for (const p of catalog.products.values()) {
    const hay = norm([p.name, p.sku, p.brand, p.riceVariety, ...(p.aliases || [])].join(" "));
    if (words.every((w) => hay.includes(w)) || (p.scanCodes || []).includes(q.trim())) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
// Listahan mula sa lokal na catalog (POS dropdown / buttons), ayon sa pangalan.
// category: id, "none" (walang category) o null (lahat)
export function listLocal({ category = null, limit = 500 } = {}) {
  if (!catalog) return [];
  const out = [];
  for (const p of catalog.products.values()) {
    const c = p.category ? String(p.category) : "none";
    if (category && c !== category) continue;
    out.push(p);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit);
}
export const catalogReady = () => (catalog?.products.size || 0) > 0;

// Scan ng barcode → { product, unit }
export function lookupLocal(code) {
  if (!catalog) return null;
  const c = String(code || "").trim();
  for (const p of catalog.products.values()) {
    const u = p.units.find((x) => x.barcode === c);
    if (u) return { product: p, unit: u.code };
    if ((p.barcodes || []).includes(c) || (p.scanCodes || []).includes(c)) return { product: p, unit: p.baseUnit.code };
  }
  return null;
}

// ---------------------------------------------------------------- queue
async function refreshQueue() {
  const all = ctx ? (await qAll().catch(() => [])).filter((i) => i.userId === ctx.userId) : [];
  all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  offline.items = all;
  offline.pending = all.filter((i) => i.status === "PENDING").length;
  offline.failed = all.filter((i) => i.status === "FAILED").length;
}

// item: { key, branch, body, receipt(local sale para sa listahan) }
export async function enqueueSale(item) {
  await qPut({ ...item, userId: ctx.userId, tenantId: ctx.tenantId, status: "PENDING", createdAt: new Date().toISOString(), error: "" });
  await refreshQueue();
  setTimeout(flushQueue, 1500);
}

export async function flushQueue() {
  if (!ctx || offline.syncing) return;
  await refreshQueue();
  const todo = offline.items.filter((i) => i.status === "PENDING");
  if (!todo.length) return;
  offline.syncing = true;
  offline.lastError = "";
  try {
    for (const it of todo) {
      try {
        const { data } = await api.post("/sales/complete", it.body, { headers: { "Idempotency-Key": it.key, "X-Branch": it.branch } });
        await qPut({ ...it, status: "SYNCED", saleNo: data.sale.saleNo, flags: data.sale.offlineFlags || [], syncedAt: new Date().toISOString() });
      } catch (e) {
        if (isNetErr(e)) { offline.lastError = "Wala pang internet."; break; }
        const st = e.response.status;
        const code = e.response.data?.code;
        if (st === 401 || st === 402 || st === 403 && code === "TENANT_SUSPENDED") { offline.lastError = "Mag-login ulit para maipadala ang mga benta."; break; }
        if (st >= 500 || st === 429) { offline.lastError = "May problema sa server. Susubukan ulit."; break; }
        // Nauna nang naitala online ang parehong benta (naputol lang ang sagot)
        if (code === "IDEMPOTENCY_MISMATCH") { await qPut({ ...it, status: "SYNCED", saleNo: "(naitala na online)", syncedAt: new Date().toISOString() }); continue; }
        await qPut({ ...it, status: "FAILED", error: e.response.data?.message || `Error ${st}` });
      }
    }
    // Linisin ang naipadala na (>2 araw)
    const cutoff = Date.now() - 2 * 86_400_000;
    for (const it of await qAll()) if (it.status === "SYNCED" && new Date(it.syncedAt).getTime() < cutoff) await qDel(it.key);
  } finally {
    offline.syncing = false;
    await refreshQueue();
  }
}

// Tanggalin ang tinanggihang benta (pagkatapos itong ayusin ng admin nang manual)
export async function dismissFailed(key) {
  await qDel(key);
  await refreshQueue();
}
export async function retryFailed(key) {
  const it = offline.items.find((i) => i.key === key);
  if (!it) return;
  await qPut({ ...it, status: "PENDING", error: "" });
  await flushQueue();
}

// ---------------------------------------------------------------- lifecycle
export async function startOffline(auth) {
  const tenantId = auth.tenant?.id;
  const userId = auth.user?.id;
  if (!tenantId || !userId || !auth.can("sales.create")) return;
  if (ctx?.userId === userId && ctx?.tenantId === tenantId) return;
  stopOffline();
  ctx = { tenantId, userId };
  await loadCatalog();
  await refreshQueue();
  syncCatalog();
  flushQueue();
  timers.push(setInterval(syncCatalog, CATALOG_EVERY_MS));
  timers.push(setInterval(() => { if (offline.pending) flushQueue(); }, FLUSH_EVERY_MS));
}
export function stopOffline() {
  timers.forEach(clearInterval);
  timers = [];
  ctx = null;
  catalog = null;
  offline.items = [];
  offline.pending = offline.failed = 0;
  offline.catalogReady = false;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => markNetwork(true));
  window.addEventListener("offline", () => markNetwork(false));
}

// Pansamantalang no. ng resibo habang offline (hal. OFF-7K2Q9)
export const offlineRef = () => "OFF-" + Math.random().toString(36).slice(2, 7).toUpperCase();
