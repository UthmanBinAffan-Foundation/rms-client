<script setup>
import { ref, reactive, computed } from "vue";
import api, { errMsg } from "../services/api.js";
import { offline, flushQueue } from "../offline/index.js";
import { useAuthStore } from "../stores/auth.js";
import { pesoC } from "../utils/qty.js";
import { PAYMENT_LABELS, CASH_MOVEMENT_LABELS } from "../utils/labels.js";
import { printElement } from "../utils/print.js";
import CashDrawerButton from "./CashDrawerButton.vue";

// Detalye ng isang shift: kabuuan, galaw ng pera, cash in/out, at pagsara (bilang ng cash).
const props = defineProps({
  shift: { type: Object, required: true },
  canPayout: { type: Boolean, default: false },
});
const emit = defineEmits(["changed"]);
const auth = useAuthStore();

const isOpen = computed(() => props.shift.status === "OPEN");
const s = computed(() => props.shift.summary || {});
const types = computed(() => (auth.can("cash.movement") || props.canPayout ? ["CASH_IN", "CASH_OUT", "PAYOUT"] : ["CASH_IN"]));
const mv = reactive({ type: "CASH_IN", amount: "", reason: "", busy: false, err: "" });
const close = reactive({ counted: "", reason: "", busy: false, err: "", show: false });
const reportEl = ref(null);

const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—");
const countedC = computed(() => Math.round((Number(close.counted) || 0) * 100));
const previewVarC = computed(() => (close.counted === "" ? null : countedC.value - (s.value.expectedC || 0)));

async function addMovement() {
  mv.busy = true;
  mv.err = "";
  try {
    await api.post(`/cash-sessions/${props.shift._id}/movements`, { type: mv.type, amount: mv.amount, reason: mv.reason });
    mv.amount = "";
    mv.reason = "";
    emit("changed");
  } catch (e) {
    mv.err = errMsg(e);
  } finally {
    mv.busy = false;
  }
}

async function closeShift() {
  close.busy = true;
  close.err = "";
  // Ipadala muna ang offline na benta ng shift na ito (para tama ang expected cash)
  const mine = () => offline.items.filter((i) => i.status === "PENDING" && i.body?.offline?.session === props.shift._id).length;
  if (mine()) {
    await flushQueue();
    if (mine()) {
      close.err = `May ${mine()} offline na benta pa ang shift na ito na hindi naipapadala. Kumonekta sa internet at subukan ulit.`;
      close.busy = false;
      return;
    }
    close.err = "Naipadala ang mga offline na benta. Tingnan ulit ang expected cash bago isara.";
    close.busy = false;
    emit("changed", "synced");
    return;
  }
  try {
    await api.post(`/cash-sessions/${props.shift._id}/close`, { counted: close.counted, varianceReason: close.reason });
    close.show = false;
    emit("changed", "closed");
  } catch (e) {
    close.err = errMsg(e);
  } finally {
    close.busy = false;
  }
}

const printReport = () => printElement(reportEl.value, 58);
</script>

