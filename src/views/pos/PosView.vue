<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC, fmtM, newKey } from "../../utils/qty.js";
import { PAYMENT_LABELS } from "../../utils/labels.js";
import { printSaleReceipt, autoOpenDrawer, hasCash, usesRawBT } from "../../utils/printer.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import ProductPicker from "../../components/ProductPicker.vue";
import PosButtons from "../../components/PosButtons.vue";
import AppModal from "../../components/AppModal.vue";
import ApprovalFields from "../../components/ApprovalFields.vue";
import ReceiptPaper from "../../components/ReceiptPaper.vue";
import CustomerPicker from "../../components/CustomerPicker.vue";
import { offline, localProduct, localPricing, enqueueSale, offlineRef, lookupLocal, catalogReady } from "../../offline/index.js";
import CameraScanModal from "../../components/CameraScanModal.vue";
import { priceCartLocal } from "../../offline/pricing.js";

// ============================================================================
// POS — scan/search, unit (sako/kg), fractional na dami, discount, split tender.
// Ang presyo at kabuuan ay galing sa server (/sales/quote); display lang dito.
// Ang cart ay naka-save sa browser (kada branch) para hindi mawala sa refresh.
// OFFLINE: kapag walang internet, ang presyo ay mula sa lokal na catalog at ang
// benta ay naka-queue sa device (ipapadala pagbalik ng internet). Bawal offline:
// utang, Admin PIN, at pag-open ng shift.
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const branchId = computed(() => auth.activeBranch?.id || "");
const CART_KEY = computed(() => `pos-cart:${auth.username}:${branchId.value}`);
const SESSION_KEY = computed(() => `pos-session:${auth.user?.id}:${branchId.value}`);
const RECEIPT_KEY = computed(() => `pos-receipt:${branchId.value}`);
const offlineQuote = computed(() => !!quote.value?.offline);

const session = ref(null);
const otherBranch = ref(false);
const loadingSession = ref(true);
const sessionErr = ref("");
const openForm = reactive({ float: "", busy: false, err: "" });

const picker = ref(null);
const cart = ref([]);
const txnDiscount = ref("");
const customer = ref(null);
// Edit ng naunang benta (galing sa Sales → Edit): { _id, saleNo, customer, creditC, payments }
const editing = ref(null);
const editReason = ref("");
const editLoading = ref(false);
const quote = ref(null);
const quoteErr = ref("");
const quoting = ref(false);
let quoteTimer;
let quoteSeq = 0;

const payModal = ref(false);
const pay = reactive({ cash: "", credit: "", others: {}, busy: false, err: "", errDetails: null, needPin: false });
const approval = reactive({ username: "", pin: "" });
let lastAttempt = { key: "", body: "" };

const done = ref(null); // { sale, receipt }
const receiptEl = ref(null);

const enabledNonCash = computed(() =>
  (auth.settings.enabledPaymentMethods || []).filter((m) => m !== "CASH" && m !== "CREDIT")
);
const creditOn = computed(() => !!auth.features.customerCredit && (auth.settings.enabledPaymentMethods || []).includes("CREDIT"));
const sellUnits = (p) => p.units.filter((u) => u.sell);
const unitOf = (line) => line.product.units.find((u) => u.code === line.unit);

// ------------------------------------------------------------------ shift
async function loadSession() {
  loadingSession.value = true;
  sessionErr.value = "";
  try {
    const { data } = await api.get("/cash-sessions/current");
    session.value = data.session;
    otherBranch.value = !!data.otherBranch;
    // Para magamit kapag nawalan ng internet
    if (data.session && !data.otherBranch) localStorage.setItem(SESSION_KEY.value, JSON.stringify({ _id: data.session._id, openedAt: data.session.openedAt, summary: { salesCount: data.session.summary?.salesCount || 0 } }));
    else localStorage.removeItem(SESSION_KEY.value);
  } catch (e) {
    const cached = !e.response ? JSON.parse(localStorage.getItem(SESSION_KEY.value) || "null") : null;
    if (cached) session.value = cached;
    else sessionErr.value = e.response ? errMsg(e) : "Walang internet at walang naka-save na bukas na shift. Kailangan ng internet para mag-open ng shift.";
  } finally {
    loadingSession.value = false;
  }
}
async function openShift() {
  openForm.busy = true;
  openForm.err = "";
  try {
    await api.post("/cash-sessions/open", { openingFloat: openForm.float || 0 });
    await loadSession();
    focusSearch();
  } catch (e) {
    openForm.err = errMsg(e);
  } finally {
    openForm.busy = false;
  }
}

// ------------------------------------------------------------------ cart
const slim = (p) => ({ _id: p._id, name: p.name, sku: p.sku, baseUnit: p.baseUnit, allowFraction: p.allowFraction, units: p.units });

