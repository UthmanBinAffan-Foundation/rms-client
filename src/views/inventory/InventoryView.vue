<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { pesoC, pesoMC, fmtM, breakdown, breakdownHint, MOVEMENT_LABELS, ADJUST_REASONS } from "../../utils/qty.js";

// ============================================================================
// Inventory ng napiling branch: stock (may "X sako + Y kg"), halaga (ADMIN),
// low stock, opening stock, adjustment, at stock card.
// ============================================================================

const auth = useAuthStore();
const showCost = computed(() => auth.can("products.cost.read"));
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const limit = 50;
const totalValueC = ref(0);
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

function openOpening(row) {
  const big = [...row.product.units].sort((a, b) => b.factorM - a.factorM)[0];
  Object.assign(form, { qty: "", unit: big.code, unitCost: "" });
  formErr.value = "";
  modal.value = { mode: "opening", row };
}
function openAdjust(row, direction = "OUT") {
  Object.assign(form, { direction, qty: "", unit: row.product.baseUnit.code, reason: direction === "OUT" ? "DAMAGED" : "FOUND", notes: "" });
  formErr.value = "";
  modal.value = { mode: "adjust", row };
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
    if (mode === "opening") await api.post("/inventory/opening", { product: row.product._id, qty: form.qty, unit: form.unit, unitCost: form.unitCost || "0" });
    else await api.post("/inventory/adjust", { product: row.product._id, direction: form.direction, qty: form.qty, unit: form.unit, reason: form.reason, notes: form.notes });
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
    cardPage.value = p;
  } catch (e) {
    alert(errMsg(e));
  } finally {
    cardLoading.value = false;
  }
}
const fmtDate = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

onMounted(async () => {
  categories.value = (await api.get("/categories")).data;
  await load(1);
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-box-seam me-2"></i>Inventory</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <router-link v-if="auth.can('inventory.count')" to="/stock-counts" class="btn btn-outline-primary btn-sm ms-auto"><i class="bi bi-clipboard-check me-1"></i>Stock Count</router-link>
    </div>

    <div class="row g-3 mb-3">
      <div v-if="showCost" class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <div class="small text-muted">Halaga ng stock (avg cost)</div>
          <div class="fs-5 fw-bold">{{ pesoC(totalValueC) }}</div>
        </div></div>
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
                <div class="fw-semibold">{{ r.product.name }}</div>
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
  </div>
</template>
