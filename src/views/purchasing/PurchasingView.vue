<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { pesoC } from "../../utils/qty.js";
import { DOC_STATUS_BADGE as STATUS_BADGE } from "../../utils/labels.js";

// ============================================================================
// Purchasing (ADMIN): Goods Receipts · Purchase Orders · Returns · Suppliers.
// Ang GR/PO/Return ay kada branch (napiling branch sa itaas).
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const TABS = [
  { key: "gr", label: "Goods Receipts", icon: "bi-box-arrow-in-down", api: "/goods-receipts", no: "grNo" },
  { key: "po", label: "Purchase Orders", icon: "bi-file-earmark-text", api: "/purchase-orders", no: "poNo" },
  { key: "sr", label: "Returns sa Supplier", icon: "bi-arrow-return-left", api: "/supplier-returns", no: "returnNo" },
  { key: "suppliers", label: "Suppliers", icon: "bi-truck" },
];
const tab = computed(() => TABS.find((x) => x.key === route.query.tab) || TABS[0]);
const setTab = (k) => router.replace({ query: { tab: k } });

const STATUS_OPTIONS = {
  gr: ["DRAFT", "POSTED", "CANCELLED"],
  po: ["DRAFT", "ORDERED", "PARTIAL", "RECEIVED", "CLOSED", "CANCELLED"],
  sr: ["DRAFT", "POSTED", "CANCELLED"],
};

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const loading = ref(false);
const error = ref("");
const filters = reactive({ q: "", status: "", supplier: "" });
const suppliers = ref([]);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }) : "");

async function loadSuppliers() {
  suppliers.value = (await api.get("/suppliers", { params: { all: 1 } })).data;
}