// Display mode ng POS: mga button ayon sa category o search bar.
// Default = Settings → POS (default ay buttons); puwedeng i-toggle dito, naaalala kada device.
const LAYOUT_KEY = "pos.layout";
const layout = ref(localStorage.getItem(LAYOUT_KEY) || auth.settings.posLayout || "BUTTONS");
const buttonsLayout = computed(() => layout.value === "BUTTONS");
// Scan gamit ang camera (barcode o QR) → idagdag sa cart
const scanOpen = ref(false);
const scanMsg = ref("");
let scanMsgTimer;
const showScanMsg = (m) => { scanMsg.value = m; clearTimeout(scanMsgTimer); if (m) scanMsgTimer = setTimeout(() => { scanMsg.value = ""; }, 4000); };
async function onCameraScan(code) {
  scanOpen.value = false;
  let hit = catalogReady() ? lookupLocal(code) : null;
  if (!hit && offline.online) {
    try { hit = (await api.get("/products/lookup", { params: { code } })).data; } catch { hit = null; }
  }
  if (hit?.product) {
    addProduct(hit.product, hit.unit || null, { focus: false });
    showScanMsg("");
  } else {
    showScanMsg(`Walang produktong may code na "${code}".`);
  }
}
function setLayout(v) {
  layout.value = v;
  localStorage.setItem(LAYOUT_KEY, v);
  if (v === "SEARCH") focusSearch();
}
function addProduct(p, unitCode = null, { focus = true } = {}) {
  const units = sellUnits(p);
  if (!units.length) { quoteErr.value = `Hindi ibinebenta ang ${p.name}.`; return; }
  const unit = units.find((u) => u.code === unitCode)?.code || units.find((u) => u.code === p.baseUnit.code)?.code || units[0].code;
  const same = cart.value.find((l) => l.product._id === p._id && l.unit === unit && !l.discount);
  if (same) same.qty = String(Math.round((Number(same.qty) || 0) * 1000 + 1000) / 1000);
  else cart.value.push({ id: newKey(), product: slim(p), unit, qty: "1", discount: "", price: "" });
  if (focus) focusSearch(); // sa button: huwag i-focus ang search (iwas keyboard sa phone)
}
const removeLine = (i) => cart.value.splice(i, 1);
function clearCart() {
  if (cart.value.length && !window.confirm("Burahin ang lahat ng nasa cart?")) return;
  cart.value = [];
  txnDiscount.value = "";
  customer.value = null;
  editing.value = null;
  quote.value = null;
  focusSearch();
}
// Walang search box sa button layout (picker = null), kaya walang ifo-focus doon.
const focusSearch = () => nextTick(() => picker.value?.focus());

// Pagpalit ng presyo ng item (Settings → POS; naka-OFF bilang default). Blanko = default na presyo.
const priceEdit = computed(() => !!auth.settings.posPriceEdit);
const customPriceOf = (l) => (priceEdit.value && l.price !== undefined && l.price !== null && l.price !== "" ? l.price : undefined);

const cartBody = () => ({
  lines: cart.value.map((l) => ({ product: l.product._id, unit: l.unit, qty: l.qty, discount: l.discount || undefined, price: customPriceOf(l) })),
  discount: txnDiscount.value || undefined,
});

// Offline na quote mula sa lokal na catalog
function localQuote() {
  if (!localPricing()) throw new Error("Wala pang naka-save na listahan ng produkto sa device na ito. Kumonekta muna sa internet.");
  return priceCartLocal(cartBody(), localProduct, localPricing(), auth.isAdmin);
}

async function runQuote() {
  const seq = ++quoteSeq;
  if (!cart.value.length) { quote.value = null; quoteErr.value = ""; return; }
  quoting.value = true;
  try {
    let data;
    if (!offline.online) data = localQuote();
    else {
      try { data = (await api.post("/sales/quote", cartBody())).data; } catch (e) { if (e.response) throw e; data = localQuote(); }
    }
    if (seq !== quoteSeq) return;
    quote.value = data;
    quoteErr.value = "";
  } catch (e) {
    if (seq !== quoteSeq) return;
    quoteErr.value = e.response ? errMsg(e) : e.message || errMsg(e);
  } finally {
    if (seq === quoteSeq) quoting.value = false;
  }
}

watch([cart, txnDiscount, customer, editing], () => {
  localStorage.setItem(CART_KEY.value, JSON.stringify({ cart: cart.value, txnDiscount: txnDiscount.value, customer: customer.value, editing: editing.value }));
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(runQuote, 250);
}, { deep: true });

const ql = (i) => (quote.value && quote.value.lines.length === cart.value.length ? quote.value.lines[i] : null);
const totalC = computed(() => quote.value?.totalC || 0);
const itemCount = computed(() => cart.value.length);

// ------------------------------------------------------------------ pay
const creditC = computed(() => (customer.value && creditOn.value && !offlineQuote.value ? Math.round((Number(pay.credit) || 0) * 100) : 0));
const nonCashC = computed(() => Object.entries(pay.others).reduce((a, [, o]) => a + Math.round((Number(o.amount) || 0) * 100), 0) + creditC.value);
const cashNeededC = computed(() => Math.max(0, totalC.value - nonCashC.value));
const cashC = computed(() => Math.round((Number(pay.cash) || 0) * 100));
const changeC = computed(() => Math.max(0, cashC.value - cashNeededC.value));
const shortC = computed(() => Math.max(0, cashNeededC.value - cashC.value));
const quickCash = computed(() => {
  const need = cashNeededC.value / 100;
  const set = new Set([need]);
  for (const step of [20, 50, 100, 500, 1000]) set.add(Math.ceil(need / step) * step);
  return [...set].filter((v) => v > 0).sort((a, b) => a - b).slice(0, 5);
});
const needsApproval = computed(() => (!!quote.value?.needsApproval || pay.needPin || !!editing.value) && !auth.isAdmin && !offlineQuote.value);
const approvalLabel = computed(() => {
  if (editing.value) return `Pag-edit ng ${editing.value.saleNo} — kailangan ng Admin PIN`;
  if (pay.needPin) return "Lampas sa credit limit — kailangan ng Admin PIN";
  return `Discount na ${pesoC(quote.value?.totalDiscountC || 0)} — kailangan ng Admin PIN`;
});
// Offline: walang paraan para sa Admin PIN
const offlineBlocked = computed(() => (offlineQuote.value && quote.value?.needsApproval && !auth.isAdmin ? `Lampas sa ${auth.settings.cashierMaxDiscountPct || 0}% na discount — kailangan ng internet para sa Admin PIN.` : ""));
// Edit sa parehong customer: mababawas muna ang dating utang ng bentang ine-edit
const freedCreditC = computed(() => (editing.value && customer.value && editing.value.customer === customer.value._id ? editing.value.creditC || 0 : 0));
const creditRoomC = computed(() => (customer.value ? Math.max(0, customer.value.creditLimitC - customer.value.balanceC + freedCreditC.value) : 0));

