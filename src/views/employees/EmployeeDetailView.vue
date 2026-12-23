<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { ATT_STATUS, PAY_FREQ, SOURCE_LABEL, attLabel, rateLabel, printPayslip } from "../../utils/payroll.js";
import AppModal from "../../components/AppModal.vue";
import SlipEditor from "../../components/employees/SlipEditor.vue";
import PaySource from "../../components/employees/PaySource.vue";
import LoansPanel from "../../components/employees/LoansPanel.vue";

// Isang empleyado: Attendance kada buwan, Payslip / sahod, at Bale
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const id = String(route.params.id);
const today = businessDay();
const TABS = [["attendance", "Attendance"], ["payslips", "Sahod / Payslip"], ["loans", "Bale"]];
const tab = ref(TABS.some(([k]) => k === route.query.tab) ? route.query.tab : "attendance");
watch(tab, (t) => router.replace({ query: { tab: t } }));
const employee = ref(null);
const error = ref("");
const month = ref(today.slice(0, 7));
const att = ref(null);
const ps = ref(null);
const period = reactive({ from: today, to: today });
const modal = ref(""); // edit | pay | undo | delete
const target = ref(null);
const loans = ref([]);
const pay = reactive({ paidDay: today, source: "", session: "", method: "CASH" });
const busy = ref(false);
const mErr = ref("");
const panel = ref(null);

async function loadAtt() {
  try { att.value = (await api.get(`/employees/${id}/attendance`, { params: { month: month.value } })).data; employee.value = att.value.employee; } catch (e) { error.value = errMsg(e); }
}
async function loadPs() {
  try {
    ps.value = (await api.get(`/employees/${id}/payslips`)).data;
    period.from = ps.value.unbilled.from || today;
    period.to = ps.value.unbilled.to || today;
  } catch (e) { error.value = errMsg(e); }
}
watch(month, () => { if (month.value) loadAtt(); });
onMounted(() => { loadAtt(); loadPs(); });
const defaults = computed(() => employee.value && { sssC: employee.value.defaultSssC, philhealthC: employee.value.defaultPhilhealthC, pagibigC: employee.value.defaultPagibigC });

async function open(kind, p) {
  target.value = p;
  mErr.value = "";
  Object.assign(pay, { paidDay: today, source: "" });
  if (kind === "edit") loans.value = (await api.get("/employee-loans", { params: { employee: id, status: "ACTIVE" } }).catch(() => ({ data: { rows: [] } }))).data.rows;
  modal.value = kind;
}
async function generate() {
  if (busy.value) return; // dobleng pindot
  error.value = "";
  busy.value = true;
  try {
    const { data } = await api.post("/payslips", { employeeId: id, ...period });
    await loadPs();
    await open("edit", data);
  } catch (e) { error.value = errMsg(e); } finally { busy.value = false; }
}
async function saveSlip(body) {
  await api.put(`/payslips/${target.value._id}`, body);
  modal.value = "";
  await loadPs();
}
const CALLS = {
  pay: () => api.patch(`/payslips/${target.value._id}/paid`, { paid: true, ...pay }),
  undo: () => api.patch(`/payslips/${target.value._id}/paid`, { paid: false }),
  delete: () => api.delete(`/payslips/${target.value._id}`),
};
async function submit() {
  if (busy.value) return; // dobleng pindot
  busy.value = true;
  mErr.value = "";
  try { await CALLS[modal.value](); modal.value = ""; await Promise.all([loadPs(), loadAtt()]); } catch (e) { mErr.value = errMsg(e); } finally { busy.value = false; }
}
const range = (p) => (p.kind === "DAILY" ? p.from : `${p.from} – ${p.to}`);
</script>

