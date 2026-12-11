<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { useSetupStore } from "../../stores/setup.js";
import { SETUP_STEPS, PRODUCT_PRESETS } from "../../guide/content.js";
import { BUSINESS_TYPES, FEATURE_LABELS, PAYMENT_LABELS, businessTypeLabel } from "../../utils/labels.js";

// ============================================================================
// Initial Setup Wizard. Multi-business: ang mga hakbang at preset ay ayon sa
// napiling uri ng negosyo. Kusang "tapos" ang hakbang kapag may data na.
// ============================================================================
const router = useRouter();
const auth = useAuthStore();
const setup = useSetupStore();

const current = ref("");
const busy = ref(false);
const msg = ref("");
const error = ref("");

const steps = computed(() => (setup.status?.steps || []).map((s, i) => ({ ...s, n: i + 1, ...SETUP_STEPS[s.key] })));
const step = computed(() => steps.value.find((s) => s.key === current.value) || steps.value[0]);
const types = computed(() => setup.status?.businessTypes || []);
const features = computed(() => setup.status?.features || {});
const typeHints = computed(() => (step.value?.byType ? types.value.map((t) => step.value.byType[t]).filter(Boolean) : []));
const firstOpen = () => steps.value.find((s) => !s.done && !s.skipped)?.key || steps.value[0]?.key;

