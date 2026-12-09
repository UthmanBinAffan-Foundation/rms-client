<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC, newKey } from "../../utils/qty.js";
import { PAYMENT_LABELS, LEDGER_LABELS } from "../../utils/labels.js";
import { businessDay } from "../../utils/phTime.js";
import { printElement } from "../../utils/print.js";
import AppModal from "../../components/AppModal.vue";

// Detalye ng customer: utang, aging, bayad, statement (print), edit, adjustment (admin)
const auth = useAuthStore();
const route = useRoute();
const id = route.params.id;
const isAdmin = auth.can("customers.credit.manage");

const c = ref(null);
const error = ref("");
const notice = ref("");
const st = ref(null);
const stF = reactive({ from: "", to: businessDay() });
const stEl = ref(null);

const modal = ref(""); // pay | adjust | edit
const busy = ref(false);
const mErr = ref("");
const pay = reactive({ amount: "", method: "CASH", reference: "", notes: "", key: "" });
const adj = reactive({ direction: "ADD", amount: "", reason: "" });
const edit = reactive({ name: "", phone: "", address: "", notes: "", creditLimit: "" });

const methods = computed(() => ["CASH", ...(auth.settings.enabledPaymentMethods || []).filter((m) => m !== "CASH" && m !== "CREDIT")]);
const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—");
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }) : "—");

async function load() {
  error.value = "";
  try {
    c.value = (await api.get(`/customers/${id}`)).data;
    await loadStatement();
  } catch (e) {
    error.value = errMsg(e);
  }
}
async function loadStatement() {
  st.value = (await api.get(`/customers/${id}/statement`, { params: { from: stF.from || undefined, to: stF.to || undefined } })).data;
}

function open(kind) {
  mErr.value = "";
  modal.value = kind;
  if (kind === "pay") Object.assign(pay, { amount: "", method: "CASH", reference: "", notes: "", key: newKey() });
  if (kind === "adjust") Object.assign(adj, { direction: "ADD", amount: "", reason: "" });
  if (kind === "edit") Object.assign(edit, { name: c.value.name, phone: c.value.phone, address: c.value.address, notes: c.value.notes, creditLimit: c.value.creditLimitC / 100 });
}

