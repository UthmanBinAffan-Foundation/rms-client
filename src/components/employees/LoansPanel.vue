<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { LOAN_KIND, SOURCE_LABEL } from "../../utils/payroll.js";
import AppModal from "../AppModal.vue";
import PaySource from "./PaySource.vue";

// Listahan ng bale: lahat ng empleyado ng branch (Loans page) o isa lang (employee prop).
const props = defineProps({ employee: { type: String, default: "" }, initial: { type: String, default: "" } });
const today = businessDay();
const data = ref(null);
const loading = ref(true);
const error = ref("");
const filter = reactive({ status: props.employee ? "" : "ACTIVE", employee: props.employee || props.initial, kind: "" });
const opened = reactive({});
const modal = ref(""); // new | pay | delLoan | delPay
const target = ref(null);
const targetPay = ref(null);
const f = reactive({});
const mErr = ref("");
const busy = ref(false);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/employee-loans", { params: Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) })).data;
  } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
onMounted(load);
const rows = computed(() => data.value?.rows || []);
const active = computed(() => (data.value?.employees || []).filter((e) => e.active));

function open(kind, loan = null, pay = null) {
  target.value = loan;
  targetPay.value = pay;
  mErr.value = "";
  Object.assign(f, { employeeId: filter.employee, kind: "LOAN", amount: loan ? loan.balanceC / 100 : "", day: today, source: "", session: "", method: "CASH", remarks: "" });
  modal.value = kind;
}
const CALLS = {
  new: () => api.post("/employee-loans", { ...f }),
  pay: () => api.post(`/employee-loans/${target.value._id}/payments`, { ...f }),
  delLoan: () => api.delete(`/employee-loans/${target.value._id}`),
  delPay: () => api.delete(`/employee-loans/${target.value._id}/payments/${targetPay.value._id}`),
};
async function submit() {
  if (busy.value) return; // dobleng pindot
  mErr.value = "";
  if (modal.value === "new" && !f.employeeId) { mErr.value = "Piliin ang empleyado."; return; }
  busy.value = true;
  try {
    await CALLS[modal.value]();
    modal.value = "";
    await load();
  } catch (e) { mErr.value = errMsg(e); } finally { busy.value = false; }
}
defineExpose({ add: () => open("new") });
</script>

