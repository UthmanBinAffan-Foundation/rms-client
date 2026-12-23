<script setup>
import { reactive, ref, computed } from "vue";
import { errMsg } from "../../services/api.js";
import { pesoC } from "../../utils/qty.js";
import { ATT_STATUS, LOAN_KIND, attLabel, toCents, centsInput } from "../../utils/payroll.js";
import AppModal from "../AppModal.vue";
import PaySource from "./PaySource.vue";

// Dagdag at bawas sa sahod. Gamit ng Salary Table (isang araw, puwedeng bayaran agad)
// at ng payslip (maraming araw, may adjustment kada araw).
const props = defineProps({
  title: { type: String, required: true },
  slip: { type: Object, default: null },
  entries: { type: Array, required: true }, // [{ day, status, otHours, basePayC, otPayC, adjustmentC, remarks }]
  loans: { type: Array, default: () => [] }, // may balanse
  defaults: { type: Object, default: null }, // { sssC, philhealthC, pagibigC }
  perDay: { type: Boolean, default: false },
  payable: { type: Boolean, default: false },
  save: { type: Function, required: true }, // async (body, pay | null)
});
const emit = defineEmits(["close"]);
const s = props.slip || {};
const MONEY = ["mealAllowance", "otherAllowance", "bonus", "cashAdvance", "sss", "philhealth", "pagibig", "otherDeduction", "loanDeduction"];
const f = reactive({
  ...Object.fromEntries(MONEY.map((k) => [k, centsInput(s[`${k}C`])])),
  bonusRemarks: s.bonusRemarks || "", otherAllowanceRemarks: s.otherAllowanceRemarks || "", otherDeductionRemarks: s.otherDeductionRemarks || "",
  loan: s.loan || "",
  entries: props.entries.map((e) => ({ day: e.day, adjustment: centsInput(e.adjustmentC), remarks: e.remarks || "" })),
});
const pay = reactive({ source: "", session: "", method: "CASH" });
const err = ref("");
const busy = ref(false);

const baseC = props.entries.reduce((t, e) => t + e.basePayC, 0);
const otC = props.entries.reduce((t, e) => t + (e.otPayC || 0), 0);
const netC = computed(() => baseC + f.entries.reduce((t, e) => t + toCents(e.adjustment), 0)
  + toCents(f.mealAllowance) + toCents(f.otherAllowance) + toCents(f.bonus) + toCents(f.cashAdvance)
  - toCents(f.sss) - toCents(f.philhealth) - toCents(f.pagibig) - toCents(f.otherDeduction) - (f.loan ? toCents(f.loanDeduction) : 0));
const hasDefaults = computed(() => props.defaults && Object.values(props.defaults).some(Boolean));
const useDefaults = () => Object.assign(f, { sss: centsInput(props.defaults.sssC), philhealth: centsInput(props.defaults.philhealthC), pagibig: centsInput(props.defaults.pagibigC) });

async function submit(withPay) {
  if (busy.value) return; // dobleng pindot
  err.value = "";
  busy.value = true;
  try {
    const { entries, ...rest } = f;
    await props.save({ ...rest, loan: f.loan || null, loanDeduction: f.loan ? f.loanDeduction : 0, ...(props.perDay ? { entries } : {}) }, withPay ? { ...pay } : null);
  } catch (e) { err.value = errMsg(e); } finally { busy.value = false; }
}
</script>