async function openPay() {
  if (!cart.value.length || payModal.value) return;
  await runQuote();
  if (quoteErr.value || !quote.value) return;
  pay.cash = "";
  pay.credit = "";
  pay.needPin = false;
  pay.others = Object.fromEntries(enabledNonCash.value.map((m) => [m, { amount: "", reference: "" }]));
  pay.err = "";
  pay.errDetails = null;
  if (!editing.value) editReason.value = "";
  payModal.value = true;
  nextTick(() => document.getElementById("payCash")?.focus());
}

async function complete() {
  pay.busy = true;
  pay.err = "";
  pay.errDetails = null;
  const payments = [];
  for (const [method, o] of Object.entries(pay.others)) {
    if (Number(o.amount) > 0) payments.push({ method, amount: o.amount, reference: o.reference });
  }
  if (creditC.value > 0) payments.push({ method: "CREDIT", amount: pay.credit });
  if (cashNeededC.value > 0) payments.push({ method: "CASH", amount: pay.cash || "0" });
  if (offlineQuote.value && editing.value) { pay.err = "Kailangan ng internet para mag-edit ng benta."; pay.busy = false; return; }
  if (offlineQuote.value) {
    try { await saveOffline(newKey(), payments); } catch (e) { pay.err = e.message; } finally { pay.busy = false; }
    return;
  }
  const body = {
    ...cartBody(), customer: customer.value?._id || undefined, payments,
    ...(editing.value ? { replaces: { sale: editing.value._id, reason: editReason.value || undefined } } : {}),
    ...(needsApproval.value ? { approval: { ...approval } } : {}),
  };
  // Parehong laman (hal. retry pagkatapos mawalan ng internet) → parehong key → hindi madodoble
  const json = JSON.stringify(body);
  const key = lastAttempt.body === json ? lastAttempt.key : newKey();
  lastAttempt = { key, body: json };
  try {
    const { data } = await api.post("/sales/complete", body, { headers: { "Idempotency-Key": key } });
    lastAttempt = { key: "", body: "" };
    const full = await api.get(`/sales/${data.sale._id}`).catch(() => null);
    if (full?.data.receipt) localStorage.setItem(RECEIPT_KEY.value, JSON.stringify(full.data.receipt));
    done.value = { sale: data.sale, receipt: full?.data.receipt || { width: 58 } };
    payModal.value = false;
    cart.value = [];
    txnDiscount.value = "";
    customer.value = null;
    editing.value = null;
    editReason.value = "";
    quote.value = null;
    approval.pin = "";
    api.get("/cash-sessions/current").then((r) => { if (r.data.session) session.value = r.data.session; }).catch(() => {});
  } catch (e) {
    // Naputol ang internet habang nagpapadala → i-save offline gamit ang PAREHONG key.
    // Kung naitala pala ng server ang una, malalaman sa sync (IDEMPOTENCY_MISMATCH) at hindi madodoble.
    if (!e.response && !creditC.value && !needsApproval.value && !editing.value) {
      try {
        quote.value = localQuote();
        await saveOffline(key, payments);
        lastAttempt = { key: "", body: "" };
        return;
      } catch (err) { pay.err = err.message; return; }
    }
    pay.err = errMsg(e);
    const d = e.response?.data;
    if (d?.code === "INSUFFICIENT_STOCK" && d.details) {
      const line = cart.value.find((l) => l.product._id === d.details.product);
      pay.errDetails = line ? `${line.product.name}: ${fmtM(d.details.availableM)} ${line.product.baseUnit.code} na lang ang stock.` : null;
    }
    if (d?.code === "APPROVAL_REQUIRED") pay.needPin = true;
    if (d?.code === "NO_OPEN_SESSION" || d?.code === "SESSION_CLOSED") { payModal.value = false; loadSession(); }
    if (d?.code === "NOT_EDITABLE") editing.value = null;
  } finally {
    pay.busy = false;
  }
}