async function submit() {
  busy.value = true;
  mErr.value = "";
  try {
    if (modal.value === "pay") {
      await api.post(`/customers/${id}/payments`, { amount: pay.amount, method: pay.method, reference: pay.reference, notes: pay.notes }, { headers: { "Idempotency-Key": pay.key } });
      notice.value = `Natanggap ang bayad na ₱${Number(pay.amount).toLocaleString("en-PH", { minimumFractionDigits: 2 })} (${PAYMENT_LABELS[pay.method]}).`;
    } else if (modal.value === "adjust") {
      await api.post(`/customers/${id}/adjustments`, { ...adj }, { headers: { "Idempotency-Key": newKey() } });
      notice.value = "Na-record ang adjustment.";
    } else {
      const body = { name: edit.name, phone: edit.phone, address: edit.address, notes: edit.notes };
      if (isAdmin) body.creditLimit = edit.creditLimit || 0;
      await api.patch(`/customers/${id}`, body);
      notice.value = "Na-save.";
    }
    modal.value = "";
    await load();
  } catch (e) {
    mErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
async function toggleArchive() {
  if (!window.confirm(c.value.active ? "I-archive ang customer?" : "Ibalik ang customer?")) return;
  try {
    await api.patch(`/customers/${id}`, { active: !c.value.active });
    await load();
  } catch (e) {
    error.value = errMsg(e);
  }
}
const printStatement = () => printElement(stEl.value, 80);
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <router-link to="/customers" class="btn btn-light btn-sm"><i class="bi bi-arrow-left"></i></router-link>
      <h5 class="fw-bold mb-0">{{ c?.name || "Customer" }}</h5>
      <span v-if="c && !c.active" class="badge text-bg-secondary">Archived</span>
      <div v-if="c" class="ms-auto d-flex gap-2">
        <button class="btn btn-success btn-sm" :disabled="!c.active || c.balanceC <= 0" @click="open('pay')"><i class="bi bi-cash me-1"></i>Tumanggap ng bayad</button>
        <button class="btn btn-outline-secondary btn-sm" @click="open('edit')"><i class="bi bi-pencil me-1"></i>Edit</button>
        <button v-if="isAdmin" class="btn btn-outline-secondary btn-sm" @click="open('adjust')"><i class="bi bi-sliders me-1"></i>Adjustment</button>
        <button v-if="isAdmin" class="btn btn-outline-secondary btn-sm" @click="toggleArchive">{{ c.active ? "Archive" : "Ibalik" }}</button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success small">{{ notice }}</div>
    <div v-if="!c && !error" class="text-center py-5"><span class="spinner-border spinner-border-sm"></span></div>

    <template v-if="c">
      <div class="row g-2 mb-3">
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
            <div class="small text-muted">{{ c.balanceC < 0 ? "Sobrang bayad" : "Utang ngayon" }}</div>
            <div class="fs-4 fw-bold" :class="c.balanceC > 0 ? 'text-danger' : 'text-success'">{{ pesoC(Math.abs(c.balanceC)) }}</div>
          </div></div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
            <div class="small text-muted">Credit limit</div>
            <div class="fs-5 fw-bold">{{ c.creditLimitC ? pesoC(c.creditLimitC) : "Bawal mag-utang" }}</div>
            <div v-if="c.creditLimitC" class="small text-muted">Pwede pa: {{ pesoC(Math.max(0, c.creditLimitC - c.balanceC)) }}</div>
          </div></div>
        </div>
        <div class="col-md-6">
          <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
            <div class="small text-muted mb-1">Edad ng utang</div>
            <div class="d-flex justify-content-between small text-center">
              <div><div class="text-muted">0–30</div><div class="fw-semibold">{{ pesoC(c.aging.d0_30) }}</div></div>
              <div><div class="text-muted">31–60</div><div class="fw-semibold">{{ pesoC(c.aging.d31_60) }}</div></div>
              <div><div class="text-muted">61–90</div><div class="fw-semibold" :class="{ 'text-warning-emphasis': c.aging.d61_90 }">{{ pesoC(c.aging.d61_90) }}</div></div>
              <div><div class="text-muted">90+</div><div class="fw-semibold" :class="{ 'text-danger': c.aging.d90p }">{{ pesoC(c.aging.d90p) }}</div></div>
            </div>
          </div></div>
        </div>
      </div>
      <div class="small text-muted mb-3">
        <span v-if="c.phone"><i class="bi bi-telephone me-1"></i>{{ c.phone }} · </span>
        <span v-if="c.address"><i class="bi bi-geo me-1"></i>{{ c.address }} · </span>
        Huling bayad: {{ fmtDay(c.lastPaymentAt) }}
        <router-link class="ms-2" :to="{ path: '/sales', query: { customer: c._id } }">Mga benta</router-link>
      </div>

      <div class="card border-0 shadow-sm rounded-4">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap align-items-end gap-2 mb-2">
            <h6 class="fw-bold mb-0 me-auto">Statement</h6>
            <div><label class="form-label small mb-0" for="stFrom">Mula</label><input id="stFrom" v-model="stF.from" type="date" class="form-control form-control-sm" /></div>
            <div><label class="form-label small mb-0" for="stTo">Hanggang</label><input id="stTo" v-model="stF.to" type="date" class="form-control form-control-sm" /></div>
            <button class="btn btn-outline-primary btn-sm" @click="loadStatement">Ipakita</button>
            <button class="btn btn-outline-secondary btn-sm" @click="printStatement"><i class="bi bi-printer me-1"></i>I-print</button>
          </div>
          <div v-if="st" ref="stEl" class="statement">
            <div class="d-none d-print-block text-center fw-bold">{{ auth.businessName }}</div>
            <div class="d-none d-print-block text-center">Statement of Account — {{ c.name }}</div>
            <div class="d-none d-print-block text-center small">{{ st.from || "simula" }} hanggang {{ st.to || "ngayon" }}</div>
            <div class="table-responsive">
            <table class="table table-sm small align-middle mb-0">
              <thead class="text-muted"><tr><th>Petsa</th><th>Uri</th><th>Ref</th><th class="text-end">Utang</th><th class="text-end">Bayad / bawas</th><th class="text-end">Balanse</th></tr></thead>
              <tbody>
                <tr class="text-muted"><td colspan="5">Panimulang balanse</td><td class="text-end">{{ pesoC(st.openingC) }}</td></tr>
                <tr v-for="r in st.rows" :key="r._id">
                  <td class="text-nowrap">{{ fmtDate(r.at) }}</td>
                  <td>{{ LEDGER_LABELS[r.type] }}<span v-if="r.method && r.type === 'PAYMENT'"> · {{ PAYMENT_LABELS[r.method] || r.method }}</span><div v-if="r.notes" class="text-muted">{{ r.notes }}</div></td>
                  <td>{{ r.refNo || r.reference }}</td>
                  <td class="text-end">{{ r.debitC ? pesoC(r.debitC) : "" }}</td>
                  <td class="text-end text-success">{{ r.creditC ? pesoC(r.creditC) : "" }}</td>
                  <td class="text-end fw-semibold">{{ pesoC(r.runningC) }}</td>
                </tr>
              </tbody>
              <tfoot class="fw-bold">
                <tr><td colspan="3">Kabuuan</td><td class="text-end">{{ pesoC(st.chargesC) }}</td><td class="text-end">{{ pesoC(st.creditsC) }}</td><td class="text-end">{{ pesoC(st.endingC) }}</td></tr>
              </tfoot>
            </table>
            </div>
          </div>
        </div>
      </div>
    </template>

    <AppModal v-if="modal" :title="modal === 'pay' ? 'Tumanggap ng bayad' : modal === 'adjust' ? 'Adjustment ng utang' : 'Edit customer'" icon="bi-person" @close="modal = ''">
      <form id="mForm" @submit.prevent="submit">
        <template v-if="modal === 'pay'">
          <div class="mb-2 small">Utang: <strong class="text-danger">{{ pesoC(c.balanceC) }}</strong></div>
          <div class="row g-2 mb-2">
            <div class="col-7">
              <label class="form-label small fw-semibold" for="pAmt">Halaga (₱)</label>
              <input id="pAmt" v-model="pay.amount" type="number" min="0" step="0.01" class="form-control" />
              <button type="button" class="btn btn-link btn-sm p-0" @click="pay.amount = String(c.balanceC / 100)">Buong utang</button>
            </div>
            <div class="col-5">
              <label class="form-label small fw-semibold" for="pMethod">Paraan</label>
              <select id="pMethod" v-model="pay.method" class="form-select"><option v-for="m in methods" :key="m" :value="m">{{ PAYMENT_LABELS[m] || m }}</option></select>
            </div>
          </div>
          <div v-if="pay.method !== 'CASH'" class="mb-2"><label class="form-label small fw-semibold" for="pRef">Reference no.</label><input id="pRef" v-model.trim="pay.reference" class="form-control form-control-sm" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold" for="pNotes">Notes</label><input id="pNotes" v-model.trim="pay.notes" class="form-control form-control-sm" /></div>
          <div v-if="pay.method === 'CASH'" class="small text-muted">Ang cash ay papasok sa drawer ng bukas mong shift.</div>
        </template>
        <template v-else-if="modal === 'adjust'">
          <div class="btn-group w-100 mb-2" role="group">
            <input id="adjAdd" v-model="adj.direction" type="radio" class="btn-check" value="ADD" />
            <label class="btn btn-outline-danger btn-sm" for="adjAdd">Dagdag utang (hal. lumang utang)</label>
            <input id="adjDed" v-model="adj.direction" type="radio" class="btn-check" value="DEDUCT" />
            <label class="btn btn-outline-success btn-sm" for="adjDed">Bawas (write-off / pagtama)</label>
          </div>
          <div class="mb-2"><label class="form-label small fw-semibold" for="aAmt">Halaga (₱)</label><input id="aAmt" v-model="adj.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold" for="aReason">Dahilan</label><input id="aReason" v-model.trim="adj.reason" class="form-control form-control-sm" placeholder="hal. Utang sa lumang notebook" /></div>
          <div class="small text-muted">Hindi ito gumagalaw sa cash drawer.</div>
        </template>
        <template v-else>
          <div class="mb-2"><label class="form-label small fw-semibold" for="eName">Pangalan</label><input id="eName" v-model.trim="edit.name" class="form-control form-control-sm" /></div>
          <div class="row g-2 mb-2">
            <div class="col-6"><label class="form-label small fw-semibold" for="ePhone">Phone</label><input id="ePhone" v-model.trim="edit.phone" class="form-control form-control-sm" /></div>
            <div v-if="isAdmin" class="col-6"><label class="form-label small fw-semibold" for="eLimit">Credit limit (₱)</label><input id="eLimit" v-model="edit.creditLimit" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
          </div>
          <div class="mb-2"><label class="form-label small fw-semibold" for="eAddr">Address</label><input id="eAddr" v-model.trim="edit.address" class="form-control form-control-sm" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold" for="eNotes">Notes</label><input id="eNotes" v-model.trim="edit.notes" class="form-control form-control-sm" /></div>
        </template>
        <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      </form>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="mForm" :disabled="busy">
          <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>{{ modal === "pay" ? "Tanggapin ang bayad" : "I-save" }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
