<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import ProductPicker from "../../components/ProductPicker.vue";
import { fmtM } from "../../utils/qty.js";

// ============================================================================
// Inter-branch transfer (ADMIN): Hiniling → Naipadala → Natanggap
//   Ipadala  = bawas na ang stock sa pinanggalingan
//   Tanggapin = dagdag sa patutunguhan (pwedeng may kulang na dumating, may paliwanag)
// ============================================================================
const auth = useAuthStore();
const route = useRoute();
const STATUS = {
  REQUESTED: ["Hiniling", "text-bg-warning"],
  DISPATCHED: ["Nasa biyahe", "text-bg-primary"],
  RECEIVED: ["Natanggap", "text-bg-success"],
  CANCELLED: ["Kinansela", "text-bg-secondary"],
};
const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "");
const branches = computed(() => auth.branches || []);
const here = computed(() => auth.activeBranch?.id);

const rows = ref([]);
const total = ref(0);
const loading = ref(false);
const error = ref("");
const filter = reactive({ direction: "", status: "" });

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/transfers", { params: { direction: filter.direction || undefined, status: filter.status || undefined, limit: 50 } });
    rows.value = data.rows;
    total.value = data.total;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(filter, load);

// ------------------------------------------------------------ bagong request
const creating = ref(false);
const form = reactive({ fromBranch: "", toBranch: "", notes: "", lines: [] });
const formErr = ref("");
const busy = ref(false);
function openCreate() {
  const other = branches.value.find((b) => b.id !== here.value);
  Object.assign(form, { fromBranch: here.value, toBranch: other?.id || "", notes: "", lines: [] });
  formErr.value = "";
  creating.value = true;
}
function addProduct(p) {
  if (form.lines.some((l) => l.product === p._id)) return;
  const big = [...p.units].sort((a, b) => b.factorM - a.factorM)[0];
  form.lines.push({ product: p._id, name: p.name, units: p.units, unit: big?.code || p.baseUnit.code, qty: "" });
}
function swap() {
  [form.fromBranch, form.toBranch] = [form.toBranch, form.fromBranch];
}
async function create() {
  busy.value = true;
  formErr.value = "";
  try {
    const { data } = await api.post("/transfers", {
      fromBranch: form.fromBranch, toBranch: form.toBranch, notes: form.notes,
      lines: form.lines.map((l) => ({ product: l.product, unit: l.unit, qty: l.qty })),
    });
    creating.value = false;
    await load();
    openDetail(data._id);
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

// ------------------------------------------------------------ detalye
const detail = ref(null);
const dErr = ref("");
const recv = reactive({ lines: [], notes: "" });
const cancelReason = ref("");
const cancelling = ref(false);
async function openDetail(id) {
  dErr.value = "";
  cancelling.value = false;
  cancelReason.value = "";
  const { data } = await api.get(`/transfers/${id}`);
  detail.value = data;
  recv.lines = data.lines.map((l) => String(l.qtyM / 1000));
  recv.notes = "";
}
const shortage = computed(() => detail.value?.lines.some((l, i) => Number(recv.lines[i]) < l.qtyM / 1000));
async function act(kind) {
  busy.value = true;
  dErr.value = "";
  try {
    const id = detail.value._id;
    if (kind === "dispatch") await api.post(`/transfers/${id}/dispatch`);
    if (kind === "receive") await api.post(`/transfers/${id}/receive`, { lines: recv.lines.map((q) => ({ qty: q })), notes: recv.notes });
    if (kind === "cancel") await api.post(`/transfers/${id}/cancel`, { reason: cancelReason.value });
    await openDetail(id);
    await load();
  } catch (e) {
    dErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
const qtyText = (l, m = l.qtyM) => `${fmtM(m)} ${l.unitLabel || l.unitCode}`;

// Mula sa notification: ?direction=in&status=DISPATCHED
const fromQuery = (q) => {
  if (q.direction !== undefined) filter.direction = String(q.direction);
  if (q.status !== undefined) filter.status = String(q.status);
};
onMounted(async () => {
  fromQuery(route.query);
  await load();
  if (route.query.open) openDetail(route.query.open);
});
watch(() => route.query, fromQuery);
watch(() => auth.activeBranch?.id, load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-arrow-left-right me-2"></i>Transfer ng Stock</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <button class="btn btn-primary btn-sm ms-auto" :disabled="branches.length < 2" @click="openCreate"><i class="bi bi-plus-lg me-1"></i>Bagong Transfer</button>
    </div>
    <div v-if="branches.length < 2" class="alert alert-info small py-2">Kailangan ng kahit dalawang branch para makapag-transfer. Magdagdag sa <router-link to="/branches">Branches</router-link>.</div>
    <div class="d-flex flex-wrap gap-2 mb-2">
      <select v-model="filter.direction" class="form-select form-select-sm w-auto" aria-label="Direksyon">
        <option value="">Papasok at palabas</option><option value="in">Papasok dito</option><option value="out">Palabas dito</option>
      </select>
      <select v-model="filter.status" class="form-select form-select-sm w-auto" aria-label="Status">
        <option value="">Lahat ng status</option>
        <option v-for="(v, k) in STATUS" :key="k" :value="k">{{ v[0] }}</option>
      </select>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>No.</th><th>Mula</th><th>Papunta</th><th>Status</th><th class="text-center">Linya</th><th>Petsa</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="7" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="7" class="text-center text-muted py-4">Wala pang transfer.</td></tr>
            <tr v-for="r in rows" v-else :key="r._id">
              <td class="fw-semibold text-nowrap">{{ r.transferNo }}<div v-if="r.hasShortage" class="small text-danger"><i class="bi bi-exclamation-triangle me-1"></i>May kulang</div></td>
              <td class="small"><span :class="{ 'fw-semibold': r.fromBranch === here }">{{ r.fromBranchName }}</span></td>
              <td class="small"><span :class="{ 'fw-semibold': r.toBranch === here }">{{ r.toBranchName }}</span></td>
              <td><span class="badge" :class="STATUS[r.status][1]">{{ STATUS[r.status][0] }}</span></td>
              <td class="text-center">{{ r.lines.length }}</td>
              <td class="small text-nowrap">{{ fmtDate(r.createdAt) }}<div class="text-muted">{{ r.requestedByName }}</div></td>
              <td class="text-end"><button class="btn btn-sm btn-outline-primary" @click="openDetail(r._id)">Buksan</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Bagong transfer -->
    <AppModal v-if="creating" title="Bagong Transfer" icon="bi-arrow-left-right" size="modal-lg" @close="creating = false">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="row g-2 align-items-end mb-2">
        <div class="col"><label class="form-label small fw-semibold" for="tFrom">Mula sa branch</label>
          <select id="tFrom" v-model="form.fromBranch" class="form-select form-select-sm"><option v-for="b in branches" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option></select></div>
        <div class="col-auto"><button type="button" class="btn btn-sm btn-outline-secondary" aria-label="Pagpalitin" @click="swap"><i class="bi bi-arrow-left-right"></i></button></div>
        <div class="col"><label class="form-label small fw-semibold" for="tTo">Papunta sa branch</label>
          <select id="tTo" v-model="form.toBranch" class="form-select form-select-sm"><option v-for="b in branches" :key="b.id" :value="b.id" :disabled="b.id === form.fromBranch">{{ b.code }} — {{ b.name }}</option></select></div>
      </div>
      <ProductPicker class="mb-2" @select="addProduct" />
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-2">
          <thead><tr><th>Produkto</th><th style="width: 110px">Dami</th><th style="width: 140px">Unit</th><th></th></tr></thead>
          <tbody>
            <tr v-if="!form.lines.length"><td colspan="4" class="text-center text-muted small py-3">Maghanap ng produkto sa itaas.</td></tr>
            <tr v-for="(l, i) in form.lines" :key="l.product">
              <td class="small fw-semibold">{{ l.name }}</td>
              <td><input v-model="l.qty" type="number" min="0" step="any" class="form-control form-control-sm" :aria-label="`Dami ng ${l.name}`" /></td>
              <td><select v-model="l.unit" class="form-select form-select-sm" :aria-label="`Unit ng ${l.name}`"><option v-for="u in l.units" :key="u.code" :value="u.code">{{ u.label || u.code }}</option></select></td>
              <td class="text-end"><button class="btn btn-sm btn-link text-danger" :aria-label="`Alisin ang ${l.name}`" @click="form.lines.splice(i, 1)"><i class="bi bi-x-lg"></i></button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <label class="form-label small fw-semibold" for="tNotes">Notes</label>
      <input id="tNotes" v-model="form.notes" class="form-control form-control-sm" maxlength="300" placeholder="hal. Pandagdag sa display ng Palengke" />
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="creating = false">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy || !form.lines.length || !form.toBranch" @click="create">I-save ang request</button>
      </template>
    </AppModal>

    <!-- Detalye -->
    <AppModal v-if="detail" :title="`Transfer ${detail.transferNo}`" icon="bi-arrow-left-right" size="modal-lg" @close="detail = null">
      <div v-if="dErr" class="alert alert-danger py-2 small">{{ dErr }}</div>
      <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span class="badge" :class="STATUS[detail.status][1]">{{ STATUS[detail.status][0] }}</span>
        <span class="fw-semibold">{{ detail.fromBranchName }}</span><i class="bi bi-arrow-right"></i><span class="fw-semibold">{{ detail.toBranchName }}</span>
      </div>
      <div class="small text-muted mb-2">
        <div>Hiniling: {{ fmtDate(detail.createdAt) }} · {{ detail.requestedByName }}<span v-if="detail.notes"> · {{ detail.notes }}</span></div>
        <div v-if="detail.dispatchedAt">Naipadala: {{ fmtDate(detail.dispatchedAt) }} · {{ detail.dispatchedByName }}</div>
        <div v-if="detail.receivedAt">Natanggap: {{ fmtDate(detail.receivedAt) }} · {{ detail.receivedByName }}<span v-if="detail.receiveNotes"> · {{ detail.receiveNotes }}</span></div>
        <div v-if="detail.cancelledAt" class="text-danger">Kinansela: {{ fmtDate(detail.cancelledAt) }} · {{ detail.cancelledByName }} · {{ detail.cancelReason }}</div>
      </div>
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-2">
          <thead><tr><th>Produkto</th><th class="text-end">Ipinadala</th><th v-if="detail.status === 'DISPATCHED'" style="width: 130px">Dumating</th><th v-if="detail.status === 'RECEIVED'" class="text-end">Dumating</th></tr></thead>
          <tbody>
            <tr v-for="(l, i) in detail.lines" :key="i">
              <td class="small fw-semibold">{{ l.name }}
                <div v-for="(b, j) in l.batches" :key="j" class="small text-muted fw-normal">Lot {{ b.lotNo || "—" }}<span v-if="b.expiryDate"> · exp {{ new Date(b.expiryDate).toISOString().slice(0, 10) }}</span> · {{ fmtM(b.qtyM) }} {{ l.baseUnit }}</div>
              </td>
              <td class="text-end text-nowrap">{{ qtyText(l) }}</td>
              <td v-if="detail.status === 'DISPATCHED'"><div class="input-group input-group-sm"><input v-model="recv.lines[i]" type="number" min="0" step="any" class="form-control" :aria-label="`Dumating na ${l.name}`" /><span class="input-group-text">{{ l.unitCode }}</span></div></td>
              <td v-if="detail.status === 'RECEIVED'" class="text-end text-nowrap" :class="{ 'text-danger fw-semibold': l.receivedBaseM < l.baseQtyM }">{{ qtyText(l, Math.round((l.receivedBaseM * 1000) / l.factorM)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <template v-if="detail.status === 'DISPATCHED'">
        <label class="form-label small fw-semibold" for="rNotes">Notes sa pagtanggap <span v-if="shortage" class="text-danger">* (may kulang)</span></label>
        <input id="rNotes" v-model="recv.notes" class="form-control form-control-sm" maxlength="300" :placeholder="shortage ? 'Bakit kulang? hal. 2 lata yupi' : 'Opsyonal'" />
      </template>
      <div v-if="cancelling" class="mt-2">
        <label class="form-label small fw-semibold" for="cReason">Dahilan ng pag-cancel *</label>
        <input id="cReason" v-model="cancelReason" class="form-control form-control-sm" maxlength="300" />
        <div v-if="detail.status === 'DISPATCHED'" class="small text-muted mt-1">Ibabalik ang stock sa {{ detail.fromBranchName }}.</div>
      </div>
      <template #footer>
        <template v-if="['REQUESTED', 'DISPATCHED'].includes(detail.status)">
          <button v-if="!cancelling" class="btn btn-outline-danger btn-sm me-auto" @click="cancelling = true">Kanselahin</button>
          <button v-else class="btn btn-danger btn-sm me-auto" :disabled="busy || cancelReason.trim().length < 3" @click="act('cancel')">Kumpirmahin ang cancel</button>
        </template>
        <button class="btn btn-secondary btn-sm" @click="detail = null">Isara</button>
        <button v-if="detail.status === 'REQUESTED'" class="btn btn-primary btn-sm" :disabled="busy" @click="act('dispatch')"><i class="bi bi-truck me-1"></i>Ipadala (bawas sa {{ detail.fromBranchName }})</button>
        <button v-if="detail.status === 'DISPATCHED'" class="btn btn-success btn-sm" :disabled="busy" @click="act('receive')"><i class="bi bi-box-arrow-in-down me-1"></i>Tanggapin sa {{ detail.toBranchName }}</button>
      </template>
    </AppModal>
  </div>
</template>
