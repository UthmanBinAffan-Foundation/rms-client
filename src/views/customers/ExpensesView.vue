<script setup>
import { ref, reactive, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { PAYMENT_LABELS, EXPENSE_METHODS } from "../../utils/labels.js";
import AppModal from "../../components/AppModal.vue";
import CashDrawerButton from "../../components/CashDrawerButton.vue";

// Expenses — kada branch. "Galing sa drawer" → bawas sa expected cash ng shift.
// CASHIER (kapag pinayagan sa Settings): cash mula sa sariling shift, ngayong araw, sariling tala lang.
const auth = useAuthStore();
const admin = auth.can("expenses.manage");
const today = businessDay();
const monthStart = `${today.slice(0, 8)}01`;
const f = reactive({ from: monthStart, to: today, category: "", status: "active" });
const data = ref({ rows: [], total: 0, totalC: 0, byCategory: [] });
const cats = ref([]);
const openShifts = ref([]);
const shiftsLoaded = ref(false);
const loading = ref(false);
const error = ref("");
const modal = ref("");
const busy = ref(false);
const mErr = ref("");
const form = reactive({ category: "", amount: "", method: "CASH", reference: "", fromDrawer: false, session: "", date: today, payee: "", notes: "" });
const voidForm = reactive({ row: null, reason: "" });
const catForm = reactive({ name: "" });

const fmtDay = (d) => new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" });

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/expenses", { params: { from: f.from || undefined, to: f.to || undefined, category: f.category || undefined, status: f.status, limit: 100 } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
const loadCats = async () => { cats.value = (await api.get("/expense-categories")).data; };
watch(f, load, { deep: true });

async function openNew() {
  Object.assign(form, { category: cats.value.find((c) => c.active)?._id || "", amount: "", method: "CASH", reference: "", fromDrawer: false, session: "", date: today, payee: "", notes: "" });
  mErr.value = "";
  shiftsLoaded.value = false;
  modal.value = "new";
  openShifts.value = admin
    ? (await api.get("/cash-sessions/open-list").catch(() => ({ data: [] }))).data
    : [(await api.get("/cash-sessions/current").catch(() => ({ data: {} }))).data.session].filter(Boolean);
  shiftsLoaded.value = true;
  if (openShifts.value.length) {
    form.fromDrawer = true;
    form.session = (openShifts.value.find((s) => s.cashierName === auth.username) || openShifts.value[0])._id;
  }
}
async function save() {
  if (busy.value) return; // dobleng pindot
  busy.value = true;
  mErr.value = "";
  try {
    const body = { ...form, fromDrawer: form.method === "CASH" && form.fromDrawer, session: form.fromDrawer ? form.session : undefined };
    await api.post("/expenses", body);
    modal.value = "";
    await load();
  } catch (e) {
    mErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
async function doVoid() {
  if (busy.value) return; // dobleng pindot
  busy.value = true;
  mErr.value = "";
  try {
    await api.post(`/expenses/${voidForm.row._id}/void`, { reason: voidForm.reason });
    modal.value = "";
    await load();
  } catch (e) {
    mErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
async function addCat() {
  mErr.value = "";
  try {
    await api.post("/expense-categories", { name: catForm.name });
    catForm.name = "";
    await loadCats();
  } catch (e) {
    mErr.value = errMsg(e);
  }
}
async function toggleCat(c) {
  await api.patch(`/expense-categories/${c._id}`, { active: !c.active });
  await loadCats();
}
onMounted(async () => { await loadCats(); await load(); });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-wallet2 me-2"></i>Expenses</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <button v-if="admin" class="btn btn-outline-secondary btn-sm ms-auto" @click="modal = 'cats'; mErr = ''"><i class="bi bi-tags me-1"></i>Kategorya</button>
      <button class="btn btn-primary btn-sm" :class="{ 'ms-auto': !admin }" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Gastos</button>
    </div>

    <div class="row g-3">
      <div class="col-lg-8">
        <div class="card border-0 shadow-sm rounded-4">
          <div class="card-body p-3">
            <div class="row g-2 mb-2">
              <div class="col-6 col-md-3"><input v-model="f.from" type="date" class="form-control form-control-sm" aria-label="Mula" /></div>
              <div class="col-6 col-md-3"><input v-model="f.to" type="date" class="form-control form-control-sm" aria-label="Hanggang" /></div>
              <div class="col-6 col-md-3">
                <select v-model="f.category" class="form-select form-select-sm" aria-label="Kategorya">
                  <option value="">Lahat ng kategorya</option>
                  <option v-for="c in cats" :key="c._id" :value="c._id">{{ c.name }}</option>
                </select>
              </div>
              <div class="col-6 col-md-3">
                <select v-model="f.status" class="form-select form-select-sm" aria-label="Status"><option value="active">Active</option><option value="voided">Voided</option></select>
              </div>
            </div>
            <div v-if="error" class="alert alert-danger small">{{ error }}</div>
            <div class="table-responsive">
              <table class="table table-sm table-hover align-middle small mb-0">
                <thead class="text-muted"><tr><th>Petsa</th><th>No.</th><th>Kategorya</th><th>Binayaran</th><th>Paraan</th><th class="text-end">Halaga</th><th></th></tr></thead>
                <tbody>
                  <tr v-if="loading"><td colspan="7" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
                  <tr v-else-if="!data.rows.length"><td colspan="7" class="text-center text-muted py-4">Walang gastos.</td></tr>
                  <tr v-for="r in data.rows" v-else :key="r._id">
                    <td class="text-nowrap">{{ fmtDay(r.date) }}</td>
                    <td>{{ r.expenseNo }}</td>
                    <td>{{ r.categoryName }}<div v-if="r.notes" class="text-muted">{{ r.notes }}</div></td>
                    <td class="text-break" style="min-width: 110px">{{ r.payee }}</td>
                    <td>{{ PAYMENT_LABELS[r.method] || r.method }}<span v-if="r.fromDrawer" class="badge text-bg-light border ms-1">drawer</span><div v-if="r.reference" class="text-muted">#{{ r.reference }}</div></td>
                    <td class="text-end fw-semibold" :class="{ 'text-decoration-line-through text-muted': r.status === 'VOIDED' }">{{ pesoC(r.amountC) }}</td>
                    <td class="text-end">
                      <button v-if="r.status === 'ACTIVE' && !r.payslip" class="btn btn-link btn-sm text-danger p-0" :aria-label="`I-void ang ${r.expenseNo}`" @click="voidForm.row = r; voidForm.reason = ''; mErr = ''; modal = 'void'"><i class="bi bi-x-circle"></i></button>
                      <span v-else-if="r.status === 'ACTIVE'" class="badge text-bg-light border" title="Galing sa Salary Table o payslip. Doon ito ibinabalik.">sahod</span>
                      <span v-else class="text-muted" :title="r.voidReason">void</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <div class="col-lg-4">
        <div class="card border-0 shadow-sm rounded-4">
          <div class="card-body p-3">
            <div class="small text-muted">{{ admin ? "Kabuuang gastos (active)" : "Mga itinala mong gastos (active)" }}</div>
            <div class="fs-4 fw-bold text-danger mb-2">{{ pesoC(data.totalC) }}</div>
            <table class="table table-sm small mb-0">
              <tbody>
                <tr v-for="b in data.byCategory" :key="b.name"><td>{{ b.name }} <span class="text-muted">({{ b.count }})</span></td><td class="text-end">{{ pesoC(b.totalC) }}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <AppModal v-if="modal === 'new'" title="Bagong Gastos" icon="bi-wallet2" @close="modal = ''">
      <form id="expForm" @submit.prevent="save">
        <div class="row g-2 mb-2">
          <div :class="admin ? 'col-7' : 'col-12'">
            <label class="form-label small fw-semibold" for="xCat">Kategorya</label>
            <select id="xCat" v-model="form.category" class="form-select form-select-sm"><option v-for="c in cats.filter((x) => x.active)" :key="c._id" :value="c._id">{{ c.name }}</option></select>
          </div>
          <div v-if="admin" class="col-5"><label class="form-label small fw-semibold" for="xDate">Petsa</label><input id="xDate" v-model="form.date" type="date" :max="today" class="form-control form-control-sm" /></div>
        </div>
        <div class="row g-2 mb-2">
          <div :class="admin ? 'col-6' : 'col-12'"><label class="form-label small fw-semibold" for="xAmt">Halaga (₱)</label><input id="xAmt" v-model="form.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
          <div v-if="admin" class="col-6">
            <label class="form-label small fw-semibold" for="xMethod">Paraan</label>
            <select id="xMethod" v-model="form.method" class="form-select form-select-sm"><option v-for="m in EXPENSE_METHODS" :key="m" :value="m">{{ PAYMENT_LABELS[m] || m }}</option></select>
          </div>
        </div>
        <div v-if="form.method !== 'CASH'" class="mb-2"><label class="form-label small fw-semibold" for="xRef">Reference no.</label><input id="xRef" v-model.trim="form.reference" class="form-control form-control-sm" /></div>
        <div v-if="!admin && shiftsLoaded" class="small rounded-3 p-2 mb-2" :class="openShifts.length ? 'bg-body-tertiary' : 'alert alert-warning'">
          <template v-if="openShifts.length">Babawasin sa drawer ng shift mo · laman <strong>{{ pesoC(openShifts[0].summary?.expectedC) }}</strong><div class="mt-2"><CashDrawerButton reason="Gastos" /></div></template>
          <template v-else>Wala kang bukas na shift. <router-link to="/shift">Mag-open muna ng shift</router-link> para makapagtala ng gastos.</template>
        </div>
        <div v-if="admin && form.method === 'CASH'" class="border rounded-3 p-2 mb-2">
          <div class="form-check">
            <input id="xDrawer" v-model="form.fromDrawer" class="form-check-input" type="checkbox" :disabled="!openShifts.length" />
            <label class="form-check-label small" for="xDrawer">Kinuha sa cash drawer (bababa ang dapat na cash ng shift)</label>
          </div>
          <select v-if="form.fromDrawer" v-model="form.session" class="form-select form-select-sm mt-2" aria-label="Shift">
            <option v-for="s in openShifts" :key="s._id" :value="s._id">Shift ni {{ s.cashierName }} — laman {{ pesoC(s.summary?.expectedC) }}</option>
          </select>
          <div v-if="form.fromDrawer" class="mt-2"><CashDrawerButton reason="Gastos" /></div>
          <div v-if="!openShifts.length" class="small text-muted mt-1">Walang bukas na shift sa branch — ituturing na hindi galing sa drawer.</div>
        </div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="xPayee">Binayaran (payee)</label><input id="xPayee" v-model.trim="form.payee" class="form-control form-control-sm" placeholder="hal. Meralco, Kuya na naghakot" /></div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="xNotes">Notes</label><input id="xNotes" v-model.trim="form.notes" class="form-control form-control-sm" /></div>
        <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      </form>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="expForm" :disabled="busy || (!admin && !openShifts.length)">I-save</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'void'" title="I-void ang gastos" icon="bi-x-circle" @close="modal = ''">
      <p class="small">{{ voidForm.row.expenseNo }} · {{ voidForm.row.categoryName }} · <strong>{{ pesoC(voidForm.row.amountC) }}</strong></p>
      <p v-if="voidForm.row.fromDrawer" class="small text-muted">Ibabalik ang halaga sa dapat na cash ng shift (kung bukas pa ito).</p>
      <label class="form-label small fw-semibold" for="vReason">Dahilan</label>
      <input id="vReason" v-model.trim="voidForm.reason" class="form-control form-control-sm" />
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Bumalik</button>
        <button class="btn btn-danger btn-sm" :disabled="busy" @click="doVoid">I-void</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'cats'" title="Mga kategorya ng gastos" icon="bi-tags" @close="modal = ''">
      <form class="input-group input-group-sm mb-3" @submit.prevent="addCat">
        <input v-model.trim="catForm.name" class="form-control" placeholder="Bagong kategorya" aria-label="Bagong kategorya" />
        <button class="btn btn-primary">Idagdag</button>
      </form>
      <ul class="list-group list-group-flush small">
        <li v-for="c in cats" :key="c._id" class="list-group-item d-flex justify-content-between px-0">
          <span :class="{ 'text-muted text-decoration-line-through': !c.active }">{{ c.name }}</span>
          <button class="btn btn-link btn-sm p-0" @click="toggleCat(c)">{{ c.active ? "Itago" : "Ibalik" }}</button>
        </li>
      </ul>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
    </AppModal>
  </div>
</template>