<template>
  <div>
    <router-link to="/employees" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>Employees</router-link>
    <h5 class="fw-bold mb-0 mt-1 text-break">{{ employee?.name || "…" }}</h5>
    <div v-if="employee" class="small text-muted mb-3 text-break">{{ [employee.position, employee.payType === "DAILY" ? "Araw-araw ang bayad" : `${PAY_FREQ[employee.payFrequency]}, may payslip`, rateLabel(employee), `OT ×${employee.otRate}`].filter(Boolean).join(" · ") }}</div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <ul class="nav nav-tabs mb-3">
      <li v-for="[k, l] in TABS" :key="k" class="nav-item"><button class="nav-link" :class="{ active: tab === k }" @click="tab = k">{{ l }}</button></li>
    </ul>

    <div v-if="tab === 'attendance'" class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
          <input v-model="month" type="month" :max="today.slice(0, 7)" class="form-control form-control-sm w-auto" aria-label="Buwan" />
          <template v-if="att">
            <span v-for="(s, k) in ATT_STATUS" v-show="att.summary.counts[k]" :key="k" class="badge" :class="`text-bg-${s[1]}`">{{ s[0] }} {{ att.summary.counts[k] }}</span>
            <span class="small ms-auto">Sahod: <strong>{{ pesoC(att.summary.payC) }}</strong></span>
          </template>
        </div>
        <div v-if="att && !att.rows.length" class="text-center text-muted small py-4">Walang attendance sa buwang ito. <router-link to="/attendance">Mag-mark</router-link></div>
        <div v-else-if="att" class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead class="text-muted"><tr><th>Petsa</th><th>Status</th><th>Dating</th><th class="text-end">Sahod</th><th>Nag-mark</th></tr></thead>
            <tbody>
              <tr v-for="a in att.rows" :key="a._id"><td>{{ a.day }}</td><td><span class="badge" :class="`text-bg-${ATT_STATUS[a.status][1]}`">{{ attLabel(a) }}</span> <i v-if="a.payslip" class="bi bi-lock-fill text-muted" title="Nasa sahod o payslip na"></i></td><td>{{ a.timeIn }}</td><td class="text-end">{{ pesoC(a.payC) }}</td><td class="text-muted">{{ a.markedByName }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <template v-if="tab === 'payslips' && ps">
      <div v-if="employee?.payType === 'DAILY'" class="alert alert-info small py-2">Araw-araw ang bayad niya: magbayad sa <router-link to="/salary">Salary Table</router-link>. Makikita rito ang history.</div>
      <div v-else class="card border-0 shadow-sm rounded-4 mb-3">
        <form class="card-body p-3 d-flex flex-wrap align-items-end gap-2" @submit.prevent="generate">
          <div class="w-100 small">
            <template v-if="ps.unbilled.count"><strong>{{ ps.unbilled.count }}</strong> araw na wala pang payslip · {{ pesoC(ps.unbilled.payC) }}</template>
            <span v-else class="text-muted">May payslip na ang lahat ng attendance.</span>
          </div>
          <div><label class="form-label small fw-semibold" for="psFrom">Mula</label><input id="psFrom" v-model="period.from" type="date" :max="today" class="form-control form-control-sm" /></div>
          <div><label class="form-label small fw-semibold" for="psTo">Hanggang</label><input id="psTo" v-model="period.to" type="date" :max="today" class="form-control form-control-sm" /></div>
          <button class="btn btn-primary btn-sm" :disabled="busy || !ps.unbilled.count"><i class="bi bi-receipt me-1"></i>Gumawa ng payslip</button>
        </form>
      </div>
      <div class="card border-0 shadow-sm rounded-4">
        <div class="card-body p-3">
          <div v-if="!ps.rows.length" class="text-center text-muted small py-4">Wala pang sahod o payslip.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm table-hover align-middle small mb-0">
              <thead class="text-muted"><tr><th>Petsa</th><th class="text-center">Araw</th><th class="text-end">Sahod at dagdag</th><th class="text-end">Bawas</th><th class="text-end">Net</th><th>Status</th><th></th></tr></thead>
              <tbody>
                <tr v-for="p in ps.rows" :key="p._id">
                  <td class="text-nowrap fw-semibold">{{ range(p) }}</td><td class="text-center">{{ p.entries.length }}</td>
                  <td class="text-end">{{ pesoC(p.netPayC + p.totalDeductionsC) }}</td><td class="text-end">{{ p.totalDeductionsC ? `−${pesoC(p.totalDeductionsC)}` : "–" }}</td><td class="text-end fw-bold">{{ pesoC(p.netPayC) }}</td>
                  <td><span class="badge" :class="p.paid ? 'text-bg-success' : 'text-bg-warning'">{{ p.paid ? `Bayad ${p.paidDay} · ${SOURCE_LABEL[p.source]}` : "Hindi pa bayad" }}</span></td>
                  <td class="text-end text-nowrap">
                    <template v-if="!p.paid">
                      <button class="btn btn-sm btn-success me-1" @click="open('pay', p)">Bayaran</button>
                      <button class="btn btn-sm btn-outline-primary me-1" title="Edit" :aria-label="`I-edit ang ${range(p)}`" @click="open('edit', p)"><i class="bi bi-pencil"></i></button>
                    </template>
                    <button class="btn btn-sm btn-outline-secondary me-1" title="I-print" :aria-label="`I-print ang ${range(p)}`" @click="printPayslip(p, { businessName: auth.businessName, employee })"><i class="bi bi-printer"></i></button>
                    <button v-if="p.paid" class="btn btn-sm btn-outline-warning" title="Ibalik sa hindi pa bayad" :aria-label="`Ibalik sa hindi pa bayad ang ${range(p)}`" @click="open('undo', p)"><i class="bi bi-arrow-counterclockwise"></i></button>
                    <button v-else class="btn btn-sm btn-outline-danger" title="Delete" :aria-label="`I-delete ang ${range(p)}`" @click="open('delete', p)"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>

    <template v-if="tab === 'loans'">
      <div class="text-end mb-2"><button class="btn btn-primary btn-sm" @click="panel.add()"><i class="bi bi-plus-lg me-1"></i>Bagong Bale</button></div>
      <LoansPanel ref="panel" :employee="id" />
    </template>

    <SlipEditor v-if="modal === 'edit'" :title="`${target.kind === 'DAILY' ? 'Sahod' : 'Payslip'} ${range(target)}`" :slip="target" :entries="target.entries" :loans="loans" :defaults="defaults" per-day :save="saveSlip" @close="modal = ''" />

    <AppModal v-if="modal === 'pay'" :title="`Bayaran: ${pesoC(target.netPayC)}`" icon="bi-cash" @close="modal = ''">
      <label class="form-label small fw-semibold" for="pyDay">Petsa ng bayad</label>
      <input id="pyDay" v-model="pay.paidDay" type="date" :max="today" class="form-control form-control-sm mb-3" />
      <PaySource :f="pay" />
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-success btn-sm" :disabled="busy || !pay.source" @click="submit">Bayaran</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'undo' || modal === 'delete'" :title="modal === 'undo' ? 'Ibalik sa hindi pa bayad?' : 'I-delete?'" icon="bi-exclamation-triangle" @close="modal = ''">
      <p class="small mb-0 text-break">
        <strong>{{ range(target) }}</strong> · {{ pesoC(target.netPayC) }}.
        <template v-if="modal === 'undo'">Iva-void ang gastos sa Expenses, at ibabalik ang kaltas sa bale at ang pera sa drawer (kailangang bukas pa ang shift).</template>
        <template v-else>Mabubuksan ulit ang attendance ng mga araw na ito.</template>
      </p>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Bumalik</button>
        <button class="btn btn-sm" :class="modal === 'undo' ? 'btn-warning' : 'btn-danger'" :disabled="busy" @click="submit">{{ modal === "undo" ? "Ibalik" : "I-delete" }}</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
td.text-end { white-space: nowrap; }
</style>
