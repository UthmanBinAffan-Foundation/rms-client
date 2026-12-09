<script setup>
import { ref, reactive, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import AppModal from "../../components/AppModal.vue";

// Customers / Utang — listahan, may utang lang, at aging (admin)
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const isAdmin = auth.can("customers.credit.manage");
const tab = ref(route.query.tab === "aging" && isAdmin ? "aging" : "list");
const f = reactive({ search: "", withBalance: false, status: "active" });
const data = ref({ rows: [], total: 0, receivableC: 0, withBalance: 0 });
const aging = ref(null);
const loading = ref(false);
const error = ref("");
const modal = ref(false);
const form = reactive({ name: "", phone: "", address: "", creditLimit: "", notes: "" });
const formErr = ref("");
const busy = ref(false);

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }) : "—");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    if (tab.value === "aging") {
      aging.value = (await api.get("/customers/aging")).data;
    } else {
      const params = { search: f.search || undefined, withBalance: f.withBalance ? "1" : undefined, status: f.status, sort: f.withBalance ? "balance" : undefined, limit: 100 };
      data.value = (await api.get("/customers", { params })).data;
    }
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
let t;
watch(() => f.search, () => { clearTimeout(t); t = setTimeout(load, 250); });
watch(() => [f.withBalance, f.status], load);
watch(tab, (v) => { router.replace({ query: v === "aging" ? { tab: "aging" } : {} }); load(); });

