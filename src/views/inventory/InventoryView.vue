<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { pesoC, pesoMC, fmtM, breakdown, breakdownHint, MOVEMENT_LABELS, ADJUST_REASONS } from "../../utils/qty.js";

// ============================================================================
// Inventory ng napiling branch: stock (may "X sako + Y kg"), halaga (ADMIN),
// low stock, opening stock, adjustment, at stock card.
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const showCost = computed(() => auth.can("products.cost.read"));
const expiryOn = computed(() => !!auth.features.expiryTracking);
const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const limit = 50;
const totalValueC = ref(0);
const totalSalesValueC = ref(0);
const noPriceCount = ref(0);
const lowCount = ref(0);
const loading = ref(false);
const error = ref("");
const filters = reactive({ search: "", category: "", low: false });
const categories = ref([]);
const notice = ref("");

async function load(p = page.value) {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/inventory", { params: { search: filters.search, category: filters.category, low: filters.low ? 1 : undefined, page: p, limit } });
    rows.value = data.rows;
    total.value = data.total;
    page.value = data.page;
    totalValueC.value = data.totalValueC || 0;
    totalSalesValueC.value = data.totalSalesValueC || 0;
    noPriceCount.value = data.noPriceCount || 0;
    lowCount.value = data.lowCount || 0;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
let timer;
watch(() => filters.search, () => { clearTimeout(timer); timer = setTimeout(() => load(1), 300); });
watch(() => [filters.category, filters.low], () => load(1));
const pages = computed(() => Math.max(1, Math.ceil(total.value / limit)));

// ---------------------------------------------------------------------------
// Opening stock / adjustment
// ---------------------------------------------------------------------------
const modal = ref(null); // { mode: "opening" | "adjust", row }
const form = reactive({});
const formErr = ref("");
const busy = ref(false);

const tracks = computed(() => expiryOn.value && !!modal.value?.row.product.trackExpiry);
const modalBatches = ref([]);
function openOpening(row) {
  const big = [...row.product.units].sort((a, b) => b.factorM - a.factorM)[0];
  Object.assign(form, { qty: "", unit: big.code, unitCost: "", lotNo: "", expiryDate: "" });
  formErr.value = "";
  modal.value = { mode: "opening", row };
}
async function openAdjust(row, direction = "OUT", preset = {}) {
  Object.assign(form, { direction, qty: "", unit: row.product.baseUnit.code, reason: direction === "OUT" ? "DAMAGED" : "FOUND", notes: "", lotNo: "", expiryDate: "", batch: "", ...preset });
  formErr.value = "";
  modalBatches.value = [];
  modal.value = { mode: "adjust", row };
  if (expiryOn.value && row.product.trackExpiry) {
    try { modalBatches.value = (await api.get(`/inventory/${row.product._id}/batches`)).data.rows; } catch { /* ok */ }
  }
}
const selUnit = computed(() => modal.value?.row.product.units.find((u) => u.code === form.unit));
// Preview ng epekto sa base unit
const previewM = computed(() => {
  const q = Number(form.qty);
  if (!selUnit.value || !(q > 0)) return null;
  return Math.round(q * selUnit.value.factorM);
});
const afterM = computed(() => {
  if (previewM.value === null || !modal.value) return null;
  const cur = modal.value.row.qtyM;
  if (modal.value.mode === "opening") return cur + previewM.value;
  return form.direction === "IN" ? cur + previewM.value : cur - previewM.value;
});

async function save() {
  busy.value = true;
  formErr.value = "";
  try {
    const { mode, row } = modal.value;
    const batch = tracks.value ? { lotNo: form.lotNo, expiryDate: form.expiryDate } : {};
    if (mode === "opening") await api.post("/inventory/opening", { product: row.product._id, qty: form.qty, unit: form.unit, unitCost: form.unitCost || "0", ...batch });
    else await api.post("/inventory/adjust", {
      product: row.product._id, direction: form.direction, qty: form.qty, unit: form.unit, reason: form.reason, notes: form.notes,
      ...(form.direction === "IN" ? batch : { batch: form.batch || undefined }),
    });
    await loadExpiring();
    notice.value = `Na-update ang stock ng ${row.product.name}.`;
    modal.value = null;
    await load();
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

// ---------------------------------------------------------------------------
// Stock card
// ---------------------------------------------------------------------------
const card = ref(null);
const cardPage = ref(1);
const cardLoading = ref(false);
async function openCard(row, p = 1) {
  cardLoading.value = true;
  try {
    card.value = (await api.get(`/inventory/${row.product._id}/movements`, { params: { page: p } })).data;
    card.value.row = row;
    card.value.batches = expiryOn.value && row.product.trackExpiry ? (await api.get(`/inventory/${row.product._id}/batches`)).data : null;
    cardPage.value = p;
  } catch (e) {
    alert(errMsg(e));
  } finally {
    cardLoading.value = false;
  }
}
const fmtDate = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

// ---------------------------------------------------------------------------
// Expiry: malapit nang mag-expire / expired (kung naka-ON ang feature)
// ---------------------------------------------------------------------------
const exp = ref({ rows: [], expired: 0, days: 30 });
const expiring = ref(false);
async function loadExpiring() {
  if (!expiryOn.value) return;
  try { exp.value = (await api.get("/inventory/expiring")).data; } catch { /* ok */ }
}
const daysText = (n) => (n < 0 ? `Expired ${-n} araw na` : n === 0 ? "Expire ngayon" : `${n} araw pa`);
async function writeOff(b) {
  let row = rows.value.find((r) => r.product._id === b.product);
  if (!row) {
    const c = (await api.get(`/inventory/${b.product}/movements`)).data;
    row = { product: { ...(await api.get(`/products/${b.product}`)).data }, qtyM: c.qtyM };
  }
  expiring.value = false;
  await openAdjust(row, "OUT", { reason: "EXPIRED", batch: b._id, qty: String(b.qtyM / 1000) });
}

onMounted(async () => {
  categories.value = (await api.get("/categories")).data;
  if (route.query.low) filters.low = true;
  await Promise.all([load(1), loadExpiring()]);
  if (route.query.expiring && expiryOn.value) expiring.value = true;
});
// Galing sa notification habang nasa page na ito
watch(() => route.query, (q) => {
  if (q.low) filters.low = true;
  if (q.expiring && expiryOn.value) { loadExpiring(); expiring.value = true; }
});
watch(() => auth.activeBranch?.id, () => { load(1); loadExpiring(); });
watch(expiryOn, (on) => on && loadExpiring()); // features galing sa refreshMe
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-box-seam me-2"></i>Inventory</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <router-link v-if="auth.can('inventory.count')" to="/stock-counts" class="btn btn-outline-primary btn-sm ms-auto"><i class="bi bi-clipboard-check me-1"></i>Stock Count</router-link>
    </div>

    <!-- Halaga ng lahat ng stock sa branch (ADMIN) — hindi apektado ng search at filter -->
    <div v-if="showCost" class="row g-3 mb-3">
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body py-3 text-center">
          <div class="text-muted small mb-1"><i class="bi bi-wallet2 me-1"></i>Total Acquired Value (Puhunan)</div>
          <div class="fw-bold fs-4 text-primary text-break">{{ pesoC(totalValueC) }}</div>
          <div class="text-muted value-hint">Qty × Acquired Cost (lahat ng items)</div>
        </div></div>
      </div>
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body py-3 text-center">
          <div class="text-muted small mb-1"><i class="bi bi-graph-up-arrow me-1"></i>Total Sales Value (Potensyal)</div>
          <div class="fw-bold fs-4 text-success text-break">{{ pesoC(totalSalesValueC) }}</div>
          <div class="text-muted value-hint">Qty × Sales Value (lahat ng items)</div>
          <div v-if="noPriceCount" class="text-danger value-hint">{{ noPriceCount }} item na may stock ang walang presyo, hindi kasama</div>
        </div></div>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div v-if="expiryOn" class="col-6 col-md-3">
        <button class="card border-0 shadow-sm h-100 w-100 text-start" :class="exp.expired ? 'bg-danger-subtle' : ''" @click="expiring = true">
          <div class="card-body py-2">
            <div class="small text-muted">Malapit mag-expire ({{ exp.days }} araw)</div>
            <div class="fs-5 fw-bold" :class="exp.rows.length ? 'text-danger' : ''">{{ exp.rows.length }} <span v-if="exp.expired" class="small fw-normal">· {{ exp.expired }} expired na</span></div>
          </div>
        </button>
      </div>
      <div class="col-6 col-md-3">
        <button class="card border-0 shadow-sm h-100 w-100 text-start" :class="filters.low ? 'bg-warning-subtle' : ''" @click="filters.low = !filters.low">
          <div class="card-body py-2">
            <div class="small text-muted">Low stock</div>
            <div class="fs-5 fw-bold" :class="lowCount ? 'text-danger' : ''">{{ lowCount }} <span class="small fw-normal text-muted">{{ filters.low ? "(naka-filter)" : "" }}</span></div>
          </div>
        </button>
      </div>
    </div>

    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body py-2 d-flex flex-wrap gap-2">
        <div class="input-group input-group-sm" style="max-width: 280px;">
          <span class="input-group-text"><i class="bi bi-search"></i></span>
          <input v-model="filters.search" class="form-control" placeholder="Pangalan, SKU o barcode" aria-label="Hanapin" />
        </div>
        <select v-model="filters.category" class="form-select form-select-sm w-auto" aria-label="Category">
          <option value="">Lahat ng category</option>
          <option v-for="c in categories" :key="c._id" :value="c._id">{{ c.name }}</option>
        </select>
        <div class="form-check form-switch align-self-center mb-0">
          <input id="lowOnly" v-model="filters.low" class="form-check-input" type="checkbox" />
          <label class="form-check-label small" for="lowOnly">Low stock lang</label>
        </div>
        <span class="ms-auto small text-muted align-self-center">{{ total }} produkto</span>
      </div>
    </div>

    <div v-if="notice" class="alert alert-success small py-2 d-flex">{{ notice }}<button class="btn-close ms-auto small" aria-label="Isara" @click="notice = ''"></button></div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr>
            <th>Produkto</th><th class="text-end">Stock</th><th></th>
            <template v-if="showCost"><th class="text-end">Avg cost</th><th class="text-end">Halaga</th></template>
            <th class="text-end">Reorder</th><th></th>
          </tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="7" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="7" class="text-center text-muted py-4">Walang produkto. Magdagdag sa Products &amp; Pricing.</td></tr>
            <tr v-for="r in rows" v-else :key="r.product._id" :class="{ 'table-warning': r.low }">
              <td>
                <div class="fw-semibold">{{ r.product.name }}<i v-if="expiryOn && r.product.trackExpiry" class="bi bi-calendar2-x text-muted ms-1 small" title="May expiry tracking"></i></div>
                <div class="small text-muted">{{ r.product.sku }}</div>
              </td>
              <td class="text-end fw-semibold text-nowrap" :class="{ 'text-danger': r.qtyM < 0 }">{{ fmtM(r.qtyM) }} {{ r.product.baseUnit.code }}</td>
              <td class="small text-muted text-nowrap">{{ breakdownHint(r.qtyM, r.product) }}</td>
              <template v-if="showCost">
                <td class="text-end small">{{ r.avgCostMC ? `${pesoMC(r.avgCostMC)}/${r.product.baseUnit.code}` : "—" }}</td>
                <td class="text-end small">{{ pesoC(r.valueC) }}</td>
              </template>
              <td class="text-end small">
                <span v-if="r.product.reorderPointM">{{ fmtM(r.product.reorderPointM) }}</span><span v-else class="text-muted">—</span>
                <i v-if="r.low" class="bi bi-exclamation-triangle-fill text-danger ms-1" title="Low stock"></i>
              </td>
              <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-secondary me-1" title="Stock card" @click="openCard(r)"><i class="bi bi-list-columns-reverse"></i></button>
                <template v-if="auth.can('inventory.adjust')">
                  <button v-if="!r.hasMovements" class="btn btn-sm btn-primary" @click="openOpening(r)"><i class="bi bi-box-arrow-in-down me-1"></i>Opening</button>
                  <button v-else class="btn btn-sm btn-outline-primary" @click="openAdjust(r)"><i class="bi bi-sliders me-1"></i>Adjust</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pages > 1" class="card-footer bg-white d-flex justify-content-end gap-2 py-2">
        <button class="btn btn-sm btn-outline-secondary" :disabled="page <= 1" @click="load(page - 1)"><i class="bi bi-chevron-left"></i></button>
        <span class="small align-self-center">Page {{ page }} / {{ pages }}</span>
        <button class="btn btn-sm btn-outline-secondary" :disabled="page >= pages" @click="load(page + 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
    </div>

    <!-- Opening / adjust -->
    <AppModal v-if="modal" :title="(modal.mode === 'opening' ? 'Opening Stock — ' : 'Stock Adjustment — ') + modal.row.product.name" icon="bi-box-seam" @close="modal = null">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="small text-muted mb-2">Kasalukuyan: <strong>{{ fmtM(modal.row.qtyM) }} {{ modal.row.product.baseUnit.code }}</strong> sa {{ auth.activeBranch?.name }}</div>

      <div v-if="modal.mode === 'adjust'" class="btn-group btn-group-sm w-100 mb-2" role="group" aria-label="Uri ng adjustment">
        <button class="btn" :class="form.direction === 'OUT' ? 'btn-danger' : 'btn-outline-danger'" @click="form.direction = 'OUT'; form.reason = 'DAMAGED'"><i class="bi bi-dash-lg"></i> Bawas</button>
        <button class="btn" :class="form.direction === 'IN' ? 'btn-success' : 'btn-outline-success'" @click="form.direction = 'IN'; form.reason = 'FOUND'"><i class="bi bi-plus-lg"></i> Dagdag</button>
      </div>

      <div class="row g-2">
        <div class="col-6"><label class="form-label small fw-semibold" for="aQty">Dami *</label><input id="aQty" v-model="form.qty" class="form-control form-control-sm" inputmode="decimal" /></div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="aUnit">Unit</label>
          <select id="aUnit" v-model="form.unit" class="form-select form-select-sm">
            <option v-for="u in modal.row.product.units" :key="u.code" :value="u.code">{{ u.label }}{{ u.factorM !== 1000 ? ` (${fmtM(u.factorM)} ${modal.row.product.baseUnit.code})` : "" }}</option>
          </select>
        </div>
        <template v-if="tracks && (modal.mode === 'opening' || form.direction === 'IN')">
          <div class="col-6"><label class="form-label small fw-semibold" for="aLot">Lot / batch no.</label><input id="aLot" v-model.trim="form.lotNo" class="form-control form-control-sm" maxlength="40" /></div>
          <div class="col-6"><label class="form-label small fw-semibold" for="aExp">Expiry date</label><input id="aExp" v-model="form.expiryDate" type="date" class="form-control form-control-sm" /></div>
        </template>
        <div v-if="tracks && modal.mode === 'adjust' && form.direction === 'OUT' && modalBatches.length" class="col-12">
          <label class="form-label small fw-semibold" for="aBatch">Kunin sa batch</label>
          <select id="aBatch" v-model="form.batch" class="form-select form-select-sm">
            <option value="">Awtomatiko (walang petsa muna, tapos pinakamalapit mag-expire)</option>
            <option v-for="b in modalBatches" :key="b._id" :value="b._id">Lot {{ b.lotNo || "—" }} · exp {{ isoDay(b.expiryDate) || "—" }} · {{ fmtM(b.qtyM) }} {{ modal.row.product.baseUnit.code }}</option>
          </select>
        </div>
        <div v-if="modal.mode === 'opening'" class="col-12">
          <label class="form-label small fw-semibold" for="aCost">Puhunan kada {{ selUnit?.label || form.unit }} (₱)</label>
          <input id="aCost" v-model="form.unitCost" class="form-control form-control-sm" inputmode="decimal" placeholder="0" />
          <div class="form-text">Para sa halaga ng stock at estimate ng tubo. Hindi ito nakikita ng cashier.</div>
        </div>
        <template v-else>
          <div class="col-12">
            <label class="form-label small fw-semibold" for="aReason">Dahilan *</label>
            <select id="aReason" v-model="form.reason" class="form-select form-select-sm">
              <option v-for="(lbl, k) in ADJUST_REASONS" :key="k" :value="k">{{ lbl }}</option>
            </select>
          </div>
          <div v-if="showCost" class="col-12 form-text mt-1">Dami lang ang binabago rito. Mali ang puhunan? Itama sa Products &amp; Pricing → I-edit.</div>
          <div class="col-12"><label class="form-label small fw-semibold" for="aNotes">Paliwanag{{ form.reason === "OTHER" ? " *" : "" }}</label><input id="aNotes" v-model="form.notes" class="form-control form-control-sm" maxlength="250" /></div>
        </template>
      </div>
      <div v-if="afterM !== null" class="alert alert-light border small py-2 mt-2 mb-0">
        {{ modal.mode === "opening" || form.direction === "IN" ? "+" : "−" }}{{ fmtM(previewM) }} {{ modal.row.product.baseUnit.code }} →
        <strong :class="{ 'text-danger': afterM < 0 }">{{ fmtM(afterM) }} {{ modal.row.product.baseUnit.code }}</strong>
        <span v-if="breakdownHint(afterM, modal.row.product)" class="text-muted"> ({{ breakdownHint(afterM, modal.row.product) }})</span>
      </div>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="modal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy || !form.qty" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>

    <!-- Stock card -->
    <AppModal v-if="card" :title="`Stock Card — ${card.product.name}`" icon="bi-list-columns-reverse" size="modal-xl" @close="card = null">
      <div class="d-flex flex-wrap gap-3 small mb-2">
        <div>Stock: <strong>{{ fmtM(card.qtyM) }} {{ card.product.baseUnit.code }}</strong> <span v-if="breakdownHint(card.qtyM, card.product)" class="text-muted">({{ breakdownHint(card.qtyM, card.product) }})</span></div>
        <div v-if="showCost">Avg cost: <strong>{{ pesoMC(card.avgCostMC) }}/{{ card.product.baseUnit.code }}</strong> · Halaga: <strong>{{ pesoC(card.valueC) }}</strong></div>
      </div>
      <div v-if="card.batches" class="mb-3">
        <div class="small fw-semibold mb-1"><i class="bi bi-calendar2-x me-1"></i>Mga batch</div>
        <div class="d-flex flex-wrap gap-2 small">
          <span v-for="b in card.batches.rows" :key="b._id" class="badge border" :class="b.daysLeft !== null && b.daysLeft < 0 ? 'text-bg-danger' : b.daysLeft !== null && b.daysLeft <= exp.days ? 'text-bg-warning' : 'text-bg-light'">
            Lot {{ b.lotNo || "—" }} · exp {{ isoDay(b.expiryDate) || "—" }} · {{ fmtM(b.qtyM) }}
          </span>
          <span v-if="card.batches.untrackedM" class="badge text-bg-light border">Walang petsa · {{ fmtM(card.batches.untrackedM) }}</span>
          <span v-if="!card.batches.rows.length && !card.batches.untrackedM" class="text-muted">Wala</span>
        </div>
      </div>
      <div class="table-responsive">
        <table class="table table-sm align-middle small mb-0">
          <thead><tr><th>Petsa</th><th>Uri</th><th class="text-end">Galaw</th><th class="text-end">Bago</th><th class="text-end">Pagkatapos</th><th v-if="showCost" class="text-end">Cost/{{ card.product.baseUnit.code }}</th><th>Dahilan</th><th>Sino</th></tr></thead>
          <tbody>
            <tr v-if="!card.rows.length"><td colspan="8" class="text-center text-muted py-3">Wala pang galaw.</td></tr>
            <tr v-for="m in card.rows" :key="m._id">
              <td class="text-nowrap">{{ fmtDate(m.createdAt) }}</td>
              <td>{{ MOVEMENT_LABELS[m.type] || m.type }}</td>
              <td class="text-end fw-semibold text-nowrap" :class="m.deltaM < 0 ? 'text-danger' : 'text-success'">
                {{ m.deltaM > 0 ? "+" : "" }}{{ fmtM(m.deltaM) }}
                <div v-if="m.enteredUnit && m.enteredUnit !== card.product.baseUnit.code" class="fw-normal text-muted">({{ fmtM(m.enteredQtyM) }} {{ m.enteredUnit }})</div>
              </td>
              <td class="text-end">{{ fmtM(m.beforeM) }}</td>
              <td class="text-end">{{ fmtM(m.afterM) }}</td>
              <td v-if="showCost" class="text-end">{{ m.unitCostMC ? pesoMC(m.unitCostMC) : "—" }}</td>
              <td>{{ m.reason }}</td>
              <td>{{ m.createdByName }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="card.total > card.limit" class="d-flex justify-content-end gap-2 mt-2">
        <button class="btn btn-sm btn-outline-secondary" :disabled="cardPage <= 1 || cardLoading" @click="openCard(card.row, cardPage - 1)"><i class="bi bi-chevron-left"></i></button>
        <span class="small align-self-center">Page {{ cardPage }} / {{ Math.ceil(card.total / card.limit) }}</span>
        <button class="btn btn-sm btn-outline-secondary" :disabled="cardPage * card.limit >= card.total || cardLoading" @click="openCard(card.row, cardPage + 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
    </AppModal>

    <!-- Malapit mag-expire -->
    <AppModal v-if="expiring" :title="`Malapit mag-expire — ${auth.activeBranch?.name}`" icon="bi-calendar2-x" size="modal-lg" @close="expiring = false">
      <div class="small text-muted mb-2">Mga batch na expired na o mag-e-expire sa loob ng {{ exp.days }} araw (palitan sa Settings).</div>
      <div class="table-responsive">
        <table class="table table-sm align-middle small mb-0">
          <thead><tr><th>Produkto</th><th>Lot</th><th>Expiry</th><th class="text-end">Natitira</th><th></th></tr></thead>
          <tbody>
            <tr v-if="!exp.rows.length"><td colspan="5" class="text-center text-muted py-3">Walang malapit mag-expire. 👍</td></tr>
            <tr v-for="b in exp.rows" :key="b._id" :class="{ 'table-danger': b.expired }">
              <td class="fw-semibold">{{ b.productName }}</td>
              <td>{{ b.lotNo || "—" }}</td>
              <td class="text-nowrap">{{ isoDay(b.expiryDate) }}<div :class="b.expired ? 'text-danger fw-semibold' : 'text-muted'">{{ daysText(b.daysLeft) }}</div></td>
              <td class="text-end text-nowrap">{{ fmtM(b.qtyM) }} {{ b.baseUnit }}</td>
              <td class="text-end"><button v-if="auth.can('inventory.adjust')" class="btn btn-sm btn-outline-danger" @click="writeOff(b)">I-write off</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.value-hint { font-size: 0.7rem; }
</style>