// I-save ang benta sa device (queue). Ang resibo ay pansamantala (OFF-XXXXX).
async function saveOffline(key, payments) {
  if (offlineBlocked.value) throw new Error(offlineBlocked.value);
  if (payments.some((p) => p.method === "CREDIT")) throw new Error("Bawal ang utang habang offline.");
  for (const p of payments) {
    if (["GCASH", "CARD", "BANK_TRANSFER"].includes(p.method) && String(p.reference || "").length < 3) throw new Error(`Ilagay ang reference no. ng ${PAYMENT_LABELS[p.method] || p.method}.`);
  }
  const q = quote.value;
  const ref = offlineRef();
  const at = new Date().toISOString();
  const body = {
    lines: cart.value.map((l, i) => ({ product: l.product._id, unit: l.unit, qty: l.qty, discount: l.discount || undefined, priceC: q.lines[i].priceC, priceEdited: q.lines[i].customPrice || undefined })),
    discount: txnDiscount.value || undefined,
    payments,
    offline: { at, session: session.value._id, ref },
  };
  // Lokal na resibo (kapareho ng hugis ng Sale)
  const nonCash = payments.filter((p) => p.method !== "CASH").map((p) => ({ method: p.method, amountC: Math.round(Number(p.amount) * 100), reference: p.reference || "" }));
  const nonCashTotal = nonCash.reduce((a, p) => a + p.amountC, 0);
  const cashNeed = q.totalC - nonCashTotal;
  const tendered = cashNeed > 0 ? Math.round(Number(pay.cash || 0) * 100) : 0;
  const sale = {
    saleNo: ref, soldAt: at, cashierName: auth.username, status: "COMPLETED", offline: true,
    lines: q.lines, grossC: q.grossC, lineDiscountC: q.lineDiscountC, discountC: q.discountC, totalC: q.totalC,
    payments: [...(cashNeed > 0 ? [{ method: "CASH", amountC: cashNeed, tenderedC: tendered, changeC: tendered - cashNeed }] : []), ...nonCash],
    changeC: Math.max(0, tendered - cashNeed), creditC: 0,
  };
  await enqueueSale({ key, branch: branchId.value, body, sale });
  const receipt = JSON.parse(localStorage.getItem(RECEIPT_KEY.value) || "null") || { width: 58, businessName: auth.businessName, branchName: auth.activeBranch?.name };
  done.value = { sale, receipt, offline: true };
  payModal.value = false;
  cart.value = [];
  txnDiscount.value = "";
  customer.value = null;
  quote.value = null;
  if (session.value?.summary) session.value.summary.salesCount += 1;
}

// ------------------------------------------------------------------ edit
// Ilalagay sa cart ang laman ng naunang benta. Pag-"Tapusin", iv-void ang luma at gagawa ng bago (sabay sa server).
async function loadForEdit(id) {
  router.replace({ query: {} });
  if (editing.value?._id === id) return;
  if (!offline.online) { quoteErr.value = "Kailangan ng internet para mag-edit ng benta."; return; }
  if (cart.value.length && !window.confirm("May laman ang cart. Papalitan ito ng bentang ie-edit?")) return;
  editLoading.value = true;
  quoteErr.value = "";
  try {
    const { data } = await api.get(`/sales/${id}`);
    const s = data.sale;
    if (!data.canEdit) throw new Error(s.status === "VOIDED" ? `Na-void na ang ${s.saleNo}.` : s.status !== "COMPLETED" ? `May refund na ang ${s.saleNo} — hindi na ma-edit.` : `Sarado na ang shift ng ${s.saleNo} — refund na lang ang puwede.`);
    const ids = [...new Set(s.lines.map((l) => String(l.product)))];
    const prods = Object.fromEntries(await Promise.all(ids.map(async (pid) => {
      try { return [pid, (await api.get(`/products/${pid}`)).data]; } catch { return [pid, null]; }
    })));
    const missing = s.lines.find((l) => !prods[String(l.product)]);
    if (missing) throw new Error(`Hindi na makita ang produktong ${missing.nameSnapshot}.`);
    const cust = s.customer ? (await api.get(`/customers/${s.customer}`).catch(() => null))?.data : null;
    cart.value = s.lines.map((l) => ({
      id: newKey(), product: slim(prods[String(l.product)]), unit: l.unitCode,
      qty: String(l.qtyM / 1000), discount: l.discountC ? String(l.discountC / 100) : "",
      price: priceEdit.value && l.customPrice ? String(l.priceC / 100) : "",
    }));
    txnDiscount.value = s.discountC ? String(s.discountC / 100) : "";
    customer.value = cust ? { _id: cust._id, name: cust.name, phone: cust.phone, balanceC: cust.balanceC, creditLimitC: cust.creditLimitC } : null;
    editing.value = { _id: s._id, saleNo: s.saleNo, customer: s.customer ? String(s.customer) : null, creditC: s.creditC || 0, totalC: s.totalC, payments: s.payments.map((p) => ({ method: p.method, amountC: p.amountC })) };
    editReason.value = "";
  } catch (e) {
    quoteErr.value = e.response ? errMsg(e) : e.message;
  } finally {
    editLoading.value = false;
  }
}
function cancelEdit() {
  cart.value = [];
  txnDiscount.value = "";
  customer.value = null;
  editing.value = null;
  quote.value = null;
}
watch(() => route.query.edit, (id) => { if (id && session.value) loadForEdit(String(id)); });

function newSale() {
  done.value = null;
  focusSearch();
}
const printReceipt = (pdf = false) => printSaleReceipt(auth, { el: receiptEl.value?.$el, sale: done.value.sale, receipt: done.value.receipt, pdf });
const rawbt = computed(() => usesRawBT(auth));
// Cash drawer (nakakabit sa printer): bubukas sa bagong benta na may cash — hindi sa reprint
const drawerAuto = ref(""); // "" | SENT | BLOCKED
watch(done, (d) => { drawerAuto.value = d && hasCash(d.sale) ? autoOpenDrawer(auth) : ""; });