function openNew() {
  Object.assign(form, { name: f.search, phone: "", address: "", creditLimit: "", notes: "" });
  formErr.value = "";
  modal.value = true;
}
async function save() {
  busy.value = true;
  formErr.value = "";
  try {
    const body = { name: form.name, phone: form.phone, address: form.address, notes: form.notes };
    if (isAdmin) body.creditLimit = form.creditLimit || 0;
    const { data: c } = await api.post("/customers", body);
    router.push(`/customers/${c._id}`);
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-person-lines-fill me-2"></i>Customers / Utang</h5>
      <button class="btn btn-primary btn-sm ms-auto" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Customer</button>
    </div>

    <div class="row g-2 mb-3">
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Kabuuang utang</div><div class="fs-5 fw-bold text-danger">{{ pesoC(data.receivableC) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">May utang</div><div class="fs-5 fw-bold">{{ data.withBalance }} customer</div>
        </div></div>
      </div>
    </div>

    <ul v-if="isAdmin" class="nav nav-tabs mb-3">
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'list' }" @click="tab = 'list'">Listahan</button></li>
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'aging' }" @click="tab = 'aging'">Aging ng utang</button></li>
    </ul>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>

    <div v-if="tab === 'list'" class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="row g-2 mb-2 align-items-center">
          <div class="col-md-5"><input v-model.trim="f.search" class="form-control form-control-sm" placeholder="Hanapin (pangalan o phone)" aria-label="Hanapin ang customer" /></div>
          <div class="col-auto form-check ms-2">
            <input id="wb" v-model="f.withBalance" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="wb">May utang lang</label>
          </div>
          <div v-if="isAdmin" class="col-md-3 ms-auto">
            <select v-model="f.status" class="form-select form-select-sm" aria-label="Status">
              <option value="active">Active</option><option value="archived">Archived</option><option value="all">Lahat</option>
            </select>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead class="small text-muted"><tr><th>Pangalan</th><th>Phone</th><th class="text-end">Utang</th><th class="text-end">Credit limit</th><th>Huling bayad</th></tr></thead>
            <tbody>
              <tr v-if="loading"><td colspan="5" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
              <tr v-else-if="!data.rows.length"><td colspan="5" class="text-center text-muted py-4">Walang customer.</td></tr>
              <tr v-for="c in data.rows" v-else :key="c._id" role="button" @click="router.push(`/customers/${c._id}`)">
                <td class="fw-semibold">{{ c.name }}<span v-if="!c.active" class="badge text-bg-secondary ms-1">Archived</span></td>
                <td class="small">{{ c.phone }}</td>
                <td class="text-end" :class="c.balanceC > 0 ? 'text-danger fw-semibold' : c.balanceC < 0 ? 'text-success' : 'text-muted'">{{ pesoC(c.balanceC) }}</td>
                <td class="text-end small">{{ c.creditLimitC ? pesoC(c.creditLimitC) : "Bawal mag-utang" }}</td>
                <td class="small">{{ fmtDate(c.lastPaymentAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div v-else class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <p class="small text-muted">Edad ng utang na hindi pa bayad. Ang bayad ay ibinabawas sa pinakalumang utang muna.</p>
        <div v-if="loading || !aging" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></div>
        <div v-else class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="text-muted"><tr><th>Customer</th><th class="text-end">0–30 araw</th><th class="text-end">31–60</th><th class="text-end">61–90</th><th class="text-end">90+</th><th class="text-end">Kabuuan</th><th>Pinakalumang utang</th></tr></thead>
            <tbody>
              <tr v-if="!aging.rows.length"><td colspan="7" class="text-center text-muted py-4">Walang utang.</td></tr>
              <tr v-for="r in aging.rows" :key="r._id" role="button" @click="router.push(`/customers/${r._id}`)">
                <td class="fw-semibold">{{ r.name }}</td>
                <td class="text-end">{{ pesoC(r.aging.d0_30) }}</td>
                <td class="text-end">{{ pesoC(r.aging.d31_60) }}</td>
                <td class="text-end" :class="{ 'text-warning-emphasis': r.aging.d61_90 }">{{ pesoC(r.aging.d61_90) }}</td>
                <td class="text-end" :class="{ 'text-danger fw-semibold': r.aging.d90p }">{{ pesoC(r.aging.d90p) }}</td>
                <td class="text-end fw-semibold">{{ pesoC(r.aging.totalC) }}<div v-if="r.aging.advanceC" class="text-success">sobra {{ pesoC(r.aging.advanceC) }}</div></td>
                <td>{{ fmtDate(r.aging.oldestAt) }}</td>
              </tr>
            </tbody>
            <tfoot v-if="aging.rows.length" class="fw-bold">
              <tr><td>Kabuuan</td><td class="text-end">{{ pesoC(aging.totals.d0_30) }}</td><td class="text-end">{{ pesoC(aging.totals.d31_60) }}</td><td class="text-end">{{ pesoC(aging.totals.d61_90) }}</td><td class="text-end">{{ pesoC(aging.totals.d90p) }}</td><td class="text-end">{{ pesoC(aging.totals.totalC) }}</td><td></td></tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>

    <AppModal v-if="modal" title="Bagong Customer" icon="bi-person-plus" @close="modal = false">
      <form id="custForm" @submit.prevent="save">
        <div class="mb-2"><label class="form-label small fw-semibold" for="cName">Pangalan</label><input id="cName" v-model.trim="form.name" class="form-control form-control-sm" /></div>
        <div class="row g-2 mb-2">
          <div class="col-6"><label class="form-label small fw-semibold" for="cPhone">Phone</label><input id="cPhone" v-model.trim="form.phone" class="form-control form-control-sm" /></div>
          <div v-if="isAdmin" class="col-6">
            <label class="form-label small fw-semibold" for="cLimit">Credit limit (₱)</label>
            <input id="cLimit" v-model="form.creditLimit" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0 = bawal mag-utang" />
          </div>
        </div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="cAddr">Address</label><input id="cAddr" v-model.trim="form.address" class="form-control form-control-sm" /></div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="cNotes">Notes</label><input id="cNotes" v-model.trim="form.notes" class="form-control form-control-sm" /></div>
        <div v-if="!isAdmin" class="small text-muted">Ang admin ang magse-set ng credit limit bago makapag-utang.</div>
        <div v-if="formErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ formErr }}</div>
      </form>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = false">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="custForm" :disabled="busy">I-save</button>
      </template>
    </AppModal>
  </div>
</template>
