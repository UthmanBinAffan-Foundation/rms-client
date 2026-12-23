<script setup>
// ============================================================================
// Cash Count — bilangin ang aktwal na laman ng kaha ng bukas na shift.
//  1) Panimulang pera = opening float ng shift (galing sa pag-open)
//  2) Bilangin ang kaha (kada denomination o kabuuan lang)
//  Dapat na laman = panimula + cash na pumasok − cash na lumabas → Tugma / Kulang / Sobra
// Puwedeng magbilang kahit kailan habang bukas ang shift (hindi ito nagsasara),
// o isara na ang shift gamit ang bilang na ito.
// ============================================================================
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";

const auth = useAuthStore();
const manage = auth.can("cash.session.manage");
const shift = ref(null);        // detalye ng napiling shift (may summary, counts, denoms)
const choices = ref([]);        // mga bukas na shift sa branch (admin)
const pickedId = ref("");
const loading = ref(true);
const refreshing = ref(false);
const error = ref("");
const saved = ref("");
const saving = ref("");
const showHist = ref(true);

const form = reactive({ mode: "denoms", qty: {}, total: "", note: "" });
const denomLabel = (v) => (v < 100 ? `${v}¢` : `₱${(v / 100).toLocaleString("en-PH")}`);
const fmt = (d) => (d ? new Date(d).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) : "");

function resetForm() {
  form.qty = Object.fromEntries((shift.value?.denoms || []).map((v) => [v, ""]));
  form.total = "";
  form.note = "";
}

async function loadShift(id) {
  shift.value = id ? (await api.get(`/cash-sessions/${id}`)).data : null;
}
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [cur, list] = await Promise.all([
      api.get("/cash-sessions/current"),
      manage ? api.get("/cash-sessions/open-list") : Promise.resolve({ data: [] }),
    ]);
    const mine = cur.data.session && !cur.data.otherBranch ? cur.data.session : null;
    choices.value = list.data;
    if (!pickedId.value || !list.data.some((s) => s._id === pickedId.value)) pickedId.value = mine?._id || list.data[0]?._id || "";
    if (mine && pickedId.value === mine._id) shift.value = mine;
    else await loadShift(pickedId.value);
    resetForm();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