// ------------------------------------------------------------------ keyboard
function onKey(e) {
  if (e.key === "F2") { e.preventDefault(); if (buttonsLayout.value) setLayout("SEARCH"); else focusSearch(); }
  if (e.key === "F9" && !done.value) { e.preventDefault(); openPay(); }
  if (e.key === "Enter" && payModal.value && !pay.busy && (e.ctrlKey || e.target?.id === "payCash")) { e.preventDefault(); complete(); }
  if (e.key === "Enter" && done.value && !payModal.value) { e.preventDefault(); newSale(); }
}

onMounted(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY.value) || "null");
    if (saved?.cart?.length) { cart.value = saved.cart; txnDiscount.value = saved.txnDiscount || ""; customer.value = saved.customer || null; editing.value = saved.editing || null; }
  } catch { /* sira ang naka-save → wala */ }
  window.addEventListener("keydown", onKey);
  await loadSession();
  if (session.value && route.query.edit) await loadForEdit(String(route.query.edit));
  else if (session.value) focusSearch();
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  clearTimeout(quoteTimer);
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-cart-check me-2"></i>POS</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <span v-if="session" class="badge text-bg-success-subtle text-success-emphasis border border-success-subtle">
        <i class="bi bi-cash-coin me-1"></i>Bukas ang shift · {{ session.summary.salesCount }} benta
      </span>
      <div class="ms-auto d-flex flex-wrap justify-content-end gap-2">
        <CashDrawerButton v-if="session" reason="POS" />
        <router-link to="/sales" class="btn btn-outline-secondary btn-sm"><i class="bi bi-receipt-cutoff me-1"></i>Sales</router-link>
        <router-link to="/shift" class="btn btn-outline-secondary btn-sm"><i class="bi bi-cash-coin me-1"></i>Shift</router-link>
      </div>
    </div>

    <div v-if="!offline.online && session" class="alert alert-warning small py-2 d-flex align-items-center gap-2">
      <i class="bi bi-wifi-off fs-5"></i>
      <div>
        <strong>Offline.</strong> Puwede pa ring magbenta (cash / e-wallet). Ise-save sa device at ipapadala pagbalik ng internet.
        Bawal muna ang utang at ang discount na kailangan ng Admin PIN.
        <span v-if="!offline.catalogReady" class="text-danger fw-semibold">Wala pang naka-save na listahan ng produkto sa device na ito.</span>
      </div>
    </div>
    <div v-if="loadingSession" class="text-center text-muted py-5"><span class="spinner-border spinner-border-sm me-2"></span>Naglo-load…</div>
    <div v-else-if="sessionErr" class="alert alert-danger">{{ sessionErr }}</div>

    <!-- Walang bukas na shift -->
    <div v-else-if="!session" class="row justify-content-center">
      <div class="col-md-6 col-lg-4">
        <div class="card border-0 shadow-sm rounded-4">
          <div class="card-body p-4">
            <h6 class="fw-bold"><i class="bi bi-door-open me-2"></i>Mag-open ng shift</h6>
            <p class="small text-muted">Ilagay ang barya / pera na nasa drawer bago magsimula (opening float).</p>
            <form @submit.prevent="openShift">
              <label class="form-label small fw-semibold" for="openFloat">Opening float (₱)</label>
              <input id="openFloat" v-model="openForm.float" type="number" min="0" step="0.01" class="form-control form-control-lg mb-2" placeholder="0.00" />
              <div v-if="openForm.err" class="alert alert-danger small py-2">{{ openForm.err }}</div>
              <button class="btn btn-primary w-100" :disabled="openForm.busy">
                <span v-if="openForm.busy" class="spinner-border spinner-border-sm me-2"></span>Open Shift
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="otherBranch" class="alert alert-warning">
      Bukas ang shift mo sa ibang branch. Lumipat doon o isara muna ang shift na iyon sa <router-link to="/shift">Cash Shift</router-link>.
    </div>

    <!-- POS -->
    <div v-else class="row g-3">
      <div class="col-lg-8">
        <div class="card border-0 shadow-sm rounded-4">
          <div class="card-body p-3">
            <div v-if="editLoading" class="alert alert-info small py-2"><span class="spinner-border spinner-border-sm me-2"></span>Kinukuha ang benta…</div>
            <div v-if="editing" class="alert alert-primary small py-2 d-flex flex-wrap align-items-center gap-2">
              <i class="bi bi-pencil-square fs-5"></i>
              <div class="flex-grow-1">
                <strong>Ine-edit ang {{ editing.saleNo }}</strong> ({{ pesoC(editing.totalC) }}). Itama ang produkto, dami, customer o bayad.
                Pag-"Tapusin", ma-void ang luma at papalitan ng bagong benta.
              </div>
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="cancelEdit"><i class="bi bi-x-lg me-1"></i>Kanselahin ang edit</button>
            </div>
            <!-- Display mode: isa lang ang lalabas (mga button o search bar) -->
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="small text-muted d-none d-sm-inline">Display:</span>
              <div class="btn-group btn-group-sm" role="group" aria-label="Display mode ng POS">
                <button type="button" class="btn" :class="buttonsLayout ? 'btn-primary' : 'btn-outline-primary'" :aria-pressed="buttonsLayout" @click="setLayout('BUTTONS')"><i class="bi bi-grid-3x3-gap me-1"></i>Buttons</button>
                <button type="button" class="btn" :class="!buttonsLayout ? 'btn-primary' : 'btn-outline-primary'" :aria-pressed="!buttonsLayout" @click="setLayout('SEARCH')"><i class="bi bi-search me-1"></i>Search bar</button>
              </div>
              <button type="button" class="btn btn-success btn-sm ms-auto" title="I-scan ang barcode o QR code gamit ang camera" @click="showScanMsg(''); scanOpen = true"><i class="bi bi-upc-scan me-1"></i>Scan</button>
            </div>
            <div v-if="scanMsg" class="alert alert-warning py-1 px-2 small mb-2" role="status">{{ scanMsg }}</div>
            <PosButtons v-if="buttonsLayout" @select="(p, unit) => addProduct(p, unit, { focus: false })" />
            <ProductPicker v-else ref="picker" scan offline-ok size="lg" placeholder="I-scan ang barcode o hanapin ang produkto… (F2)" @select="addProduct" />
            <div class="table-responsive mt-3">
              <table class="table table-sm align-middle mb-0 cart-table">
                <thead class="small text-muted">
                  <tr><th>Produkto</th><th style="width: 130px">Unit</th><th style="width: 110px">Dami</th><th class="text-end" :style="priceEdit ? 'width: 115px' : ''">Presyo</th><th style="width: 95px">Disc ₱</th><th class="text-end">Total</th><th></th></tr>
                </thead>
                <tbody>
                  <tr v-if="!cart.length"><td colspan="7" class="c-empty text-center text-muted py-5"><i class="bi bi-upc-scan fs-3 d-block mb-1"></i>Walang laman. {{ buttonsLayout ? "Mag-scan o pumindot ng produkto." : "Mag-scan o mag-search ng produkto." }}</td></tr>
                  <tr v-for="(l, i) in cart" :key="l.id">
                    <td class="c-name">
                      <div class="fw-semibold">{{ l.product.name }}</div>
                      <div v-if="ql(i)?.wholesale" class="small text-success"><i class="bi bi-tags me-1"></i>Wholesale na presyo</div>
                    </td>
                    <td class="c-unit" data-label="Unit">
                      <select v-model="l.unit" class="form-select form-select-sm" @change="l.price = ''" :aria-label="`Unit ng ${l.product.name}`">
                        <option v-for="u in sellUnits(l.product)" :key="u.code" :value="u.code">{{ u.label || u.code }}</option>
                      </select>
                    </td>
                    <td class="c-qty" data-label="Dami">
                      <input
                        v-model="l.qty" type="number" min="0" class="form-control form-control-sm"
                        :step="l.product.allowFraction ? '0.001' : '1'" :aria-label="`Dami ng ${l.product.name}`"
                      />
                      <div v-if="unitOf(l)?.factorM > 1000" class="small text-muted">= {{ fmtM(Math.round((Number(l.qty) || 0) * unitOf(l).factorM)) }} {{ l.product.baseUnit.code }}</div>
                    </td>
                    <td v-if="priceEdit" class="c-price edit text-end small" data-label="Presyo">
                      <input
                        v-model="l.price" type="number" min="0.01" step="0.01" inputmode="decimal" class="form-control form-control-sm text-end price-input"
                        :class="{ 'border-warning fw-semibold': ql(i)?.customPrice }" :placeholder="ql(i) ? (ql(i).defaultPriceC / 100).toFixed(2) : ''"
                        :aria-label="`Presyo ng ${l.product.name}`" title="Default na presyo ang gagamitin kapag blanko"
                      />
                      <button v-if="ql(i)?.customPrice" type="button" class="btn btn-link btn-sm p-0 small text-nowrap" :aria-label="`Ibalik ang default na presyo ng ${l.product.name}`" @click="l.price = ''"><i class="bi bi-arrow-counterclockwise"></i> {{ pesoC(ql(i).defaultPriceC) }}</button>
                    </td>
                    <td v-else class="c-price text-end small" data-label="Presyo">{{ ql(i) ? pesoC(ql(i).priceC) : "—" }}</td>
                    <td class="c-disc" data-label="Disc ₱"><input v-model="l.discount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" :aria-label="`Discount ng ${l.product.name}`" /></td>
                    <td class="c-total text-end fw-semibold text-nowrap" data-label="Total">{{ ql(i) ? pesoC(ql(i).lineTotalC) : "—" }}</td>
                    <td class="c-del text-end"><button class="btn btn-link btn-sm text-danger p-0" :aria-label="`Tanggalin ang ${l.product.name}`" @click="removeLine(i)"><i class="bi bi-x-circle"></i></button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card border-0 shadow-sm rounded-4 pos-summary">
          <div class="card-body p-3">
            <CustomerPicker v-if="offline.online" v-model="customer" class="mb-3" />
            <div v-else class="small text-muted mb-3"><i class="bi bi-person-x me-1"></i>Walang customer / utang habang offline.</div>
            <div class="d-flex justify-content-between small"><span class="text-muted">Items</span><span>{{ itemCount }}</span></div>
            <div class="d-flex justify-content-between small"><span class="text-muted">Gross</span><span>{{ pesoC(quote?.grossC) }}</span></div>
            <div v-if="quote?.lineDiscountC" class="d-flex justify-content-between small"><span class="text-muted">Discount sa items</span><span>-{{ pesoC(quote.lineDiscountC) }}</span></div>
            <div class="d-flex align-items-center justify-content-between small mt-2 gap-2">
              <label class="text-muted text-nowrap" for="txnDisc">Discount (₱)</label>
              <input id="txnDisc" v-model="txnDiscount" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" style="max-width: 120px" placeholder="0" />
            </div>
            <div v-if="offlineBlocked" class="small text-danger mt-1"><i class="bi bi-wifi-off me-1"></i>{{ offlineBlocked }}</div>
            <div v-else-if="quote?.needsApproval && !auth.isAdmin" class="small text-warning-emphasis mt-1">
              <i class="bi bi-shield-lock me-1"></i>Lampas sa {{ auth.settings.cashierMaxDiscountPct || 0 }}% — kailangan ng Admin PIN.
            </div>
            <hr />
            <div class="d-flex justify-content-between align-items-baseline">
              <span class="fw-semibold">TOTAL</span>
              <span class="display-6 fw-bold text-primary">{{ pesoC(totalC) }}</span>
            </div>
            <div v-if="quoteErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ quoteErr }}</div>
            <button class="btn btn-success btn-lg w-100 mt-3" :disabled="!cart.length || !!quoteErr || quoting || !!offlineBlocked" @click="openPay">
              <i class="bi bi-cash-stack me-2"></i>Bayad (F9)
            </button>
            <button class="btn btn-outline-danger btn-sm w-100 mt-2" :disabled="!cart.length" @click="clearCart"><i class="bi bi-trash me-1"></i>Burahin ang cart</button>
            <div class="small text-muted mt-3"><kbd>F2</kbd> search · <kbd>F9</kbd> bayad · <kbd>Enter</kbd> kumpirmahin</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Bayad -->
    <AppModal v-if="payModal" :title="editing ? `Bayad — edit ng ${editing.saleNo}` : 'Bayad'" icon="bi-cash-stack" @close="payModal = false">
      <div v-if="editing" class="alert alert-primary small py-2">
        <div>Dating bayad: <span v-for="(p, i) in editing.payments" :key="i">{{ i ? " · " : "" }}{{ PAYMENT_LABELS[p.method] || p.method }} {{ pesoC(p.amountC) }}</span></div>
        <div class="text-muted">Ibabalik muna ang dating bayad at utang, saka itatala ang bago.</div>
        <label class="form-label small fw-semibold mb-0 mt-2" for="editReason">Dahilan ng pag-edit (optional)</label>
        <input id="editReason" v-model.trim="editReason" maxlength="150" class="form-control form-control-sm" placeholder="hal. Mali ang dami" />
      </div>
      <div class="text-center mb-3">
        <div class="small text-muted">Kabuuan</div>
        <div class="display-6 fw-bold">{{ pesoC(totalC) }}</div>
      </div>
      <div v-for="m in enabledNonCash" :key="m" class="row g-2 mb-2">
        <div class="col-5">
          <label class="form-label small mb-0" :for="`pay${m}`">{{ PAYMENT_LABELS[m] || m }} (₱)</label>
          <input :id="`pay${m}`" v-model="pay.others[m].amount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
        </div>
        <div class="col-7">
          <label class="form-label small mb-0" :for="`ref${m}`">Reference no.</label>
          <input :id="`ref${m}`" v-model.trim="pay.others[m].reference" class="form-control form-control-sm" :disabled="!(Number(pay.others[m].amount) > 0)" />
        </div>
      </div>
      <div v-if="offlineQuote" class="alert alert-warning small py-2"><i class="bi bi-wifi-off me-1"></i>Offline — ise-save sa device ang bentang ito.</div>
      <div v-if="creditOn && customer && !offlineQuote" class="row g-2 mb-2">
        <div class="col-5">
          <label class="form-label small mb-0" for="payCredit">Utang (₱)</label>
          <input id="payCredit" v-model="pay.credit" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
        </div>
        <div class="col-7 small text-muted d-flex align-items-end">
          <span>
            {{ customer.name }} · utang {{ pesoC(customer.balanceC) }} ·
            <span v-if="customer.creditLimitC">pwede pa {{ pesoC(creditRoomC) }}</span><span v-else class="text-danger">bawal mag-utang</span>
            <button type="button" class="btn btn-link btn-sm p-0 ms-1" @click="pay.credit = String(Math.max(0, totalC - (nonCashC - creditC)) / 100)">lahat</button>
          </span>
        </div>
      </div>
      <div v-if="cashNeededC > 0" class="mt-2">
        <label class="form-label small fw-semibold mb-1" for="payCash">Cash na inabot (₱) — kailangan {{ pesoC(cashNeededC) }}</label>
        <input id="payCash" v-model="pay.cash" type="number" min="0" step="0.01" class="form-control form-control-lg" placeholder="0.00" />
        <div class="d-flex flex-wrap gap-1 mt-2">
          <button v-for="v in quickCash" :key="v" type="button" class="btn btn-outline-secondary btn-sm" @click="pay.cash = String(v)">₱{{ v.toLocaleString("en-PH") }}</button>
        </div>
        <div class="d-flex justify-content-between mt-3 fs-5">
          <span>Sukli</span>
          <span class="fw-bold" :class="shortC ? 'text-danger' : 'text-success'">{{ shortC ? `Kulang ${pesoC(shortC)}` : pesoC(changeC) }}</span>
        </div>
      </div>
      <div v-else class="alert alert-success small py-2 mt-2">Bayad na lahat (non-cash / utang).</div>
      <ApprovalFields v-if="needsApproval" v-model:username="approval.username" v-model:pin="approval.pin" class="mt-3" :label="approvalLabel" />
      <div v-if="pay.err" class="alert alert-danger small py-2 mt-3 mb-0">{{ pay.err }}<div v-if="pay.errDetails" class="fw-semibold">{{ pay.errDetails }}</div></div>
      <template #footer>
        <button class="btn btn-light" @click="payModal = false">Bumalik</button>
        <button class="btn btn-success" :disabled="pay.busy || shortC > 0 || nonCashC > totalC" @click="complete">
          <span v-if="pay.busy" class="spinner-border spinner-border-sm me-2"></span>{{ editing ? "I-save ang edit" : "Tapusin ang benta" }}
        </button>
      </template>
    </AppModal>

    <!-- Tapos na -->
    <AppModal v-if="done" title="Tapos ang benta" icon="bi-check-circle" @close="newSale">
      <div class="text-center mb-3">
        <div class="small text-muted">Sukli</div>
        <div class="display-5 fw-bold text-success">{{ pesoC(done.sale.changeC) }}</div>
        <div class="small text-muted">{{ done.sale.saleNo }} · {{ pesoC(done.sale.totalC) }}</div>
        <div v-if="done.sale.replacesSaleNo" class="small text-primary"><i class="bi bi-pencil-square me-1"></i>Pinalitan ang {{ done.sale.replacesSaleNo }} (na-void na)</div>
        <div v-if="done.offline" class="alert alert-warning small py-2 mt-2 mb-0 text-start">
          <i class="bi bi-wifi-off me-1"></i>Naka-save sa device ({{ done.sale.saleNo }}). Ipapadala kapag may internet na; doon ibibigay ang opisyal na numero.
        </div>
        <div class="mt-2">
          <CashDrawerButton :reason="`Benta ${done.sale.saleNo}`" :btn-class="drawerAuto === 'BLOCKED' ? 'btn-warning' : 'btn-outline-secondary'" />
          <div v-if="drawerAuto === 'SENT'" class="small text-muted mt-1">Naipadala ang utos sa cash drawer. Pindutin kung hindi bumukas.</div>
          <div v-else-if="drawerAuto === 'BLOCKED'" class="small text-danger mt-1">Hindi kusang nabuksan ang cash drawer (natagalan ang pag-save). Pindutin ang button.</div>
        </div>
      </div>
      <div class="border rounded-3 bg-light py-2 receipt-preview">
        <ReceiptPaper ref="receiptEl" :sale="done.sale" :receipt="done.receipt" />
      </div>
      <template #footer>
        <button v-if="rawbt" class="btn btn-outline-secondary" title="Browser print / Save as PDF" @click="printReceipt(true)"><i class="bi bi-file-earmark-pdf me-1"></i>PDF</button>
        <button class="btn btn-outline-primary" @click="printReceipt()"><i class="bi bi-printer me-1"></i>I-print<span v-if="rawbt" class="small"> (RawBT)</span></button>
        <button class="btn btn-primary" @click="newSale"><i class="bi bi-plus-lg me-1"></i>Bagong benta (Enter)</button>
      </template>
    </AppModal>
    <CameraScanModal v-if="scanOpen" @detected="onCameraScan" @close="scanOpen = false" />
  </div>
