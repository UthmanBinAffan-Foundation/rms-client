<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { ATT_STATUS, PAY_FREQ, SOURCE_LABEL, attLabel, rateLabel, printPayslip } from "../../utils/payroll.js";
import AppModal from "../../components/AppModal.vue";
import SlipEditor from "../../components/employees/SlipEditor.vue";
import PaySource from "../../components/employees/PaySource.vue";

// Salary Table: sahod ng araw ng mga araw-araw ang bayad. Ang may payslip ay tingin lang dito.
const auth = useAuthStore();
const today = businessDay();
const day = ref(today);
const data = ref(null);
const loading = ref(false);
const error = ref("");
const modal = ref(""); // edit | all | undo
const target = ref(null);
const busy = ref(false);
const mErr = ref("");
const bulk = reactive({ source: "", session: "", method: "CASH" });
const shiftDay = (n) => { const d = new Date(`${day.value}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); day.value = d.toISOString().slice(0, 10); };

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/salary", { params: { day: day.value } })).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(day, () => { if (day.value) load(); });
onMounted(load);

const state = (r) => (!r.attendance ? "none" : r.inPayslip ? "locked" : r.slip?.paid ? "paid" : "open");
const view = (r) => {
  const s = r.slip, a = r.attendance;
  if (!s) return { base: a.payC - a.otPayC, ot: a.otPayC, add: 0, ca: 0, gov: 0, less: 0, net: a.payC };
  return {
    base: s.totalBasePayC - s.totalOtPayC, ot: s.totalOtPayC, add: s.bonusC + s.totalAllowancesC + s.totalAdjustmentsC, ca: s.cashAdvanceC,
    gov: s.sssC + s.philhealthC + s.pagibigC, less: s.loanDeductionC + s.otherDeductionC, net: s.netPayC,
  };
};
const rows = computed(() => (data.value?.rows || []).map((r) => { const st = state(r); return { ...r, st, v: st === "open" || st === "paid" ? view(r) : null }; }));
const openRows = computed(() => rows.value.filter((r) => r.st === "open"));
const sum = (list, k) => list.reduce((t, r) => t + (r.v?.[k] || 0), 0);
const totals = computed(() => Object.fromEntries(["base", "ot", "add", "ca", "gov", "less", "net"].map((k) => [k, sum(rows.value, k)])));
const paidC = computed(() => sum(rows.value.filter((r) => r.st === "paid"), "net"));
const openC = computed(() => sum(openRows.value, "net"));
const periodic = computed(() => data.value?.periodic || []);
const periodicC = computed(() => periodic.value.reduce((t, r) => t + (r.attendance?.payC || 0), 0));

function open(kind, r = null) {
  target.value = r;
  mErr.value = "";
  bulk.source = "";
  modal.value = kind;
}
const entriesOf = (r) => r.slip?.entries || [{ day: day.value, status: r.attendance.status, otHours: r.attendance.otHours, basePayC: r.attendance.payC, otPayC: r.attendance.otPayC }];
async function saveSlip(body, pay) {
  await api.put("/salary", { ...body, day: day.value, employeeId: target.value.employee._id, ...(pay ? { pay } : {}) });
  modal.value = "";
  await load();
}
async function run(fn) {
  if (busy.value) return; // dobleng pindot
  busy.value = true;
  mErr.value = "";
  try { await fn(); modal.value = ""; } catch (e) { mErr.value = errMsg(e); } finally { busy.value = false; await load(); }
}
// Isa-isa: kapag may pumalya (hal. kulang ang drawer), bayad na ang mga nauna
const payAll = () => run(async () => { for (const r of [...openRows.value]) await api.put("/salary", { day: day.value, employeeId: r.employee._id, pay: { ...bulk } }); });
const undo = () => run(() => (target.value.st === "paid" ? api.patch(`/payslips/${target.value.slip._id}/paid`, { paid: false }) : api.delete(`/payslips/${target.value.slip._id}`)));
const money = (c, neg) => (c ? `${neg ? "−" : ""}${pesoC(c)}` : "–");
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-table me-2"></i>Salary Table</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <div class="input-group input-group-sm w-auto ms-auto">
        <button class="btn btn-outline-secondary" aria-label="Nakaraang araw" @click="shiftDay(-1)"><i class="bi bi-chevron-left"></i></button>
        <input v-model="day" type="date" :max="today" class="form-control" aria-label="Petsa" />
        <button class="btn btn-outline-secondary" aria-label="Susunod na araw" :disabled="day >= today" @click="shiftDay(1)"><i class="bi bi-chevron-right"></i></button>
      </div>
      <button class="btn btn-success btn-sm" :disabled="!openRows.length" @click="open('all')"><i class="bi bi-cash-stack me-1"></i>Bayaran lahat ({{ openRows.length }})</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <template v-if="data">
      <div class="row g-2 mb-3">
        <div v-for="c in [['Hindi pa bayad', pesoC(openC), openC ? 'text-danger' : ''], ['Bayad na', pesoC(paidC), 'text-success'], ['Net ng araw (araw-araw)', pesoC(totals.net), ''], ['Sahod ng may payslip', pesoC(periodicC), '']]" :key="c[0]" class="col-6 col-md-3">
          <div class="card border-0 shadow-sm rounded-4 p-3 h-100"><div class="small text-muted">{{ c[0] }}</div><div class="fs-5 fw-bold" :class="c[2]">{{ c[1] }}</div></div>
        </div>
      </div>

      <div class="card border-0 shadow-sm rounded-4 mb-3">
        <div class="card-body p-3">
          <div class="fw-semibold mb-2">Araw-araw ang bayad</div>
          <div v-if="!rows.length" class="text-center text-muted small py-4">Walang empleyadong araw-araw ang bayad. Itakda sa <router-link to="/employees">Employees</router-link>.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm table-hover align-middle small mb-0">
              <thead class="text-muted"><tr><th>Empleyado</th><th>Attendance</th><th class="text-end">Sahod</th><th class="text-end">OT</th><th class="text-end">Bonus / Allow.</th><th class="text-end">Cash adv.</th><th class="text-end">SSS / PH / PI</th><th class="text-end">Bale / Iba</th><th class="text-end">Net</th><th></th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.employee._id">
                  <td class="name-cell"><router-link :to="`/employees/${r.employee._id}`" class="fw-semibold text-decoration-none">{{ r.employee.name }}</router-link><div class="text-muted">{{ rateLabel(r.employee) }}<span v-if="r.loans.length" class="text-danger"> · bale {{ pesoC(r.loans.reduce((t, l) => t + l.balanceC, 0)) }}</span></div></td>
                  <td><span v-if="r.attendance" class="badge" :class="`text-bg-${ATT_STATUS[r.attendance.status][1]}`">{{ attLabel(r.attendance) }}</span><router-link v-else to="/attendance">I-mark</router-link></td>
                  <template v-if="r.v">
                    <td class="text-end">{{ pesoC(r.v.base) }}</td><td class="text-end">{{ money(r.v.ot) }}</td><td class="text-end">{{ money(r.v.add) }}</td><td class="text-end">{{ money(r.v.ca) }}</td>
                    <td class="text-end">{{ money(r.v.gov, true) }}</td><td class="text-end">{{ money(r.v.less, true) }}</td><td class="text-end fw-bold">{{ pesoC(r.v.net) }}</td>
                  </template>
                  <td v-else colspan="7" class="text-muted">{{ r.st === "locked" ? "Kasama na sa isang payslip" : "Walang attendance sa araw na ito" }}</td>
                  <td class="text-end text-nowrap">
                    <template v-if="r.st === 'open'">
                      <button class="btn btn-sm btn-success me-1" @click="open('edit', r)">Bayaran</button>
                      <button v-if="r.slip" class="btn btn-sm btn-outline-secondary" title="Burahin ang dagdag at bawas" :aria-label="`Burahin ang dagdag at bawas ni ${r.employee.name}`" @click="open('undo', r)"><i class="bi bi-arrow-counterclockwise"></i></button>
                    </template>
                    <template v-else-if="r.st === 'paid'">
                      <span class="badge text-bg-success me-1">Bayad · {{ SOURCE_LABEL[r.slip.source] }}</span>
                      <button class="btn btn-sm btn-outline-secondary me-1" title="I-print" :aria-label="`I-print ang sahod ni ${r.employee.name}`" @click="printPayslip(r.slip, { businessName: auth.businessName, employee: r.employee })"><i class="bi bi-printer"></i></button>
                      <button class="btn btn-sm btn-outline-warning" title="Ibalik sa hindi pa bayad" :aria-label="`Ibalik sa hindi pa bayad si ${r.employee.name}`" @click="open('undo', r)"><i class="bi bi-arrow-counterclockwise"></i></button>
                    </template>
                  </td>
                </tr>
              </tbody>
              <tfoot class="fw-bold"><tr><td colspan="2">Kabuuan</td><td class="text-end">{{ pesoC(totals.base) }}</td><td class="text-end">{{ money(totals.ot) }}</td><td class="text-end">{{ money(totals.add) }}</td><td class="text-end">{{ money(totals.ca) }}</td><td class="text-end">{{ money(totals.gov, true) }}</td><td class="text-end">{{ money(totals.less, true) }}</td><td class="text-end">{{ pesoC(totals.net) }}</td><td></td></tr></tfoot>
            </table>
          </div>
        </div>
      </div>

      <div v-if="periodic.length" class="card border-0 shadow-sm rounded-4">
        <div class="card-body p-3">
          <div class="fw-semibold mb-2">May payslip <span class="fw-normal small text-muted">(tingin lang; babayaran sa payslip)</span></div>
          <div class="table-responsive">
            <table class="table table-sm align-middle small mb-0">
              <thead class="text-muted"><tr><th>Empleyado</th><th>Cutoff</th><th>Attendance</th><th class="text-end">Sahod ng araw</th><th>Payslip</th></tr></thead>
              <tbody>
                <tr v-for="r in periodic" :key="r.employee._id">
                  <td class="name-cell"><router-link :to="`/employees/${r.employee._id}?tab=payslips`" class="fw-semibold text-decoration-none">{{ r.employee.name }}</router-link><div class="text-muted">{{ rateLabel(r.employee) }}</div></td>
                  <td>{{ PAY_FREQ[r.employee.payFrequency] }}</td>
                  <td><span v-if="r.attendance" class="badge" :class="`text-bg-${ATT_STATUS[r.attendance.status][1]}`">{{ attLabel(r.attendance) }}</span><router-link v-else to="/attendance">I-mark</router-link></td>
                  <td class="text-end">{{ r.attendance ? pesoC(r.attendance.payC) : "–" }}</td>
                  <td>{{ r.payslip ? `${r.payslip.paid ? "Bayad" : "Nasa payslip"} · ${r.payslip.from} – ${r.payslip.to}` : "Wala pa" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p class="small text-muted mt-2 mb-0">Pagkabayad, itatala ang sahod sa Expenses (kategoryang Sahod), kaya huwag nang i-type doon ulit. Hindi gastos ang cash advance. Ang kinaltas na SSS, PhilHealth at Pag-IBIG ay ilagay sa Expenses kapag inihulog na.</p>
    </template>
    <div v-else-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>

    <SlipEditor v-if="modal === 'edit'" :title="`Sahod ni ${target.employee.name} · ${day}`" :slip="target.slip" :entries="entriesOf(target)" :loans="target.loans" :defaults="target.employee.defaults" payable :save="saveSlip" @close="modal = ''" />

    <AppModal v-if="modal === 'all'" :title="`Bayaran lahat (${openRows.length})`" icon="bi-cash-stack" @close="modal = ''">
      <p class="small">Babayaran ang {{ openRows.length }} hindi pa bayad sa {{ day }}. Kabuuan: <strong>{{ pesoC(openC) }}</strong>. Kasama ang mga naka-save na dagdag at bawas.</p>
      <PaySource :f="bulk" />
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-success btn-sm" :disabled="busy || !bulk.source || !openRows.length" @click="payAll">Bayaran lahat</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'undo'" :title="target.st === 'paid' ? 'Ibalik sa hindi pa bayad?' : 'Burahin ang dagdag at bawas?'" icon="bi-arrow-counterclockwise" @close="modal = ''">
      <p class="small mb-0 text-break">
        <strong>{{ target.employee.name }}</strong> · {{ day }}.
        <template v-if="target.st === 'paid'">Iva-void ang gastos sa Expenses, at ibabalik ang kaltas sa bale at ang pera sa drawer (kailangang bukas pa ang shift). Mabubura ang kasabay na cash advance.</template>
        <template v-else>Babalik sa sahod mula sa attendance.</template>
      </p>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Bumalik</button>
        <button class="btn btn-warning btn-sm" :disabled="busy" @click="undo">{{ target.st === "paid" ? "Ibalik" : "Burahin" }}</button>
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