<template>
  <AppModal :title="title" icon="bi-cash" :size="perDay ? 'modal-lg' : ''" @close="emit('close')">
    <div v-if="perDay" class="table-responsive mb-3" style="max-height: 280px">
      <table class="table table-sm small align-middle mb-0">
        <thead class="text-muted"><tr><th>Petsa</th><th>Status</th><th class="text-end">Sahod</th><th style="min-width: 100px">+ / − (₱)</th><th style="min-width: 130px">Dahilan</th></tr></thead>
        <tbody>
          <tr v-for="(e, i) in entries" :key="e.day">
            <td class="text-nowrap">{{ e.day }}</td><td>{{ attLabel(e) }}</td><td class="text-end">{{ pesoC(e.basePayC) }}</td>
            <td><input v-model="f.entries[i].adjustment" type="number" step="0.01" class="form-control form-control-sm" :aria-label="`Adjustment ${e.day}`" /></td>
            <td><input v-model.trim="f.entries[i].remarks" maxlength="120" class="form-control form-control-sm" :aria-label="`Dahilan ${e.day}`" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="d-flex justify-content-between small p-2 rounded bg-body-tertiary mb-2">
      <span>Sahod <span class="badge" :class="`text-bg-${ATT_STATUS[entries[0].status][1]}`">{{ attLabel(entries[0]) }}</span><span v-if="otC" class="text-muted"> kasama ang OT na {{ pesoC(otC) }}</span></span><strong>{{ pesoC(baseC) }}</strong>
    </div>

    <div class="row g-2">
      <div class="col-12 small fw-semibold text-success">Dagdag</div>
      <div v-if="perDay" class="col-6 col-md-3"><label class="form-label small" for="seMeal">Meal allowance</label><input id="seMeal" v-model="f.mealAllowance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-6" :class="perDay ? 'col-md-3' : 'col-md-4'"><label class="form-label small" for="seBonus">Bonus</label><input id="seBonus" v-model="f.bonus" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-6" :class="perDay ? 'col-md-3' : 'col-md-4'"><label class="form-label small" for="seAllow">Allowance</label><input id="seAllow" v-model="f.otherAllowance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-6" :class="perDay ? 'col-md-3' : 'col-md-4'"><label class="form-label small" for="seCa">Cash advance</label><input id="seCa" v-model="f.cashAdvance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div v-if="toCents(f.cashAdvance) > 0" class="col-12 form-text mt-1">Kasama sa iaabot, at magiging bale na {{ pesoC(toCents(f.cashAdvance)) }} pagkabayad.</div>

      <div class="col-12 small fw-semibold text-danger mt-3 d-flex">Bawas <span class="fw-normal text-muted ms-1">(optional)</span><button v-if="hasDefaults" type="button" class="btn btn-link btn-sm p-0 ms-auto" @click="useDefaults">Gamitin ang karaniwang kaltas</button></div>
      <div class="col-4"><label class="form-label small" for="seSss">SSS</label><input id="seSss" v-model="f.sss" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-4"><label class="form-label small" for="sePh">PhilHealth</label><input id="sePh" v-model="f.philhealth" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-4"><label class="form-label small" for="sePi">Pag-IBIG</label><input id="sePi" v-model="f.pagibig" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-8">
        <label class="form-label small" for="seLoan">Kaltas sa bale</label>
        <select id="seLoan" v-model="f.loan" class="form-select form-select-sm" :disabled="!loans.length">
          <option value="">{{ loans.length ? "Wala" : "Walang bale na may balanse" }}</option>
          <option v-for="l in loans" :key="l._id" :value="l._id">{{ LOAN_KIND[l.kind][0] }} {{ l.day }} · balanse {{ pesoC(l.balanceC) }}</option>
        </select>
      </div>
      <div class="col-4"><label class="form-label small" for="seLoanAmt">Halaga</label><input id="seLoanAmt" v-model="f.loanDeduction" type="number" min="0" step="0.01" class="form-control form-control-sm" :disabled="!f.loan" /></div>
      <div class="col-4"><label class="form-label small" for="seOther">Ibang bawas</label><input id="seOther" v-model="f.otherDeduction" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
      <div class="col-8"><label class="form-label small" for="seOtherR">Dahilan</label><input id="seOtherR" v-model.trim="f.otherDeductionRemarks" maxlength="120" class="form-control form-control-sm" placeholder="hal. kulang sa kaha" /></div>
    </div>

    <div class="d-flex justify-content-between align-items-center mt-3 p-2 rounded bg-body-tertiary"><span class="fw-semibold">Iaabot (net)</span><span class="fs-5 fw-bold" :class="netC < 0 ? 'text-danger' : 'text-success'">{{ pesoC(netC) }}</span></div>
    <PaySource v-if="payable" class="mt-3" :f="pay" />
    <div v-if="err" class="alert alert-danger small py-2 mt-2 mb-0" role="alert">{{ err }}</div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Kanselahin</button>
      <button class="btn btn-sm" :class="payable ? 'btn-outline-primary' : 'btn-primary'" :disabled="busy || netC < 0" @click="submit(false)">{{ payable ? "I-save lang" : "I-save" }}</button>
      <button v-if="payable" class="btn btn-success btn-sm" :disabled="busy || netC < 0 || !pay.source" @click="submit(true)">Bayaran</button>
    </template>
  </AppModal>
</template>

<style scoped>
td.text-end { white-space: nowrap; }
</style>
