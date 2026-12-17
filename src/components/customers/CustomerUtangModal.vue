<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC, newKey } from "../../utils/qty.js";
import { PAYMENT_LABELS, LEDGER_LABELS } from "../../utils/labels.js";
import { businessDay } from "../../utils/phTime.js";
import { printElement } from "../../utils/print.js";
import AppModal from "../AppModal.vue";

// Utang history: kailan umutang at kailan nagbayad (statement), kung bayad na ang bawat utang,
// at dito na rin ang pagtanggap ng bayad at adjustment.
const props = defineProps({ customerId: { type: String, required: true } });
const emit = defineEmits(["close", "changed"]);
const auth = useAuthStore();
const isAdmin = auth.can("customers.credit.manage");
const canCollect = auth.can("customers.collect");

const c = ref(null);
const st = ref(null);
const stF = reactive({ from: "", to: businessDay() });
const stEl = ref(null);
const err = ref("");
const notice = ref("");

const mode = ref(""); // "" | pay | adjust
const busy = ref(false);
const fErr = ref("");
const pay = reactive({ amount: "", method: "CASH", reference: "", notes: "", key: "" });
const adj = reactive({ direction: "ADD", amount: "", reason: "", key: "" });

const methods = computed(() => ["CASH", ...(auth.settings.enabledPaymentMethods || []).filter((m) => m !== "CASH" && m !== "CREDIT")]);
const fmtDay = (d) => new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" });
const fmtTime = (d) => new Date(d).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", timeStyle: "short" });

async function load() {
  err.value = "";
  try {
    c.value = (await api.get(`/customers/${props.customerId}`)).data;
    await loadStatement();
  } catch (e) {
    err.value = errMsg(e);
  }
}
async function loadStatement() {
  st.value = (await api.get(`/customers/${props.customerId}/statement`, { params: { from: stF.from || undefined, to: stF.to || undefined } })).data;
}
async function showStatement() {
  try {
    await loadStatement();
  } catch (e) {
    err.value = errMsg(e);
  }
}

function openForm(kind) {
  fErr.value = "";
  notice.value = "";
  mode.value = kind;
  if (kind === "pay") Object.assign(pay, { amount: "", method: "CASH", reference: "", notes: "", key: newKey() });
  if (kind === "adjust") Object.assign(adj, { direction: "ADD", amount: "", reason: "", key: newKey() });
  setTimeout(() => document.getElementById(kind === "pay" ? "uPayAmt" : "uAdjAmt")?.focus(), 0);
}