<template>
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="data" class="row g-2 mb-3">
      <div v-for="c in [['Kabuuang balanse', pesoC(data.summary.balanceC), 'text-danger'], ['May balanse pa', data.summary.active, 'text-primary'], ['Naibigay ngayong buwan', pesoC(data.summary.givenC), ''], ['Nabayaran ngayong buwan', pesoC(data.summary.paidC), 'text-success']]" :key="c[0]" class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4 p-3 h-100"><div class="small text-muted">{{ c[0] }}</div><div class="fs-5 fw-bold" :class="c[2]">{{ c[1] }}</div></div>
      </div>
    </div>
    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="d-flex flex-wrap gap-2 mb-2">
          <div class="btn-group btn-group-sm" role="group" aria-label="Status">
            <button v-for="s in [['ACTIVE', 'May balanse'], ['SETTLED', 'Bayad na'], ['', 'Lahat']]" :key="s[0]" class="btn" :class="filter.status === s[0] ? 'btn-primary' : 'btn-outline-primary'" @click="filter.status = s[0]; load()">{{ s[1] }}</button>
          </div>
          <select v-if="!employee" v-model="filter.employee" class="form-select form-select-sm w-auto mw-100" aria-label="Empleyado" @change="load">
            <option value="">Lahat ng empleyado</option>
            <option v-for="e in data?.employees" :key="e._id" :value="e._id">{{ e.name }}{{ e.active ? "" : " (inactive)" }}</option>
          </select>
          <select v-model="filter.kind" class="form-select form-select-sm w-auto mw-100" aria-label="Uri" @change="load">
            <option value="">Bale at Cash Advance</option><option value="LOAN">Bale lang</option><option value="CASH_ADVANCE">Cash Advance lang</option>
          </select>
        </div>
        <div v-if="loading && !data" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted small py-4">Walang bale sa napili.</div>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle small mb-0 no-stripe">
            <thead class="text-muted"><tr><th>Petsa</th><th v-if="!employee">Empleyado</th><th>Uri</th><th class="text-end">Halaga</th><th class="text-end">Nabayaran</th><th class="text-end">Balanse</th><th>Galing</th><th></th></tr></thead>
            <tbody>
              <template v-for="l in rows" :key="l._id">
                <tr>
                  <td class="text-nowrap">{{ l.day }}</td>
                  <td v-if="!employee" class="fw-semibold name-cell">{{ l.employeeName }}</td>
                  <td><span class="badge" :class="LOAN_KIND[l.kind][1]">{{ LOAN_KIND[l.kind][0] }}</span><div v-if="l.remarks" class="text-muted">{{ l.remarks }}</div></td>
                  <td class="text-end">{{ pesoC(l.amountC) }}</td>
                  <td class="text-end">{{ l.amountC === l.balanceC ? "–" : pesoC(l.amountC - l.balanceC) }}</td>
                  <td class="text-end fw-semibold" :class="l.balanceC ? 'text-danger' : 'text-success'">{{ l.balanceC ? pesoC(l.balanceC) : "Bayad na" }}</td>
                  <td>{{ SOURCE_LABEL[l.source] }}</td>
                  <td class="text-end text-nowrap">
                    <button v-if="l.payments.length" class="btn btn-sm btn-outline-secondary me-1" :aria-expanded="!!opened[l._id]" :aria-label="`Mga bayad ni ${l.employeeName}`" @click="opened[l._id] = !opened[l._id]"><i class="bi" :class="opened[l._id] ? 'bi-chevron-up' : 'bi-clock-history'"></i> {{ l.payments.length }}</button>
                    <button v-if="l.balanceC" class="btn btn-sm btn-success me-1" @click="open('pay', l)">Bayad</button>
                    <button v-if="!l.payments.length && !l.fromPayslip" class="btn btn-sm btn-outline-danger" :aria-label="`I-delete ang bale ni ${l.employeeName}`" @click="open('delLoan', l)"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>
                <tr v-if="opened[l._id] && l.payments.length" class="table-light">
                  <td colspan="8">
                    <div v-for="x in l.payments" :key="x._id" class="d-flex flex-wrap align-items-center gap-2 py-1">
                      <span>{{ x.day }}</span><span class="fw-semibold text-success">{{ pesoC(x.amountC) }}</span><span class="badge text-bg-light border">{{ SOURCE_LABEL[x.via] }}</span><span class="text-muted">{{ x.remarks }}</span>
                      <button v-if="x.via !== 'PAYSLIP'" class="btn btn-sm btn-link text-danger p-0" aria-label="I-delete ang bayad" @click="open('delPay', l, x)"><i class="bi bi-x-circle"></i></button>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">Ang bale ay pautang, hindi gastos. Para ikaltas sa sahod: sa Salary Table (araw-araw ang bayad) o sa Edit ng payslip.</p>

    <AppModal v-if="modal === 'new' || modal === 'pay'" :title="modal === 'new' ? 'Bagong Bale' : `Bayad ni ${target.employeeName}`" icon="bi-cash-coin" @close="modal = ''">
      <form id="loanForm" class="row g-2" @submit.prevent="submit">
        <template v-if="modal === 'new'">
          <div v-if="!employee" class="col-12">
            <label class="form-label small fw-semibold" for="lnEmp">Empleyado *</label>
            <select id="lnEmp" v-model="f.employeeId" class="form-select form-select-sm"><option value="">Pumili…</option><option v-for="e in active" :key="e._id" :value="e._id">{{ e.name }}</option></select>
          </div>
          <div class="col-12">
            <div class="btn-group btn-group-sm" role="group" aria-label="Uri">
              <button v-for="(k, key) in LOAN_KIND" :key="key" type="button" class="btn" :class="f.kind === key ? 'btn-primary' : 'btn-outline-primary'" @click="f.kind = key">{{ k[0] }}</button>
            </div>
          </div>
        </template>
        <div v-else class="col-12 small">Balanse: <strong class="text-danger">{{ pesoC(target.balanceC) }}</strong></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="lnAmt">Halaga (₱) *</label><input id="lnAmt" v-model="f.amount" type="number" min="0.01" step="0.01" required class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="lnDay">Petsa</label><input id="lnDay" v-model="f.day" type="date" :max="today" class="form-control form-control-sm" /></div>
        <div class="col-12"><PaySource :f="f" :incoming="modal === 'pay'" /></div>
        <div class="col-12"><label class="form-label small fw-semibold" for="lnRem">Remarks</label><input id="lnRem" v-model.trim="f.remarks" maxlength="120" class="form-control form-control-sm" /></div>
      </form>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="loanForm" :disabled="busy || !f.source">I-save</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'delLoan' || modal === 'delPay'" title="I-delete?" icon="bi-trash" @close="modal = ''">
      <p class="small mb-0 text-break">
        {{ modal === "delLoan" ? "Bale" : "Bayad sa bale" }} ni <strong>{{ target.employeeName }}</strong> na <strong>{{ pesoC(modal === "delLoan" ? target.amountC : targetPay.amountC) }}</strong>.
        <template v-if="(targetPay || target).session">Itatama rin ang laman ng drawer (kailangang bukas pa ang shift).</template>
      </p>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Bumalik</button>
        <button class="btn btn-danger btn-sm" :disabled="busy" @click="submit">I-delete</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
td.text-end { white-space: nowrap; }
/* Mahabang pangalan: bumababa sa susunod na linya para kita pa rin ang mga button sa phone */
.name-cell { min-width: 130px; max-width: 260px; white-space: normal; overflow-wrap: anywhere; }
@media (max-width: 575.98px) { .name-cell { max-width: 150px; } }
</style>