async function load(p = 1) {
  error.value = "";
  if (tab.value.key === "suppliers") return loadSuppliers();
  loading.value = true;
  try {
    const { data } = await api.get(tab.value.api, { params: { ...filters, page: p, limit: 30 } });
    rows.value = data.rows;
    total.value = data.total;
    page.value = data.page;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
let timer;
watch(() => filters.q, () => { clearTimeout(timer); timer = setTimeout(() => load(1), 300); });
watch(() => [filters.status, filters.supplier], () => load(1));
watch(() => tab.value.key, () => { filters.status = ""; rows.value = []; load(1); });
const pages = computed(() => Math.max(1, Math.ceil(total.value / 30)));

// ------------------------------- Suppliers --------------------------------
const sModal = ref(null);
const sForm = reactive({});
const sErr = ref("");
const busy = ref(false);
function openSupplier(s = null) {
  Object.assign(sForm, s
    ? { name: s.name, contactPerson: s.contactPerson, phone: s.phone, email: s.email, address: s.address, termsDays: s.termsDays, notes: s.notes }
    : { name: "", contactPerson: "", phone: "", email: "", address: "", termsDays: 0, notes: "" });
  sErr.value = "";
  sModal.value = { id: s?._id || null, supplier: s };
}
async function saveSupplier() {
  busy.value = true;
  sErr.value = "";
  try {
    if (sModal.value.id) await api.patch(`/suppliers/${sModal.value.id}`, sForm);
    else await api.post("/suppliers", sForm);
    sModal.value = null;
    await loadSuppliers();
  } catch (e) {
    sErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
async function toggleSupplier(s) {
  try {
    await api.patch(`/suppliers/${s._id}`, { active: !s.active });
    await loadSuppliers();
  } catch (e) {
    alert(errMsg(e));
  }
}

onMounted(async () => {
  await loadSuppliers();
  if (tab.value.key !== "suppliers") await load(1);
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-bag-check me-2"></i>Purchasing</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <div class="ms-auto d-flex gap-2">
        <router-link v-if="tab.key !== 'suppliers'" :to="`/purchasing/${tab.key}/new`" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i>{{ { gr: "Bagong Goods Receipt", po: "Bagong PO", sr: "Bagong Return" }[tab.key] }}
        </router-link>
        <button v-else class="btn btn-primary btn-sm" @click="openSupplier()"><i class="bi bi-plus-lg me-1"></i>Bagong Supplier</button>
      </div>
    </div>

    <ul class="nav nav-tabs mb-3">
      <li v-for="x in TABS" :key="x.key" class="nav-item">
        <button class="nav-link" :class="{ active: tab.key === x.key }" @click="setTab(x.key)"><i :class="['bi', x.icon, 'me-1']"></i>{{ x.label }}</button>
      </li>
    </ul>

    <div v-if="error" class="alert alert-danger small">{{ error }}</div>

    <!-- Suppliers -->
    <div v-if="tab.key === 'suppliers'" class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Supplier</th><th>Contact</th><th class="text-center">Terms</th><th class="text-end">Nabili (posted)</th><th>Huling delivery</th><th></th></tr></thead>
          <tbody>
            <tr v-if="!suppliers.length"><td colspan="6" class="text-center text-muted py-4">Wala pang supplier.</td></tr>
            <tr v-for="s in suppliers" :key="s._id" :class="{ 'opacity-50': !s.active }">
              <td class="fw-semibold">{{ s.name }}<div class="small text-muted fw-normal">{{ s.address }}</div></td>
              <td class="small">{{ s.contactPerson }}<div class="text-muted">{{ s.phone }}</div></td>
              <td class="text-center small">{{ s.termsDays ? `${s.termsDays} araw` : "COD" }}</td>
              <td class="text-end small">{{ pesoC(s.purchasedC) }}<div class="text-muted">{{ s.receipts }} delivery</div></td>
              <td class="small">{{ fmtDate(s.lastReceivedAt) }}</td>
              <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-primary me-1" title="I-edit" @click="openSupplier(s)"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm" :class="s.active ? 'btn-outline-danger' : 'btn-outline-success'" @click="toggleSupplier(s)">{{ s.active ? "Archive" : "Restore" }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- GR / PO / Returns -->
    <template v-else>
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2 d-flex flex-wrap gap-2">
          <div class="input-group input-group-sm" style="max-width: 260px;">
            <span class="input-group-text"><i class="bi bi-search"></i></span>
            <input v-model="filters.q" class="form-control" placeholder="Numero, supplier o invoice" aria-label="Hanapin" />
          </div>
          <select v-model="filters.status" class="form-select form-select-sm w-auto" aria-label="Status">
            <option value="">Lahat ng status</option>
            <option v-for="s in STATUS_OPTIONS[tab.key]" :key="s" :value="s">{{ s }}</option>
          </select>
          <select v-model="filters.supplier" class="form-select form-select-sm w-auto text-truncate" style="max-width: min(260px, 100%)" aria-label="Supplier">
            <option value="">Lahat ng supplier</option>
            <option v-for="s in suppliers" :key="s._id" :value="s._id">{{ s.name }}</option>
          </select>
          <span class="ms-auto small text-muted align-self-center">{{ total }} record</span>
        </div>
      </div>
      <div class="card border-0 shadow-sm">
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead><tr>
              <th>No.</th><th>Supplier</th>
              <th v-if="tab.key === 'gr'">Invoice / PO</th><th v-if="tab.key === 'po'">Inaasahan</th><th v-if="tab.key === 'sr'">GR / Dahilan</th>
              <th>Petsa</th><th>Status</th><th class="text-end">Halaga</th>
            </tr></thead>
            <tbody>
              <tr v-if="loading"><td colspan="6" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
              <tr v-else-if="!rows.length"><td colspan="6" class="text-center text-muted py-4">Wala pang record.</td></tr>
              <tr v-for="d in rows" v-else :key="d._id" role="button" @click="router.push(`/purchasing/${tab.key}/${d._id}`)">
                <td class="fw-semibold">{{ d[tab.no] }}</td>
                <td>{{ d.supplierName }}</td>
                <td v-if="tab.key === 'gr'" class="small">{{ d.invoiceRef }}<div v-if="d.poNo" class="text-muted">{{ d.poNo }}</div></td>
                <td v-if="tab.key === 'po'" class="small">{{ fmtDate(d.expectedDate) }}</td>
                <td v-if="tab.key === 'sr'" class="small">{{ d.grNo }}<div class="text-muted text-truncate" style="max-width: 220px;">{{ d.reason }}</div></td>
                <td class="small">{{ fmtDate(d.receivedDate || d.postedAt || d.createdAt) }}</td>
                <td><span class="badge" :class="STATUS_BADGE[d.status]">{{ d.status }}</span></td>
                <td class="text-end">{{ pesoC(d.totalC) }}</td>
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
    </template>

    <AppModal v-if="sModal" :title="sModal.id ? 'I-edit ang Supplier' : 'Bagong Supplier'" icon="bi-truck" @close="sModal = null">
      <div v-if="sErr" class="alert alert-danger py-2 small">{{ sErr }}</div>
      <div class="row g-2">
        <div class="col-12"><label class="form-label small fw-semibold" for="sName">Pangalan *</label><input id="sName" v-model="sForm.name" class="form-control form-control-sm" maxlength="120" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="sCp">Contact person</label><input id="sCp" v-model="sForm.contactPerson" class="form-control form-control-sm" maxlength="80" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="sPh">Phone</label><input id="sPh" v-model="sForm.phone" class="form-control form-control-sm" maxlength="30" /></div>
        <div class="col-8"><label class="form-label small fw-semibold" for="sEm">Email</label><input id="sEm" v-model="sForm.email" class="form-control form-control-sm" maxlength="120" /></div>
        <div class="col-4"><label class="form-label small fw-semibold" for="sTerms">Terms (araw)</label><input id="sTerms" v-model.number="sForm.termsDays" type="number" min="0" max="365" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label small fw-semibold" for="sAddr">Address</label><input id="sAddr" v-model="sForm.address" class="form-control form-control-sm" maxlength="200" /></div>
        <div class="col-12"><label class="form-label small fw-semibold" for="sNotes">Notes</label><input id="sNotes" v-model="sForm.notes" class="form-control form-control-sm" maxlength="300" /></div>
      </div>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="sModal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="saveSupplier"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>
  </div>
</template>