</template>

<style scoped>
.pos-summary { position: sticky; top: 1rem; }
.price-input::placeholder { color: var(--bs-body-color); opacity: 1; }
.receipt-preview { max-height: 45vh; overflow-y: auto; }
/* Mobile: naka-stack ang bawat item ng cart (pangalan sa itaas; Unit · Dami · Disc · Total sa ilalim) */
@media (max-width: 575.98px) {
  .cart-table thead { display: none; }
  .cart-table tr { display: grid; grid-template-columns: 1.3fr 1fr 1fr auto; gap: 0.25rem 0.5rem; padding: 0.6rem 0; border-bottom: 1px solid var(--bs-border-color); }
  .cart-table td { display: block; border: 0; padding: 0; min-width: 0; }
  .cart-table td[data-label]::before { content: attr(data-label); display: block; font-size: 0.7rem; color: var(--bs-secondary-color); }
  .cart-table .c-empty { grid-column: 1 / -1; }
  .cart-table .c-name { grid-column: 1 / 4; grid-row: 1; overflow-wrap: anywhere; }
  .cart-table .c-del { grid-column: 4; grid-row: 1; }
  .cart-table .c-unit { grid-column: 1; grid-row: 2; }
  .cart-table .c-qty { grid-column: 2; grid-row: 2; }
  .cart-table .c-disc { grid-column: 3; grid-row: 2; }
  .cart-table .c-total { grid-column: 4; grid-row: 2; align-self: end; }
  .cart-table .c-price { grid-column: 1 / -1; grid-row: 3; text-align: left !important; }
  .cart-table .c-price::before { display: inline !important; margin-right: 0.35rem; }
  .cart-table .c-price.edit { display: flex; align-items: center; gap: 0.5rem; }
  .cart-table .c-price.edit .price-input { max-width: 130px; }
}
</style>