async function submit() {
  busy.value = true;
  fErr.value = "";
  try {
    if (mode.value === "pay") {
      await api.post(`/customers/${props.customerId}/payments`, { amount: pay.amount, method: pay.method, reference: pay.reference, notes: pay.notes }, { headers: { "Idempotency-Key": pay.key } });
      notice.value = `Natanggap ang bayad na ${pesoC(Math.round(Number(pay.amount) * 100))} (${PAYMENT_LABELS[pay.method] || pay.method}).`;
    } else {
      await api.post(`/customers/${props.customerId}/adjustments`, { direction: adj.direction, amount: adj.amount, reason: adj.reason }, { headers: { "Idempotency-Key": adj.key } });
      notice.value = "Na-record ang adjustment.";
    }
    mode.value = "";
    stF.to = businessDay();
    await load();
    emit("changed");
  } catch (e) {
    fErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
const printStatement = () => printElement(stEl.value, 80);
onMounted(load);
</script>

<template>
  <AppModal :title="`Utang history — ${c?.name || ''}`" icon="bi-journal-text" size="modal-lg" @close="emit('close')">
    <div v-if="!c && !err" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></div>
    <div v-if="err" class="alert alert-danger small py-2">{{ err }}</div>
    <template v-if="c">
      <div class="row g-2 mb-2">
        <div class="col-6">
          <div class="small text-muted">{{ c.balanceC < 0 ? "Sobrang bayad" : "Utang ngayon" }}</div>
          <div class="fs-5 fw-bold" :class="c.balanceC > 0 ? 'text-danger' : 'text-success'">{{ pesoC(Math.abs(c.balanceC)) }}</div>
        </div>
        <div class="col-6">
          <div class="small text-muted">Credit limit</div>
          <div class="fw-bold">{{ c.creditLimitC ? pesoC(c.creditLimitC) : "Bawal mag-utang" }}</div>
          <div v-if="c.creditLimitC" class="small text-muted">Pwede pa: {{ pesoC(Math.max(0, c.creditLimitC - c.balanceC)) }}</div>
        </div>
      </div>

      <div class="d-flex flex-wrap gap-2 mb-2">
        <button v-if="canCollect" class="btn btn-success btn-sm" :class="{ active: mode === 'pay' }" :disabled="!c.active || c.balanceC <= 0" @click="openForm('pay')"><i class="bi bi-cash me-1"></i>Tumanggap ng bayad</button>
        <button v-if="isAdmin" class="btn btn-outline-secondary btn-sm" :class="{ active: mode === 'adjust' }" :disabled="!c.active" @click="openForm('adjust')"><i class="bi bi-sliders me-1"></i>Adjustment</button>
        <span v-if="!c.active" class="badge text-bg-secondary align-self-center">Na-delete</span>
      </div>
      <div v-if="notice" class="alert alert-success small py-2">{{ notice }}</div>

      <form v-if="mode" id="uForm" class="border rounded-3 p-2 mb-3 bg-body-tertiary" @submit.prevent="submit">
        <template v-if="mode === 'pay'">
          <div class="fw-semibold small mb-1">Tumanggap ng bayad <span class="fw-normal text-muted">· utang {{ pesoC(c.balanceC) }}</span></div>
          <div class="row g-2">
            <div class="col-6 col-md-4">
              <label class="form-label small mb-0" for="uPayAmt">Halaga (₱)</label>
              <input id="uPayAmt" v-model="pay.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" />
              <button type="button" class="btn btn-link btn-sm p-0" @click="pay.amount = String(c.balanceC / 100)">Buong utang</button>
            </div>
            <div class="col-6">
              <label class="form-label small mb-0" for="uPayMethod">Paraan</label>
              <select id="uPayMethod" v-model="pay.method" class="form-select form-select-sm"><option v-for="m in methods" :key="m" :value="m">{{ PAYMENT_LABELS[m] || m }}</option></select>
            </div>
            <div v-if="pay.method !== 'CASH'" class="col-6 col-md-5"><label class="form-label small mb-0" for="uPayRef">Reference no.</label><input id="uPayRef" v-model.trim="pay.reference" class="form-control form-control-sm" /></div>
            <div class="col-12 col-md"><label class="form-label small mb-0" for="uPayNotes">Notes</label><input id="uPayNotes" v-model.trim="pay.notes" class="form-control form-control-sm" /></div>
          </div>
          <div v-if="pay.method === 'CASH'" class="small text-muted mt-1">Ang cash ay papasok sa drawer ng bukas mong shift.</div>
        </template>
        <template v-else>
          <div class="fw-semibold small mb-1">Adjustment ng utang</div>
          <div class="btn-group w-100 mb-2" role="group" aria-label="Dagdag o bawas">
            <input id="uAdjAdd" v-model="adj.direction" type="radio" class="btn-check" value="ADD" />
            <label class="btn btn-outline-danger btn-sm" for="uAdjAdd">Dagdag utang (hal. lumang utang)</label>
            <input id="uAdjDed" v-model="adj.direction" type="radio" class="btn-check" value="DEDUCT" />
            <label class="btn btn-outline-success btn-sm" for="uAdjDed">Bawas (write-off / pagtama)</label>
          </div>
          <div class="row g-2">
            <div class="col-5 col-md-4"><label class="form-label small mb-0" for="uAdjAmt">Halaga (₱)</label><input id="uAdjAmt" v-model="adj.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
            <div class="col-7 col-md-8"><label class="form-label small mb-0" for="uAdjReason">Dahilan</label><input id="uAdjReason" v-model.trim="adj.reason" class="form-control form-control-sm" placeholder="hal. Utang sa lumang notebook" /></div>
          </div>
          <div class="small text-muted mt-1">Hindi ito gumagalaw sa cash drawer.</div>
        </template>
        <div v-if="fErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ fErr }}</div>
        <div class="d-flex justify-content-end gap-2 mt-2">
          <button type="button" class="btn btn-light btn-sm" @click="mode = ''">Kanselahin</button>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">
            <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>{{ mode === "pay" ? "Tanggapin ang bayad" : "I-save ang adjustment" }}
          </button>
        </div>
      </form>

      <div class="d-flex flex-wrap align-items-end gap-2 mb-2">
        <div class="fw-semibold small w-100">Kailan umutang at kailan nagbayad</div>
        <div><label class="form-label small mb-0" for="uFrom">Mula</label><input id="uFrom" v-model="stF.from" type="date" class="form-control form-control-sm" /></div>
        <div><label class="form-label small mb-0" for="uTo">Hanggang</label><input id="uTo" v-model="stF.to" type="date" class="form-control form-control-sm" /></div>
        <button class="btn btn-outline-primary btn-sm" @click="showStatement">Ipakita</button>
        <button class="btn btn-outline-secondary btn-sm" :disabled="!st" @click="printStatement"><i class="bi bi-printer me-1"></i>I-print</button>
      </div>
      <div v-if="st" ref="stEl" class="statement">
        <div class="d-none d-print-block text-center fw-bold">{{ auth.businessName }}</div>
        <div class="d-none d-print-block text-center">Statement of Account — {{ c.name }}</div>
        <div class="d-none d-print-block text-center small">{{ st.from || "simula" }} hanggang {{ st.to || "ngayon" }}</div>
        <div class="table-responsive">
          <table class="table table-sm small align-middle mb-0">
            <thead class="text-muted"><tr><th>Petsa</th><th>Uri</th><th class="text-end">Utang</th><th class="text-end">Bayad / bawas</th><th class="text-end">Balanse</th></tr></thead>
            <tbody>
              <tr class="text-muted"><td colspan="4">Panimulang balanse</td><td class="text-end">{{ pesoC(st.openingC) }}</td></tr>
              <tr v-if="!st.rows.length"><td colspan="5" class="text-center text-muted py-3">Walang utang o bayad sa petsang ito.</td></tr>
              <tr v-for="r in st.rows" :key="r._id">
                <td class="text-nowrap">{{ fmtDay(r.at) }}<div class="text-muted">{{ fmtTime(r.at) }}</div></td>
                <td>
                  {{ LEDGER_LABELS[r.type] }}<span v-if="r.method && r.type === 'PAYMENT'"> · {{ PAYMENT_LABELS[r.method] || r.method }}</span>
                  <div v-if="r.refNo || r.reference" class="text-muted">{{ r.refNo || r.reference }}</div>
                  <div v-if="r.notes" class="text-muted">{{ r.notes }}</div>
                  <div v-if="r.debitC" class="mt-1">
                    <span v-if="r.unpaidC === 0" class="badge text-bg-success"><i class="bi bi-check-circle me-1"></i>Bayad na<span v-if="r.paidAt" class="fw-normal"> · {{ fmtDay(r.paidAt) }}</span></span>
                    <span v-else-if="r.unpaidC < r.debitC" class="badge text-bg-warning"><i class="bi bi-hourglass-split me-1"></i>Kulang pa {{ pesoC(r.unpaidC) }}</span>
                    <span v-else class="badge text-bg-danger"><i class="bi bi-exclamation-circle me-1"></i>Hindi pa bayad</span>
                  </div>
                </td>
                <td class="text-end text-nowrap text-danger">{{ r.debitC ? pesoC(r.debitC) : "" }}</td>
                <td class="text-end text-nowrap text-success">{{ r.creditC ? pesoC(r.creditC) : "" }}</td>
                <td class="text-end text-nowrap fw-semibold">{{ pesoC(r.runningC) }}</td>
              </tr>
            </tbody>
            <tfoot class="fw-bold">
              <tr><td colspan="2">Kabuuan</td><td class="text-end">{{ pesoC(st.chargesC) }}</td><td class="text-end">{{ pesoC(st.creditsC) }}</td><td class="text-end">{{ pesoC(st.endingC) }}</td></tr>
            </tfoot>
          </table>
        </div>
      </div>
    </template>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Isara</button>
    </template>
  </AppModal>
</template>

<style scoped>
/* Sa phone: siksikin para kasya ang 5 column nang walang pahalang na scroll */
@media (max-width: 575.98px) {
  .statement :deep(table) { font-size: 0.75rem; }
  .statement :deep(th), .statement :deep(td) { padding-left: 0.15rem; padding-right: 0.15rem; }
}
</style>