async function refresh({ advance = false } = {}) {
  await setup.load();
  if (advance || !current.value) current.value = firstOpen();
}
async function run(fn, okMsg, { advance = true } = {}) {
  busy.value = true;
  error.value = "";
  msg.value = "";
  try {
    await fn();
    msg.value = okMsg;
    await refresh({ advance });
    await loadStepData();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
function pick(key) {
  current.value = key;
  msg.value = "";
  error.value = "";
}
watch(current, () => loadStepData());

// ---------------------------------------------------------------- step data
const opts = ref({ paymentMethods: [] });
const profile = reactive({ businessName: "", ownerName: "", address: "", contactNumber: "", email: "" });
const biz = reactive({ enabledBusinessTypes: [], primaryBusinessType: "", features: {} });
const pos = reactive({ enabledPaymentMethods: [], cashierMaxDiscountPct: 0, creditLimitPolicy: "BLOCK" });
const pin = reactive({ pin: "", currentPassword: "" });
const showPin = ref(false);   // mata: ipakita/itago ang PIN
const showCurPw = ref(false); // mata: ipakita/itago ang password
const showCashPw = ref(false); // mata: password ng bagong cashier
const branch = reactive({ id: "", name: "", address: "", contactNumber: "", receiptWidth: 58, receiptFooter: "" });
const cashier = reactive({ username: "", fullName: "", password: "", branch: "" });
const branches = ref([]);
const categories = ref([]);
const products = ref([]);
const prod = reactive({ preset: "", name: "", category: "", price: "", riceVariety: "", barcode: "", useBig: true, bigCode: "", bigLabel: "", bigFactor: "", bigPrice: "", reorder: "" });
const stock = reactive({ product: "", qty: "", unit: "", unitCost: "" });
const stockProduct = computed(() => products.value.find((p) => p._id === stock.product));

async function loadSettings() {
  const { data } = await api.get("/settings");
  opts.value = data.options;
  Object.assign(profile, { businessName: data.tenant.businessName || "", ownerName: data.tenant.ownerName || "", address: data.tenant.address || "", contactNumber: data.tenant.contactNumber || "", email: data.tenant.email || "" });
  Object.assign(biz, { enabledBusinessTypes: [...data.tenant.enabledBusinessTypes], primaryBusinessType: data.tenant.primaryBusinessType, features: { ...data.settings.features } });
  Object.assign(pos, { enabledPaymentMethods: [...data.settings.enabledPaymentMethods], cashierMaxDiscountPct: data.settings.cashierMaxDiscountPct, creditLimitPolicy: data.settings.creditLimitPolicy });
}
async function loadBranches() {
  branches.value = (await api.get("/branches")).data.filter((b) => b.active);
  const b = branches.value.find((x) => x._id === auth.activeBranch?.id) || branches.value[0];
  if (b) Object.assign(branch, { id: b._id, name: b.name, address: b.address || "", contactNumber: b.contactNumber || "", receiptWidth: b.receiptWidth || 58, receiptFooter: b.receiptFooter || "" });
  if (!cashier.branch && b) cashier.branch = b._id;
}
function applyPreset(key) {
  const p = PRODUCT_PRESETS[key] || PRODUCT_PRESETS.OTHER_RETAIL;
  prod.preset = key;
  prod.useBig = !!p.big;
  prod.bigCode = p.big?.code || "";
  prod.bigLabel = p.big?.label || "";
  prod.bigFactor = p.big?.factor || "";
  const cat = categories.value.find((c) => c.name.toLowerCase() === p.category.toLowerCase());
  prod.category = cat?._id || "";
}
async function loadProductsData() {
  const [c, p] = await Promise.all([api.get("/categories"), api.get("/products", { params: { limit: 200 } })]);
  categories.value = c.data;
  products.value = p.data.rows;
  if (!stock.product && products.value[0]) pickStockProduct(products.value[0]._id);
}
function pickStockProduct(id) {
  stock.product = id;
  const p = products.value.find((x) => x._id === id);
  stock.unit = p?.units?.at(-1)?.code || p?.baseUnit?.code || "";
}
async function loadStepData() {
  const k = step.value?.inline;
  try {
    if (["profile", "business", "payments"].includes(k)) await loadSettings();
    if (k === "branch" || k === "cashier") await loadBranches();
    if (k === "product" || k === "stock") {
      await loadProductsData();
      if (k === "product") applyPreset(step.value.preset || (types.value.includes(prod.preset) ? prod.preset : setup.status?.primaryBusinessType || types.value[0]));
    }
  } catch (e) {
    error.value = errMsg(e);
  }
}

// ---------------------------------------------------------------- savers
const saveProfile = () => run(() => api.patch("/settings", { profile }), "Na-save ang profile.");
async function defaultFeatures() {
  const { data } = await api.get("/settings/feature-defaults", { params: { types: biz.enabledBusinessTypes.join(",") } });
  biz.features = { ...data };
}
const saveBusiness = () => run(async () => {
  if (!biz.enabledBusinessTypes.includes(biz.primaryBusinessType)) biz.primaryBusinessType = biz.enabledBusinessTypes[0];
  await api.patch("/settings", { enabledBusinessTypes: biz.enabledBusinessTypes, primaryBusinessType: biz.primaryBusinessType, features: biz.features });
  await setup.confirm("business");
  await auth.refreshMe();
}, "Na-save ang uri ng negosyo at features.");
const savePayments = () => run(async () => {
  await api.patch("/settings", { enabledPaymentMethods: pos.enabledPaymentMethods, cashierMaxDiscountPct: Number(pos.cashierMaxDiscountPct) || 0, creditLimitPolicy: pos.creditLimitPolicy });
  await setup.confirm("payments");
  await auth.refreshMe();
}, "Na-save ang mga patakaran sa POS.");
const savePin = () => run(async () => {
  await api.put("/users/me/pin", { pin: pin.pin, currentPassword: pin.currentPassword });
  pin.pin = ""; pin.currentPassword = "";
  showPin.value = false; showCurPw.value = false;
}, "Na-set ang Admin PIN.");
const saveBranch = () => run(async () => {
  await api.patch(`/branches/${branch.id}`, { address: branch.address, contactNumber: branch.contactNumber, receiptWidth: Number(branch.receiptWidth), receiptFooter: branch.receiptFooter });
  await setup.confirm("branch");
}, "Na-save ang branch at resibo.");
const saveCashier = () => run(async () => {
  await api.post("/users", { ...cashier, role: "CASHIER" });
  Object.assign(cashier, { username: "", fullName: "", password: "" });
  showCashPw.value = false;
}, "Nagawa ang cashier account. Puwede pang magdagdag.", { advance: false });
const saveProduct = () => run(async () => {
  const p = PRODUCT_PRESETS[prod.preset] || PRODUCT_PRESETS.OTHER_RETAIL;
  const units = [{ code: p.base.code, label: p.base.label, price: prod.price, barcode: prod.barcode || undefined }];
  if (prod.useBig && prod.bigCode) units.push({ code: prod.bigCode, label: prod.bigLabel || prod.bigCode, factor: prod.bigFactor, price: prod.bigPrice || 0 });
  await api.post("/products", {
    name: prod.name, category: prod.category || undefined, baseUnit: p.base, allowFraction: !!p.allowFraction && features.value.fractionalQuantity !== false,
    riceVariety: p.rice ? prod.riceVariety || prod.name : undefined, reorderPoint: prod.reorder || undefined, units,
  });
  Object.assign(prod, { name: "", price: "", riceVariety: "", barcode: "", bigPrice: "", reorder: "" });
}, "Naidagdag ang produkto. Puwede pang magdagdag, o tumuloy sa susunod.", { advance: false });
const saveStock = () => run(async () => {
  await api.post("/inventory/opening", { product: stock.product, qty: stock.qty, unit: stock.unit, unitCost: stock.unitCost });
  Object.assign(stock, { qty: "", unitCost: "" });
}, "Naitala ang opening stock. Ulitin para sa iba pang produkto.", { advance: false });

const skip = (s) => run(() => setup.skip(s.key, !s.skipped), s.skipped ? "Ibinalik ang hakbang." : "Nilaktawan muna.");
const goto = (s) => router.push({ path: s.route, query: { from: "setup" } });
async function finish() {
  await run(() => setup.finish(), "");
  if (!error.value) router.push("/dashboard");
}
async function hide() {
  await setup.dismiss();
  router.push("/dashboard");
}

onMounted(async () => {
  await refresh({ advance: true });
  await loadStepData();
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-start gap-2 mb-3">
      <div class="min-w-0">
        <h5 class="fw-bold mb-1"><i class="bi bi-magic me-2 text-primary"></i>Setup ng {{ auth.businessName }}</h5>
        <div class="small text-muted">
          <span v-for="t in types" :key="t" class="badge text-bg-light border me-1">{{ businessTypeLabel(t) }}</span>
          <span v-if="setup.status && !setup.status.active" class="badge text-bg-success">Tapos na ang setup</span>
        </div>
      </div>
      <div class="ms-auto d-flex gap-2">
        <button class="btn btn-outline-secondary btn-sm" @click="hide"><i class="bi bi-eye-slash me-1"></i>Itago muna</button>
        <button class="btn btn-success btn-sm" :disabled="!setup.status?.canFinish || busy" :title="setup.status?.canFinish ? '' : `May ${setup.progress.requiredLeft} pang kailangang hakbang`" @click="finish">
          <i class="bi bi-flag me-1"></i>Tapusin ang setup
        </button>
      </div>
    </div>

    <div v-if="setup.status" class="mb-3">
      <div class="d-flex justify-content-between small mb-1"><span>{{ setup.progress.done }} sa {{ setup.progress.total }} na hakbang</span><span class="text-muted">{{ setup.progress.requiredLeft ? `${setup.progress.requiredLeft} pang kailangan` : "Puwede nang tapusin" }}</span></div>
      <div class="progress" role="progressbar" :aria-valuenow="setup.pct" aria-valuemin="0" aria-valuemax="100" style="height: 8px"><div class="progress-bar bg-success" :style="{ width: `${setup.pct}%` }"></div></div>
    </div>
    <div v-if="!setup.status" class="text-center py-5"><span class="spinner-border spinner-border-sm"></span></div>

    <div v-else class="row g-3">
      <!-- Listahan ng hakbang -->
      <div class="col-lg-4">
        <!-- Maliit na screen: pahalang na strip ng mga hakbang -->
        <div class="step-strip d-lg-none" role="tablist" aria-label="Mga hakbang">
          <button v-for="s in steps" :key="s.key" type="button" class="step-chip" :class="{ on: s.key === step?.key }" :aria-label="`Hakbang ${s.n}: ${s.title}`" @click="pick(s.key)">
            <span class="step-dot" :class="s.done ? 'done' : s.skipped ? 'skip' : ''">
              <i v-if="s.done" class="bi bi-check-lg"></i><i v-else-if="s.skipped" class="bi bi-skip-forward"></i><template v-else>{{ s.n }}</template>
            </span>
          </button>
        </div>
        <div class="list-group shadow-sm rounded-4 d-none d-lg-block">
          <button v-for="s in steps" :key="s.key" type="button" class="list-group-item list-group-item-action d-flex align-items-center gap-2 small"
            :class="{ active: s.key === step?.key }" @click="pick(s.key)">
            <span class="step-dot" :class="s.done ? 'done' : s.skipped ? 'skip' : ''">
              <i v-if="s.done" class="bi bi-check-lg"></i><i v-else-if="s.skipped" class="bi bi-skip-forward"></i><template v-else>{{ s.n }}</template>
            </span>
            <span class="flex-grow-1 text-truncate">{{ s.title }}</span>
            <span v-if="!s.required" class="badge rounded-pill" :class="s.key === step?.key ? 'text-bg-light' : 'text-bg-secondary'">optional</span>
          </button>
        </div>
      </div>

      <!-- Detalye ng hakbang -->
      <div class="col-lg-8">
        <div v-if="step" class="card border-0 shadow-sm rounded-4"><div class="card-body p-3 p-md-4">
          <div class="d-flex align-items-start gap-3 mb-2">
            <div class="step-icon"><i :class="['bi', step.icon]"></i></div>
            <div class="min-w-0">
              <div class="small text-muted">Hakbang {{ step.n }}<span v-if="!step.required"> · optional</span></div>
              <h6 class="fw-bold mb-1">{{ step.title }}
                <span v-if="step.done" class="badge text-bg-success ms-1"><i class="bi bi-check-lg"></i> Tapos</span>
                <span v-else-if="step.skipped" class="badge text-bg-secondary ms-1">Nilaktawan</span>
              </h6>
              <p class="small text-muted mb-0">{{ step.desc }}</p>
              <ul v-if="typeHints.length" class="small mb-0 mt-1 ps-3"><li v-for="h in typeHints" :key="h">{{ h }}</li></ul>
              <div v-if="step.count !== undefined && step.count > 0" class="small mt-1"><i class="bi bi-info-circle me-1"></i>Mayroon na: <strong>{{ step.count }}</strong></div>
            </div>
          </div>

          <div v-if="msg" class="alert alert-success small py-2">{{ msg }}</div>
          <div v-if="error" class="alert alert-danger small py-2">{{ error }}</div>

          <!-- PROFILE -->
          <form v-if="step.inline === 'profile'" class="row g-2" @submit.prevent="saveProfile">
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wBiz">Pangalan ng negosyo *</label><input id="wBiz" v-model.trim="profile.businessName" class="form-control form-control-sm" required /></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wOwner">May-ari</label><input id="wOwner" v-model.trim="profile.ownerName" class="form-control form-control-sm" /></div>
            <div class="col-12"><label class="form-label small fw-semibold" for="wAddr">Address *</label><input id="wAddr" v-model.trim="profile.address" class="form-control form-control-sm" placeholder="Kalye, barangay, lungsod" required /></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wContact">Contact number *</label><input id="wContact" v-model.trim="profile.contactNumber" class="form-control form-control-sm" required /></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wEmail">Email</label><input id="wEmail" v-model.trim="profile.email" type="email" class="form-control form-control-sm" /></div>
            <div class="col-12"><button class="btn btn-primary btn-sm" :disabled="busy">I-save at tumuloy</button></div>
          </form>

          <!-- BUSINESS TYPES + FEATURES -->
          <form v-else-if="step.inline === 'business'" @submit.prevent="saveBusiness">
            <div class="small fw-semibold mb-1">Uri ng negosyo</div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span v-for="bt in BUSINESS_TYPES.filter((b) => biz.enabledBusinessTypes.includes(b.key))" :key="bt.key" class="badge text-bg-primary fw-normal py-2 px-3"><i :class="['bi', bt.icon, 'me-1']"></i>{{ bt.label }}</span>
              <router-link to="/settings#addons" class="small">Magdagdag (Add-ons)</router-link>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
              <label class="small" for="wPrimary">Pangunahin:</label>
              <select id="wPrimary" v-model="biz.primaryBusinessType" class="form-select form-select-sm w-auto">
                <option v-for="k in biz.enabledBusinessTypes" :key="k" :value="k">{{ businessTypeLabel(k) }}</option>
              </select>
              <button type="button" class="btn btn-sm btn-outline-primary ms-auto" :disabled="!biz.enabledBusinessTypes.length" @click="defaultFeatures"><i class="bi bi-magic me-1"></i>Gamitin ang default features</button>
            </div>
            <div class="row g-1 mb-3">
              <div v-for="(label, k) in FEATURE_LABELS" :key="k" class="col-md-6">
                <div class="form-check small"><input :id="`wf-${k}`" v-model="biz.features[k]" class="form-check-input" type="checkbox" /><label class="form-check-label" :for="`wf-${k}`">{{ label }}</label></div>
              </div>
            </div>
            <button class="btn btn-primary btn-sm" :disabled="busy || !biz.enabledBusinessTypes.length">I-save at tumuloy</button>
          </form>

          <!-- PAYMENTS / POS -->
          <form v-else-if="step.inline === 'payments'" @submit.prevent="savePayments">
            <div class="small fw-semibold mb-1">Paraan ng bayad</div>
            <div class="d-flex flex-wrap gap-3 mb-3">
              <div v-for="m in opts.paymentMethods" :key="m" class="form-check small">
                <input :id="`wp-${m}`" v-model="pos.enabledPaymentMethods" class="form-check-input" type="checkbox" :value="m" :disabled="m === 'CASH'" />
                <label class="form-check-label" :for="`wp-${m}`">{{ PAYMENT_LABELS[m] || m }}</label>
              </div>
            </div>
            <div class="row g-2 mb-3">
              <div class="col-md-6"><label class="form-label small fw-semibold" for="wDisc">Max discount ng cashier nang walang Admin PIN (%)</label><input id="wDisc" v-model="pos.cashierMaxDiscountPct" type="number" min="0" max="100" class="form-control form-control-sm" /></div>
              <div v-if="features.customerCredit" class="col-md-6"><label class="form-label small fw-semibold" for="wPolicy">Lampas sa credit limit</label>
                <select id="wPolicy" v-model="pos.creditLimitPolicy" class="form-select form-select-sm"><option value="BLOCK">Bawal</option><option value="WARN">Pwede kapag may Admin PIN</option></select></div>
            </div>
            <button class="btn btn-primary btn-sm" :disabled="busy">I-save at tumuloy</button>
          </form>

          <!-- ADMIN PIN -->
          <form v-else-if="step.inline === 'pin'" class="row g-2" style="max-width: 420px" @submit.prevent="savePin">
            <div class="col-6"><label class="form-label small fw-semibold" for="wPin">PIN (4–6 na numero)</label><div class="input-group input-group-sm">
                <input id="wPin" v-model="pin.pin" :type="showPin ? 'text' : 'password'" inputmode="numeric" maxlength="6" class="form-control" autocomplete="off" required />
                <button class="btn btn-outline-secondary" type="button" :aria-label="showPin ? 'Itago ang PIN' : 'Ipakita ang PIN'" :aria-pressed="showPin" @click="showPin = !showPin"><i :class="showPin ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
              </div></div>
            <div class="col-6"><label class="form-label small fw-semibold" for="wCurPw">Password mo</label><div class="input-group input-group-sm">
                <input id="wCurPw" v-model="pin.currentPassword" :type="showCurPw ? 'text' : 'password'" class="form-control" autocomplete="current-password" required />
                <button class="btn btn-outline-secondary" type="button" :aria-label="showCurPw ? 'Itago ang password' : 'Ipakita ang password'" :aria-pressed="showCurPw" @click="showCurPw = !showCurPw"><i :class="showCurPw ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
              </div></div>
            <div class="col-12"><button class="btn btn-primary btn-sm" :disabled="busy">I-set ang PIN</button></div>
          </form>

          <!-- BRANCH + RESIBO -->
          <form v-else-if="step.inline === 'branch'" class="row g-2" @submit.prevent="saveBranch">
            <div class="col-12 small text-muted">Branch: <strong>{{ branch.name }}</strong> <router-link to="/branches?from=setup" class="ms-2">Magdagdag ng branch</router-link></div>
            <div class="col-md-8"><label class="form-label small fw-semibold" for="wBAddr">Address ng branch</label><input id="wBAddr" v-model.trim="branch.address" class="form-control form-control-sm" placeholder="(kung iba sa address ng negosyo)" /></div>
            <div class="col-md-4"><label class="form-label small fw-semibold" for="wBContact">Contact</label><input id="wBContact" v-model.trim="branch.contactNumber" class="form-control form-control-sm" /></div>
            <div class="col-md-4"><label class="form-label small fw-semibold" for="wBWidth">Lapad ng resibo</label>
              <select id="wBWidth" v-model="branch.receiptWidth" class="form-select form-select-sm"><option :value="58">58mm (maliit na printer)</option><option :value="80">80mm</option></select></div>
            <div class="col-md-8"><label class="form-label small fw-semibold" for="wBFooter">Footer ng resibo</label><input id="wBFooter" v-model.trim="branch.receiptFooter" class="form-control form-control-sm" /></div>
            <div class="col-12"><button class="btn btn-primary btn-sm" :disabled="busy">I-save at tumuloy</button></div>
          </form>

          <!-- CASHIER -->
          <form v-else-if="step.inline === 'cashier'" class="row g-2" @submit.prevent="saveCashier">
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wCUser">Username *</label><input id="wCUser" v-model.trim="cashier.username" class="form-control form-control-sm" autocomplete="off" required /></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wCName">Buong pangalan</label><input id="wCName" v-model.trim="cashier.fullName" class="form-control form-control-sm" /></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wCPass">Password * (min. 8)</label><div class="input-group input-group-sm">
                <input id="wCPass" v-model="cashier.password" :type="showCashPw ? 'text' : 'password'" minlength="8" class="form-control" autocomplete="new-password" required />
                <button class="btn btn-outline-secondary" type="button" :aria-label="showCashPw ? 'Itago ang password' : 'Ipakita ang password'" :aria-pressed="showCashPw" @click="showCashPw = !showCashPw"><i :class="showCashPw ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
              </div></div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wCBranch">Branch *</label>
              <select id="wCBranch" v-model="cashier.branch" class="form-select form-select-sm"><option v-for="b in branches" :key="b._id" :value="b._id">{{ b.code }} — {{ b.name }}</option></select></div>
            <div class="col-12"><button class="btn btn-primary btn-sm" :disabled="busy">Gumawa ng cashier</button></div>
          </form>

          <!-- MABILIS NA PRODUKTO (preset ayon sa uri ng negosyo) -->
          <form v-else-if="step.inline === 'product'" class="row g-2" @submit.prevent="saveProduct">
            <div class="col-12">
              <div class="small fw-semibold mb-1">Uri ng produkto</div>
              <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Preset ng produkto">
                <button v-for="t in (step.preset ? [step.preset] : types)" :key="t" type="button" class="btn" :class="prod.preset === t ? 'btn-primary' : 'btn-outline-secondary'" @click="applyPreset(t)">{{ PRODUCT_PRESETS[t]?.label || businessTypeLabel(t) }}</button>
              </div>
            </div>
            <div class="col-md-7"><label class="form-label small fw-semibold" for="wPName">Pangalan *</label><input id="wPName" v-model.trim="prod.name" class="form-control form-control-sm" :placeholder="PRODUCT_PRESETS[prod.preset]?.rice ? 'hal. Sinandomeng' : 'hal. Sardinas 155g'" required /></div>
            <div class="col-md-5"><label class="form-label small fw-semibold" for="wPCat">Category</label>
              <select id="wPCat" v-model="prod.category" class="form-select form-select-sm"><option value="">—</option><option v-for="c in categories" :key="c._id" :value="c._id">{{ c.name }}</option></select></div>
            <div class="col-6 col-md-4"><label class="form-label small fw-semibold" for="wPPrice">Presyo kada {{ PRODUCT_PRESETS[prod.preset]?.base.label.toLowerCase() }} (₱) *</label><input id="wPPrice" v-model="prod.price" type="number" min="0" step="0.01" class="form-control form-control-sm" required /></div>
            <div class="col-6 col-md-4">
              <label class="form-label small fw-semibold" for="wPReorder">Reorder point <span class="fw-normal text-muted">(optional)</span></label>
              <div class="input-group input-group-sm">
                <input id="wPReorder" v-model="prod.reorder" type="number" min="0" :step="PRODUCT_PRESETS[prod.preset]?.allowFraction ? '0.001' : '1'" class="form-control" placeholder="hal. 10" aria-describedby="wPReorderHelp" />
                <span class="input-group-text">{{ PRODUCT_PRESETS[prod.preset]?.base.label.toLowerCase() }}</span>
              </div>
              <div id="wPReorderHelp" class="form-text">Babala kapag ganito na lang ang natitirang stock. Blangko = walang babala.</div>
            </div>
            <div v-if="features.barcodeScanning" class="col-md-4"><label class="form-label small fw-semibold" for="wPBar">Barcode</label><input id="wPBar" v-model.trim="prod.barcode" class="form-control form-control-sm" /></div>
            <div class="col-12">
              <div class="form-check small"><input id="wPBig" v-model="prod.useBig" class="form-check-input" type="checkbox" /><label class="form-check-label" for="wPBig">May mas malaking unit (sako, case, box…)</label></div>
            </div>
            <template v-if="prod.useBig">
              <div class="col-4 col-md-3"><label class="form-label small fw-semibold" for="wBCode">Code</label><input id="wBCode" v-model.trim="prod.bigCode" class="form-control form-control-sm" /></div>
              <div class="col-8 col-md-3"><label class="form-label small fw-semibold" for="wBLabel">Label</label><input id="wBLabel" v-model.trim="prod.bigLabel" class="form-control form-control-sm" /></div>
              <div class="col-6 col-md-3"><label class="form-label small fw-semibold" for="wBFactor">Laman ({{ PRODUCT_PRESETS[prod.preset]?.base.code }})</label><input id="wBFactor" v-model="prod.bigFactor" type="number" min="1" class="form-control form-control-sm" /></div>
              <div class="col-6 col-md-3"><label class="form-label small fw-semibold" for="wBPrice">Presyo (₱)</label><input id="wBPrice" v-model="prod.bigPrice" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
            </template>
            <div class="col-12 d-flex flex-wrap gap-2 align-items-center">
              <button class="btn btn-primary btn-sm" :disabled="busy">Idagdag ang produkto</button>
              <span class="small text-muted">{{ products.length }} produkto na</span>
              <button v-if="step.done" type="button" class="btn btn-outline-primary btn-sm ms-auto" @click="pick(firstOpen())">Susunod na hakbang <i class="bi bi-arrow-right"></i></button>
            </div>
          </form>

          <!-- OPENING STOCK -->
          <form v-else-if="step.inline === 'stock'" class="row g-2" @submit.prevent="saveStock">
            <div v-if="!products.length" class="col-12 small text-warning">Magdagdag muna ng produkto.</div>
            <div class="col-md-6"><label class="form-label small fw-semibold" for="wSProd">Produkto *</label>
              <select id="wSProd" :value="stock.product" class="form-select form-select-sm" @change="pickStockProduct($event.target.value)"><option v-for="p in products" :key="p._id" :value="p._id">{{ p.name }}</option></select></div>
            <div class="col-6 col-md-2"><label class="form-label small fw-semibold" for="wSQty">Dami *</label><input id="wSQty" v-model="stock.qty" type="number" min="0" step="any" class="form-control form-control-sm" required /></div>
            <div class="col-6 col-md-2"><label class="form-label small fw-semibold" for="wSUnit">Unit</label>
              <select id="wSUnit" v-model="stock.unit" class="form-select form-select-sm"><option v-for="u in stockProduct?.units || []" :key="u.code" :value="u.code">{{ u.label || u.code }}</option></select></div>
            <div class="col-md-2"><label class="form-label small fw-semibold" for="wSCost">Puhunan / unit (₱)</label><input id="wSCost" v-model="stock.unitCost" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
            <div class="col-12 d-flex flex-wrap gap-2">
              <button class="btn btn-primary btn-sm" :disabled="busy || !products.length">Itala ang opening stock</button>
              <button v-if="step.done" type="button" class="btn btn-outline-primary btn-sm ms-auto" @click="pick(firstOpen())">Susunod na hakbang <i class="bi bi-arrow-right"></i></button>
            </div>
          </form>

          <!-- Mga aksyon -->
          <div class="d-flex flex-wrap gap-2 mt-3 pt-3 border-top">
            <button v-if="step.route" class="btn btn-outline-primary btn-sm" @click="goto(step)"><i class="bi bi-box-arrow-up-right me-1"></i>{{ step.cta }}</button>
            <button v-if="!step.required && !step.done" class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="skip(step)">{{ step.skipped ? "Huwag laktawan" : "Laktawan" }}</button>
            <button v-if="step.done || step.skipped" class="btn btn-link btn-sm ms-auto" @click="pick(firstOpen())">Susunod na hindi pa tapos <i class="bi bi-arrow-right"></i></button>
          </div>
        </div></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.step-dot { width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 600; flex-shrink: 0; border: 1px solid currentColor; }
.step-dot.done { background: var(--bs-success); border-color: var(--bs-success); color: #fff; }
.step-dot.skip { opacity: 0.6; }
.step-strip { display: flex; gap: 6px; overflow-x: auto; padding: 2px 2px 8px; }
.step-chip { border: 0; background: transparent; padding: 2px; border-radius: 50%; }
.step-chip .step-dot { width: 30px; height: 30px; color: var(--bs-secondary-color); background: var(--bs-body-bg); }
.step-chip.on .step-dot { color: var(--bs-primary); box-shadow: 0 0 0 3px var(--bs-primary-bg-subtle); border-width: 2px; }
.step-chip .step-dot.done { background: var(--bs-success); border-color: var(--bs-success); color: #fff; }
.step-icon { width: 44px; height: 44px; border-radius: 12px; background: var(--bs-primary-bg-subtle); color: var(--bs-primary); display: flex; align-items: center; justify-content: center; font-size: 1.3rem; flex-shrink: 0; }
</style>