// I-refresh ang dapat na laman (may bagong benta) nang hindi binubura ang nabilang
async function refresh() {
  if (!shift.value) return;
  refreshing.value = true;
  try { await loadShift(shift.value._id); } catch (e) { error.value = errMsg(e); } finally { refreshing.value = false; }
}
async function pick() {
  saved.value = "";
  loading.value = true;
  try { await loadShift(pickedId.value); resetForm(); } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
onMounted(load);

const sum = computed(() => shift.value?.summary || {});
const cashIn = computed(() => (sum.value.cashSalesC || 0) + (sum.value.cashCollectionsC || 0) + (sum.value.cashInC || 0) + (sum.value.employeeInC || 0));
const cashOut = computed(() => (sum.value.cashRefundsC || 0) + (sum.value.cashOutC || 0) + (sum.value.payoutsC || 0) + (sum.value.expensesC || 0) + (sum.value.employeeOutC || 0));
const expected = computed(() => sum.value.expectedC || 0);
const fromDenoms = computed(() => (shift.value?.denoms || []).reduce((t, v) => t + v * (Number(form.qty[v]) || 0), 0));
const counted = computed(() => {
  if (form.mode === "denoms") return Object.values(form.qty).some((n) => n !== "" && n !== null) ? fromDenoms.value : null;
  return form.total === "" || form.total === null ? null : Math.round(Number(form.total) * 100);
});
const diff = computed(() => (counted.value === null ? null : counted.value - expected.value));
const result = computed(() => {
  if (diff.value === null) return { cls: "secondary", icon: "bi-hourglass", text: "Hindi pa nabibilang" };
  if (diff.value === 0) return { cls: "success", icon: "bi-check-circle-fill", text: "Tugma" };
  if (diff.value < 0) return { cls: "danger", icon: "bi-exclamation-triangle-fill", text: `Kulang ${pesoC(-diff.value)}` };
  return { cls: "warning", icon: "bi-plus-circle-fill", text: `Sobra ${pesoC(diff.value)}` };
});
const needNote = computed(() => diff.value !== null && diff.value !== 0 && form.note.trim().length < 3);

function countBody() {
  if (form.mode === "denoms") {
    const denominations = (shift.value.denoms || []).map((v) => ({ v, n: Number(form.qty[v]) || 0 })).filter((x) => x.n > 0);
    return denominations.length ? { denominations } : { counted: 0 };
  }
  return { counted: counted.value / 100 };
}
function check() {
  error.value = "";
  saved.value = "";
  if (counted.value === null) { error.value = "Ilagay ang nabilang."; return false; }
  if (needNote.value) { error.value = "Ilagay ang paliwanag kung bakit may kulang o sobra."; return false; }
  return true;
}
async function saveCount() {
  if (!check()) return;
  saving.value = "count";
  try {
    const { data } = await api.post(`/cash-sessions/${shift.value._id}/counts`, { ...countBody(), note: form.note.trim() });
    shift.value = data.session;
    saved.value = `Na-save ang bilang: ${result.value.text}. Bukas pa rin ang shift.`;
    resetForm();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    saving.value = "";
  }
}
async function closeWithCount() {
  if (!check()) return;
  if (!window.confirm(`Isara ang shift ni ${shift.value.cashierName} gamit ang bilang na ${pesoC(counted.value)}? Hindi na makakapagbenta sa shift na ito.`)) return;
  saving.value = "close";
  try {
    await api.post(`/cash-sessions/${shift.value._id}/close`, { ...countBody(), varianceReason: form.note.trim() });
    saved.value = `Naisara ang shift (${result.value.text}). Nasa Cash Shift ang buod.`;
    shift.value = null;
    pickedId.value = "";
    await load();
  } catch (e) {
    error.value = errMsg(e);
    if (e.response?.data?.code === "CONFLICT") refresh();
  } finally {
    saving.value = "";
  }
}
const KIND = { CHECK: "Bilang", CLOSE: "Pagsara" };
const badge = (c) => (c.varianceC === 0 ? ["success", "Tugma"] : c.varianceC < 0 ? ["danger", `Kulang ${pesoC(-c.varianceC)}`] : ["warning", `Sobra ${pesoC(c.varianceC)}`]);
</script>

<template>
  <div class="cash-count">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-calculator me-2"></i>Cash Count</h5>
        <div class="small text-muted">Bilangin ang laman ng kaha at tingnan kung may kulang o sobra</div>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <CashDrawerButton v-if="shift" reason="Cash Count" />
        <select v-if="manage && choices.length > 1" v-model="pickedId" class="form-select form-select-sm" style="max-width: 260px" aria-label="Shift na bibilangin" @change="pick">
          <option v-for="c in choices" :key="c._id" :value="c._id">{{ c.cashierName }} · bukas {{ fmt(c.openedAt) }}</option>
        </select>
        <button v-if="shift" class="btn btn-outline-secondary btn-sm" :disabled="refreshing" title="Kunin ang pinakabagong dapat na laman" @click="refresh">
          <span v-if="refreshing" class="spinner-border spinner-border-sm"></span><i v-else class="bi bi-arrow-clockwise"></i><span class="d-none d-sm-inline ms-1">I-refresh</span>
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="saved" class="alert alert-success py-2 small"><i class="bi bi-check2-circle me-1"></i>{{ saved }}</div>

    <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
    <div v-else-if="!shift" class="card border-0 shadow-sm">
      <div class="card-body text-center py-5">
        <i class="bi bi-cash-coin fs-1 text-muted"></i>
        <p class="mb-2 mt-2">Walang bukas na shift na mabibilang{{ manage ? " sa branch na ito" : "" }}.</p>
        <router-link to="/shift" class="btn btn-primary btn-sm"><i class="bi bi-door-open me-1"></i>Pumunta sa Cash Shift</router-link>
      </div>
    </div>
    <div v-else class="row g-3">
      <div class="col-lg-7">
        <!-- 1. Panimulang pera -->
        <div class="card border-0 shadow-sm mb-3">
          <div class="card-body">
            <div class="fw-semibold mb-1"><span class="step">1</span>Panimulang pera sa kaha</div>
            <div class="small text-muted">
              Opening float ng shift ni <b>{{ shift.cashierName }}</b> (bukas {{ fmt(shift.openedAt) }}): <b class="text-body">{{ pesoC(shift.openingFloatC) }}</b>.
              Ito ang panukli na inilagay sa pag-open; hindi ito benta.
            </div>
          </div>
        </div>

        <!-- 2. Bilang -->
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <div class="fw-semibold"><span class="step">2</span>Bilangin ang kaha</div>
              <div class="btn-group btn-group-sm" role="group" aria-label="Paraan ng pagbilang">
                <button class="btn" :class="form.mode === 'denoms' ? 'btn-primary' : 'btn-outline-primary'" :aria-pressed="form.mode === 'denoms'" @click="form.mode = 'denoms'">Kada denomination</button>
                <button class="btn" :class="form.mode === 'total' ? 'btn-primary' : 'btn-outline-primary'" :aria-pressed="form.mode === 'total'" @click="form.mode = 'total'">Kabuuan lang</button>
              </div>
            </div>
            <div v-if="form.mode === 'denoms'">
              <div class="denoms">
                <div v-for="v in shift.denoms" :key="v" class="d-flex align-items-center gap-2">
                  <span class="denom-label">{{ denomLabel(v) }}</span>
                  <span class="text-muted">×</span>
                  <input v-model="form.qty[v]" type="number" min="0" step="1" inputmode="numeric" class="form-control form-control-sm text-end" style="width: 80px" :aria-label="`Ilan ang ${denomLabel(v)}`" />
                  <span class="ms-auto small text-nowrap" :class="Number(form.qty[v]) ? 'fw-semibold' : 'text-muted'">{{ pesoC(v * (Number(form.qty[v]) || 0)) }}</span>
                </div>
              </div>
              <div class="d-flex justify-content-between border-top mt-2 pt-2 fw-bold"><span>Kabuuan</span><span>{{ pesoC(fromDenoms) }}</span></div>
            </div>
            <div v-else class="input-group" style="max-width: 260px">
              <span class="input-group-text">₱</span>
              <input v-model="form.total" type="number" min="0" step="0.01" inputmode="decimal" class="form-control" placeholder="Nabilang na pera" aria-label="Nabilang na pera" />
            </div>
          </div>
        </div>
      </div>

      <!-- Buod -->
      <div class="col-lg-5">
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <div class="fw-semibold mb-2"><i class="bi bi-receipt me-1 text-primary"></i>Buod ng kaha</div>
            <table class="table table-sm small mb-2">
              <tbody>
                <tr><td>Panimulang pera</td><td class="text-end">{{ pesoC(shift.openingFloatC) }}</td></tr>
                <tr><td>+ Cash na pumasok <div class="text-muted sub">benta {{ pesoC(sum.cashSalesC) }} · bayad sa utang {{ pesoC(sum.cashCollectionsC) }} · cash in {{ pesoC(sum.cashInC) }}<template v-if="sum.employeeInC"> · bayad sa bale {{ pesoC(sum.employeeInC) }}</template></div></td><td class="text-end text-success">{{ pesoC(cashIn) }}</td></tr>
                <tr><td>− Cash na lumabas <div class="text-muted sub">refund {{ pesoC(sum.cashRefundsC) }} · cash out {{ pesoC(sum.cashOutC) }} · payout {{ pesoC(sum.payoutsC) }} · gastos {{ pesoC(sum.expensesC) }}<template v-if="sum.employeeOutC"> · sahod / bale {{ pesoC(sum.employeeOutC) }}</template></div></td><td class="text-end text-danger">{{ pesoC(cashOut) }}</td></tr>
                <tr class="fw-bold"><td>= Dapat na laman</td><td class="text-end">{{ pesoC(expected) }}</td></tr>
                <tr class="fw-bold"><td>Nabilang</td><td class="text-end">{{ counted === null ? "—" : pesoC(counted) }}</td></tr>
              </tbody>
            </table>
            <div class="rounded-3 p-3 text-center mb-3" :class="`text-bg-${result.cls}`" role="status">
              <i :class="['bi', result.icon, 'me-1']"></i><span class="fs-5 fw-bold">{{ result.text }}</span>
            </div>
            <label class="form-label small fw-semibold mb-1" for="ccNote">Paliwanag <span v-if="diff !== null && diff !== 0" class="text-danger">(kailangan kapag may kulang o sobra)</span></label>
            <textarea id="ccNote" v-model="form.note" rows="2" maxlength="300" class="form-control form-control-sm mb-2" :class="{ 'is-invalid': needNote && error }"
              placeholder="Hal. kulang ng sukli, hindi na-encode na benta…"></textarea>
            <button class="btn btn-primary w-100 mb-2" :disabled="!!saving || counted === null" @click="saveCount">
              <span v-if="saving === 'count'" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-check2-circle me-1"></i>I-save ang bilang
            </button>
            <button class="btn btn-outline-danger w-100" :disabled="!!saving || counted === null" @click="closeWithCount">
              <span v-if="saving === 'close'" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-door-closed me-1"></i>Isara ang shift gamit ang bilang na ito
            </button>
            <div class="small text-muted mt-2">Ang "I-save ang bilang" ay hindi nagsasara ng shift; puwedeng magbilang ulit kahit kailan.</div>
          </div>
        </div>

        <div v-if="shift.counts?.length" class="card border-0 shadow-sm mt-3">
          <div class="card-body py-2">
            <button class="btn btn-link btn-sm p-0 text-decoration-none" :aria-expanded="showHist" @click="showHist = !showHist">
              <i :class="['bi', showHist ? 'bi-chevron-up' : 'bi-chevron-down', 'me-1']"></i>Mga bilang sa shift na ito ({{ shift.counts.length }})
            </button>
            <ul v-if="showHist" class="list-unstyled small mb-0 mt-2">
              <li v-for="c in shift.counts" :key="c._id" class="border-top py-1">
                <div class="d-flex flex-wrap align-items-center gap-1">
                  <span class="text-muted">{{ fmt(c.at) }} · {{ c.byName }} · {{ KIND[c.kind] }}</span>
                  <span class="badge ms-auto" :class="`text-bg-${badge(c)[0]}`">{{ badge(c)[1] }}</span>
                </div>
                Nabilang {{ pesoC(c.countedC) }} · Dapat noon {{ pesoC(c.expectedC) }}
                <div v-if="c.note" class="text-muted fst-italic">“{{ c.note }}”</div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.step { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: var(--bs-primary); color: #fff; font-size: 0.75rem; margin-right: 0.5rem; }
.denoms { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.4rem 1.25rem; }
.denom-label { width: 58px; font-weight: 600; font-size: 0.875rem; }
.sub { font-size: 0.7rem; }
</style>
