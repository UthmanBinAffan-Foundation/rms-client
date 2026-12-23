<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { ATT_STATUS, attLabel } from "../../utils/payroll.js";

// Attendance kada araw. ADMIN: kahit anong petsa at kita ang sahod. CASHIER (kapag naka-ON sa Settings): ngayong araw lang.
const auth = useAuthStore();
const admin = auth.can("employees.manage");
const today = businessDay();
const day = ref(today);
const data = ref({ rows: [], marked: 0 });
const loading = ref(true);
const error = ref("");
const saving = ref("");
const extra = reactive({}); // id → { timeIn, otHours }
const unmarked = computed(() => data.value.rows.filter((r) => !r.attendance));

async function load() {
  loading.value = true;
  try {
    data.value = (await api.get("/attendance", { params: admin ? { day: day.value } : {} })).data;
    for (const { employee: e, attendance: a } of data.value.rows) extra[e._id] = { timeIn: a?.timeIn || e.expectedTimeIn || "", otHours: a?.otHours || "" };
  } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(day, () => { error.value = ""; if (day.value) load(); });
onMounted(load);

const send = (r, status) => api.put("/attendance", { employeeId: r.employee._id, day: day.value, status, timeIn: extra[r.employee._id].timeIn, otHours: extra[r.employee._id].otHours });
async function run(id, fn) {
  error.value = "";
  saving.value = id;
  try { await fn(); } catch (e) { error.value = errMsg(e); } finally { await load(); saving.value = ""; }
}
function mark(r, status) {
  const x = extra[r.employee._id];
  if (status === "LATE" && !x.timeIn) { error.value = `Ilagay ang oras ng dating ni ${r.employee.name}.`; return; }
  if (status === "OT" && !(Number(x.otHours) > 0)) { error.value = `Ilagay ang oras ng OT ni ${r.employee.name}.`; return; }
  run(r.employee._id, () => send(r, status));
}
const markAll = () => run("all", async () => { for (const r of unmarked.value) await send(r, "PRESENT"); });
const clear = (r) => run(r.employee._id, () => api.delete(`/attendance/${r.attendance._id}`));
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-person-check me-2"></i>Attendance</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <input v-if="admin" v-model="day" type="date" :max="today" class="form-control form-control-sm w-auto ms-auto" aria-label="Petsa" />
      <span v-else class="small text-muted ms-auto">{{ today }}</span>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small" role="alert">{{ error }}</div>

    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="d-flex flex-wrap align-items-center gap-3 small mb-2">
          <strong>{{ data.marked }} / {{ data.rows.length }} na-mark</strong>
          <span v-if="admin">Sahod ng araw: <strong>{{ pesoC(data.laborC) }}</strong></span>
          <button v-if="unmarked.length" class="btn btn-outline-success btn-sm ms-auto" :disabled="!!saving" @click="markAll"><i class="bi bi-check2-all me-1"></i>Present ang natitira ({{ unmarked.length }})</button>
        </div>
        <div v-if="loading && !data.rows.length" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!data.rows.length" class="text-center text-muted small py-4">Wala pang empleyado sa branch na ito.<template v-if="admin"> Magdagdag sa <router-link to="/employees">Employees</router-link>.</template></div>
        <ul v-else class="list-group list-group-flush">
          <li v-for="r in data.rows" :key="r.employee._id" class="list-group-item px-0 py-3">
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span class="fw-semibold text-break">{{ r.employee.name }}</span><span class="text-muted small text-break">{{ r.employee.position }}</span>
              <template v-if="r.attendance">
                <span class="badge" :class="`text-bg-${ATT_STATUS[r.attendance.status][1]}`">{{ attLabel(r.attendance) }}{{ r.attendance.timeIn ? ` · ${r.attendance.timeIn}` : "" }}</span>
                <span v-if="r.attendance.locked" class="badge text-bg-light border"><i class="bi bi-lock-fill me-1"></i>nasa sahod na</span>
                <span class="small text-muted ms-auto"><strong v-if="admin" class="text-body me-2">{{ pesoC(r.attendance.payC) }}</strong>ni {{ r.attendance.markedByName }}</span>
              </template>
            </div>
            <div v-if="!r.attendance?.locked" class="d-flex flex-wrap gap-1 align-items-center">
              <button v-for="(s, key) in ATT_STATUS" :key="key" type="button" class="btn btn-sm" :disabled="!!saving" :aria-pressed="r.attendance?.status === key"
                :class="r.attendance?.status === key ? `btn-${s[1]}` : `btn-outline-${s[1]}`" @click="mark(r, key)">{{ s[0] }}</button>
              <label class="small text-muted ms-md-2 d-flex align-items-center gap-1">Dating<input v-model="extra[r.employee._id].timeIn" type="time" class="form-control form-control-sm w-auto" /></label>
              <label class="small text-muted d-flex align-items-center gap-1">OT (oras)<input v-model="extra[r.employee._id].otHours" type="number" min="0" max="16" step="0.5" class="form-control form-control-sm" style="width: 75px" /></label>
              <button v-if="r.attendance" type="button" class="btn btn-sm btn-link text-danger" :disabled="!!saving" :aria-label="`Burahin ang mark ni ${r.employee.name}`" @click="clear(r)"><i class="bi bi-x-circle"></i></button>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">Present / Late = buong araw · Half day = kalahati · OT = buong araw + (sahod ÷ 8 × OT rate × oras) · Absent / Rest day = walang sahod.</p>
  </div>
</template>