<template>
  <div>
    <div class="row g-3">
      <div class="col-lg-6">
        <div ref="reportEl" class="shift-report">
          <div class="fw-bold text-center d-none d-print-block">{{ auth.businessName }}</div>
          <div class="d-flex justify-content-between small text-muted mb-2">
            <span><i class="bi bi-person me-1"></i>{{ shift.cashierName }}</span>
            <span>{{ isOpen ? "BUKAS" : "SARADO" }}</span>
          </div>
          <div class="small text-muted mb-2">Bukas: {{ fmtDate(shift.openedAt) }}<span v-if="!isOpen"> · Sarado: {{ fmtDate(shift.closedAt) }}</span></div>
          <table class="table table-sm small mb-2">
            <tbody>
              <tr><td>Opening float</td><td class="text-end">{{ pesoC(s.openingFloatC) }}</td></tr>
              <tr><td>+ Cash na benta</td><td class="text-end">{{ pesoC(s.cashSalesC) }}</td></tr>
              <tr v-if="s.cashCollectionsC"><td>+ Bayad sa utang (cash)</td><td class="text-end">{{ pesoC(s.cashCollectionsC) }}</td></tr>
              <tr><td>− Cash refunds / void</td><td class="text-end">{{ pesoC(s.cashRefundsC) }}</td></tr>
              <tr><td>+ Cash in</td><td class="text-end">{{ pesoC(s.cashInC) }}</td></tr>
              <tr><td>− Cash out / remit</td><td class="text-end">{{ pesoC(s.cashOutC) }}</td></tr>
              <tr><td>− Payouts</td><td class="text-end">{{ pesoC(s.payoutsC) }}</td></tr>
              <tr v-if="s.expensesC"><td>− Expenses (galing sa drawer)</td><td class="text-end">{{ pesoC(s.expensesC) }}</td></tr>
              <tr v-if="s.employeeOutC"><td>− Sahod at bale</td><td class="text-end">{{ pesoC(s.employeeOutC) }}</td></tr>
              <tr v-if="s.employeeInC"><td>+ Bayad sa bale / ibinalik na sahod</td><td class="text-end">{{ pesoC(s.employeeInC) }}</td></tr>
              <tr class="fw-bold"><td>Dapat na cash sa drawer</td><td class="text-end">{{ pesoC(s.expectedC) }}</td></tr>
              <template v-if="!isOpen">
                <tr><td>Nabilang</td><td class="text-end">{{ pesoC(shift.countedC) }}</td></tr>
                <tr class="fw-bold" :class="shift.varianceC < 0 ? 'text-danger' : shift.varianceC > 0 ? 'text-primary' : 'text-success'">
                  <td>{{ shift.varianceC < 0 ? "Kulang" : shift.varianceC > 0 ? "Sobra" : "Tugma" }}</td><td class="text-end">{{ pesoC(Math.abs(shift.varianceC)) }}</td>
                </tr>
                <tr v-if="shift.varianceReason"><td colspan="2" class="text-muted">Dahilan: {{ shift.varianceReason }}</td></tr>
              </template>
            </tbody>
          </table>
          <div class="small fw-semibold">Lahat ng bayad (net)</div>
          <table class="table table-sm small mb-2">
            <tbody>
              <tr v-for="(c, m) in s.byMethod" :key="m"><td>{{ PAYMENT_LABELS[m] || m }}</td><td class="text-end">{{ pesoC(c) }}</td></tr>
              <tr class="fw-semibold"><td>Net sales ({{ s.salesCount }} benta<span v-if="s.voidCount">, {{ s.voidCount }} void</span>)</td><td class="text-end">{{ pesoC(s.netSalesC) }}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <CashDrawerButton v-if="isOpen" reason="Cash Shift" />
          <router-link :to="{ path: '/sales', query: { session: shift._id } }" class="btn btn-outline-secondary btn-sm"><i class="bi bi-receipt-cutoff me-1"></i>Mga benta</router-link>
          <button class="btn btn-outline-secondary btn-sm" @click="printReport"><i class="bi bi-printer me-1"></i>I-print</button>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="small fw-semibold mb-1">Galaw ng pera (hindi benta)</div>
        <ul class="list-group list-group-flush small mb-3">
          <li v-if="!shift.movements?.length" class="list-group-item text-muted px-0">Wala pa.</li>
          <li v-for="m in shift.movements" :key="m._id" class="list-group-item px-0 d-flex justify-content-between">
            <span class="text-break me-2" style="min-width: 0"><span class="fw-semibold">{{ CASH_MOVEMENT_LABELS[m.type] }}</span> · {{ m.reason }} <span class="text-muted">({{ m.createdByName }})</span></span>
            <span class="text-nowrap" :class="['CASH_IN', 'EXPENSE_VOID', 'EMPLOYEE_IN'].includes(m.type) ? 'text-success' : 'text-danger'">{{ ['CASH_IN', 'EXPENSE_VOID', 'EMPLOYEE_IN'].includes(m.type) ? "+" : "−" }}{{ pesoC(m.amountC) }}</span>
          </li>
        </ul>

        <template v-if="isOpen">
          <form class="border rounded-3 p-2 mb-3" @submit.prevent="addMovement">
            <div class="row g-2">
              <div class="col-5">
                <select v-model="mv.type" class="form-select form-select-sm" aria-label="Uri ng galaw">
                  <option v-for="t in types" :key="t" :value="t">{{ CASH_MOVEMENT_LABELS[t] }}</option>
                </select>
              </div>
              <div class="col-7"><input v-model="mv.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="Halaga (₱)" aria-label="Halaga" /></div>
              <div class="col-9"><input v-model.trim="mv.reason" class="form-control form-control-sm" placeholder="Dahilan (hal. dagdag barya, yelo)" aria-label="Dahilan" /></div>
              <div class="col-3"><button class="btn btn-outline-primary btn-sm w-100" :disabled="mv.busy">Idagdag</button></div>
            </div>
            <div v-if="mv.err" class="alert alert-danger small py-1 mt-2 mb-0">{{ mv.err }}</div>
          </form>

          <button v-if="!close.show" class="btn btn-danger w-100" @click="close.show = true; close.err = ''"><i class="bi bi-door-closed me-1"></i>Isara ang shift</button>
          <form v-else class="border border-danger-subtle rounded-3 p-3" @submit.prevent="closeShift">
            <label class="form-label small fw-semibold" for="countedCash">Bilangin ang cash sa drawer (₱)</label>
            <input id="countedCash" v-model="close.counted" type="number" min="0" step="0.01" class="form-control form-control-lg" placeholder="0.00" />
            <div v-if="previewVarC !== null" class="mt-2 small" :class="previewVarC < 0 ? 'text-danger' : previewVarC > 0 ? 'text-primary' : 'text-success'">
              {{ previewVarC === 0 ? "Tugma sa dapat na cash." : `${previewVarC < 0 ? "Kulang" : "Sobra"} ng ${pesoC(Math.abs(previewVarC))}` }}
            </div>
            <input v-if="previewVarC" v-model.trim="close.reason" class="form-control form-control-sm mt-2" placeholder="Dahilan ng kulang / sobra" aria-label="Dahilan ng variance" />
            <div v-if="close.err" class="alert alert-danger small py-2 mt-2 mb-0">{{ close.err }}</div>
            <div class="d-flex gap-2 mt-3">
              <button type="button" class="btn btn-light btn-sm" @click="close.show = false">Bumalik</button>
              <button class="btn btn-danger btn-sm ms-auto" :disabled="close.busy || close.counted === ''">
                <span v-if="close.busy" class="spinner-border spinner-border-sm me-1"></span>Isara ang shift
              </button>
            </div>
          </form>
        </template>
      </div>
    </div>
  </div>
</template>
