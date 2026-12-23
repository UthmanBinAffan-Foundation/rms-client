<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { PAY_FREQ, rateLabel, centsInput } from "../../utils/payroll.js";
import AppModal from "../../components/AppModal.vue";

// Mga empleyado ng aktibong branch (ADMIN). Hindi kailangan ng login ang empleyado.
const auth = useAuthStore();
const today = businessDay();
const rows = ref([]);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const modal = ref(""); // form | delete
const target = ref(null);
const busy = ref(false);
const mErr = ref("");
const f = reactive({});
const monthly = computed(() => f.payType === "PERIODIC" && f.rateType === "MONTHLY");

async function load() {
  loading.value = true;
  error.value = "";
  try { rows.value = (await api.get("/employees")).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
onMounted(load);

function openForm(e = null) {
  target.value = e;
  mErr.value = "";
  Object.assign(f, {
    name: e?.name || "", position: e?.position || "", contact: e?.contact || "", branch: e?.branch || auth.activeBranch?.id,
    payType: e?.payType || "DAILY", payFrequency: e?.payFrequency || "SEMI_MONTHLY", rateType: e?.rateType || "DAILY",
    dailyRate: centsInput(e?.dailyRateC), monthlyRate: centsInput(e?.monthlyRateC), workDaysPerMonth: e?.workDaysPerMonth || 26, otRate: e?.otRate ?? 1.25,
    defaultSss: centsInput(e?.defaultSssC), defaultPhilhealth: centsInput(e?.defaultPhilhealthC), defaultPagibig: centsInput(e?.defaultPagibigC),
    hireDate: e?.hireDate || "", expectedTimeIn: e?.expectedTimeIn || "", notes: e?.notes || "", active: e?.active ?? true,
  });
  modal.value = "form";
}
async function submit() {
  if (busy.value) return; // dobleng pindot
  busy.value = true;
  mErr.value = "";
  try {
    if (modal.value === "delete") {
      const { data } = await api.delete(`/employees/${target.value._id}`);
      flash.value = data.deactivated ? `Inactive na si ${target.value.name}. Nakatabi pa ang mga record niya.` : `Na-delete si ${target.value.name}.`;
    } else {
      await (target.value ? api.put(`/employees/${target.value._id}`, { ...f }) : api.post("/employees", { ...f }));
      flash.value = `Na-save si ${f.name}.`;
    }
    modal.value = "";
    await load();
  } catch (e) { mErr.value = errMsg(e); } finally { busy.value = false; }
}
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-people me-2"></i>Employees</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <button class="btn btn-primary btn-sm ms-auto" @click="openForm()"><i class="bi bi-person-plus me-1"></i>Bagong Empleyado</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success alert-dismissible py-2 small" role="status">{{ flash }}<button type="button" class="btn-close p-2" aria-label="Isara" @click="flash = ''"></button></div>

    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div v-if="loading && !rows.length" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted small py-4">Wala pang empleyado. Pindutin ang "Bagong Empleyado".</div>
        <div v-else class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="text-muted"><tr><th>Pangalan</th><th>Bayad</th><th class="text-end">Rate</th><th class="text-center">Pasok (buwang ito)</th><th class="text-end">Sahod (buwang ito)</th><th class="text-end">Bale</th><th></th></tr></thead>
            <tbody>
              <tr v-for="e in rows" :key="e._id">
                <td class="name-cell"><router-link :to="`/employees/${e._id}`" class="fw-semibold text-decoration-none">{{ e.name }}</router-link> <span v-if="!e.active" class="badge text-bg-secondary">Inactive</span><div class="text-muted">{{ e.position }}</div></td>
                <td>{{ e.payType === "DAILY" ? "Araw-araw" : PAY_FREQ[e.payFrequency] }}</td>
                <td class="text-end text-nowrap">{{ rateLabel(e) }}</td>
                <td class="text-center">{{ e.monthDays }}</td>
                <td class="text-end">{{ pesoC(e.monthPayC) }}</td>
                <td class="text-end" :class="e.loanBalanceC ? 'text-danger fw-semibold' : 'text-muted'">{{ e.loanBalanceC ? pesoC(e.loanBalanceC) : "–" }}</td>
                <td class="text-end text-nowrap">
                  <router-link :to="`/employees/${e._id}`" class="btn btn-sm btn-outline-success me-1" :title="`Attendance, sahod at bale ni ${e.name}`" :aria-label="`Attendance, sahod at bale ni ${e.name}`"><i class="bi bi-wallet2"></i></router-link>
                  <button class="btn btn-sm btn-outline-primary me-1" title="Edit" :aria-label="`I-edit si ${e.name}`" @click="openForm(e)"><i class="bi bi-pencil"></i></button>
                  <button v-if="e.active" class="btn btn-sm btn-outline-danger" title="Delete" :aria-label="`I-delete si ${e.name}`" @click="target = e; mErr = ''; modal = 'delete'"><i class="bi bi-trash"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <AppModal v-if="modal === 'form'" :title="target ? `I-edit si ${target.name}` : 'Bagong Empleyado'" icon="bi-person-vcard" @close="modal = ''">
      <form id="empForm" class="row g-2" @submit.prevent="submit">
        <div class="col-7"><label class="form-label small fw-semibold" for="eName">Pangalan *</label><input id="eName" v-model.trim="f.name" maxlength="80" required class="form-control form-control-sm" /></div>
        <div class="col-5"><label class="form-label small fw-semibold" for="ePos">Posisyon</label><input id="ePos" v-model.trim="f.position" maxlength="60" class="form-control form-control-sm" placeholder="hal. Kahera" /></div>
        <div class="col-12">
          <div class="form-label small fw-semibold mb-1">Paano binabayaran? *</div>
          <div class="btn-group btn-group-sm w-100" role="group" aria-label="Paano binabayaran">
            <button type="button" class="btn" :class="f.payType === 'DAILY' ? 'btn-primary' : 'btn-outline-primary'" @click="f.payType = 'DAILY'">Araw-araw</button>
            <button type="button" class="btn" :class="f.payType === 'PERIODIC' ? 'btn-primary' : 'btn-outline-primary'" @click="f.payType = 'PERIODIC'">May payslip</button>
          </div>
          <div class="form-text">{{ f.payType === "DAILY" ? "Binabayaran sa Salary Table araw-araw." : "Lingguhan, kinsenas o buwanan: gagawa ng payslip mula sa attendance." }}</div>
        </div>
        <template v-if="f.payType === 'PERIODIC'">
          <div class="col-6"><label class="form-label small fw-semibold" for="eFreq">Cutoff</label><select id="eFreq" v-model="f.payFrequency" class="form-select form-select-sm"><option v-for="(l, k) in PAY_FREQ" :key="k" :value="k">{{ l }}</option></select></div>
          <div class="col-6"><label class="form-label small fw-semibold" for="eType">Sahod batay sa</label><select id="eType" v-model="f.rateType" class="form-select form-select-sm"><option value="DAILY">Daily rate</option><option value="MONTHLY">Monthly rate</option></select></div>
        </template>
        <div v-if="monthly" class="col-6"><label class="form-label small fw-semibold" for="eMonthly">Monthly rate (₱) *</label><input id="eMonthly" v-model="f.monthlyRate" type="number" min="0.01" step="0.01" required class="form-control form-control-sm" /></div>
        <div v-else class="col-6"><label class="form-label small fw-semibold" for="eDaily">Daily rate (₱) *</label><input id="eDaily" v-model="f.dailyRate" type="number" min="0" step="0.01" required class="form-control form-control-sm" /></div>
        <div v-if="monthly" class="col-6"><label class="form-label small fw-semibold" for="eDays">Araw ng pasok kada buwan</label><input id="eDays" v-model="f.workDaysPerMonth" type="number" min="1" max="31" class="form-control form-control-sm" /><div class="form-text">Kada araw = monthly ÷ bilang na ito</div></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eOt">OT rate (×)</label><input id="eOt" v-model="f.otRate" type="number" min="0" max="5" step="0.05" class="form-control form-control-sm" /></div>
        <div v-if="target" class="col-12 form-text mt-0">Ang bagong rate ay para sa mga susunod na ima-mark. Hindi nagbabago ang mga naka-mark nang araw.</div>

        <div class="col-12 small fw-semibold mt-2">Karaniwang kaltas <span class="fw-normal text-muted">(optional)</span></div>
        <div class="col-4"><label class="form-label small" for="eSss">SSS</label><input id="eSss" v-model="f.defaultSss" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="ePh">PhilHealth</label><input id="ePh" v-model="f.defaultPhilhealth" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="ePi">Pag-IBIG</label><input id="ePi" v-model="f.defaultPagibig" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>

        <div class="col-6"><label class="form-label small fw-semibold" for="eContact">Contact</label><input id="eContact" v-model.trim="f.contact" maxlength="40" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eTime">Oras ng pasok</label><input id="eTime" v-model="f.expectedTimeIn" type="time" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eHire">Nagsimula</label><input id="eHire" v-model="f.hireDate" type="date" :max="today" class="form-control form-control-sm" /></div>
        <div v-if="auth.branches.length > 1" class="col-6"><label class="form-label small fw-semibold" for="eBranch">Branch</label><select id="eBranch" v-model="f.branch" class="form-select form-select-sm"><option v-for="b in auth.branches" :key="b.id" :value="b.id">{{ b.name }}</option></select></div>
        <div class="col-12"><label class="form-label small fw-semibold" for="eNotes">Notes</label><input id="eNotes" v-model.trim="f.notes" maxlength="200" class="form-control form-control-sm" /></div>
        <div v-if="target" class="col-12"><div class="form-check form-switch"><input id="eActive" v-model="f.active" class="form-check-input" type="checkbox" /><label class="form-check-label small" for="eActive">Active</label></div></div>
      </form>
      <div v-if="mErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ mErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = ''">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="empForm" :disabled="busy">I-save</button>
      </template>
    </AppModal>

    <AppModal v-if="modal === 'delete'" title="I-delete ang empleyado?" icon="bi-trash" @close="modal = ''">
      <p class="small mb-0 text-break"><strong>{{ target.name }}</strong>. Kapag may attendance, sahod o bale na siya, magiging inactive lang para hindi mawala ang mga record.</p>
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
