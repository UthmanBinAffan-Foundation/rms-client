<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../AppModal.vue";
import { businessTypeLabel } from "../../utils/labels.js";

// ============================================================================
// SuperAdmin: mga hiling na dagdag na negosyo / branch. I-approve pagkatapos
// ng bayad (puwedeng idagdag sa monthly fee) o tanggihan na may dahilan.
// ============================================================================
const emit = defineEmits(["changed"]);
const status = ref("PENDING");
const rows = ref([]);
const pending = ref(0);
const loading = ref(false);
const error = ref("");
const act = ref(null); // { mode: "approve" | "reject", row }
const form = reactive({ fee: "", note: "" });
const actErr = ref("");
const busy = ref(false);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/superadmin/addon-requests", { params: { status: status.value || undefined } });
    rows.value = data.rows;
    pending.value = data.pending;
    emit("changed", data.pending);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
function open(mode, row) {
  Object.assign(form, { fee: "", note: "" });
  actErr.value = "";
  act.value = { mode, row };
}
async function submit() {
  busy.value = true;
  actErr.value = "";
  try {
    const { mode, row } = act.value;
    if (mode === "approve") await api.post(`/superadmin/addon-requests/${row._id}/approve`, { monthlyFeeAdd: form.fee || 0, note: form.note });
    else await api.post(`/superadmin/addon-requests/${row._id}/reject`, { note: form.note });
    act.value = null;
    await load();
  } catch (e) {
    actErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
const what = (r) => (r.kind === "BRANCH" ? `+${r.qty} branch` : `+ ${businessTypeLabel(r.businessType)}`);
const fmt = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
const peso = (n) => `₱${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
const STATUS = { PENDING: "text-bg-warning", APPROVED: "text-bg-success", REJECTED: "text-bg-danger", CANCELLED: "text-bg-secondary" };
onMounted(load);
defineExpose({ load });
</script>

<template>
  <div id="addons-section" class="card shadow-sm border-0 rounded-4 mt-4">
    <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
      <span><i class="bi bi-plus-square me-2"></i>Add-on Requests <span class="small opacity-75">(dagdag na negosyo / branch)</span></span>
      <div class="d-flex align-items-center gap-2">
        <span v-if="pending" class="badge bg-warning text-dark">{{ pending }} pending</span>
        <select v-model="status" class="form-select form-select-sm w-auto" aria-label="Status ng hiling" @change="load">
          <option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="">Lahat</option>
        </select>
      </div>
    </div>
    <div class="card-body p-0">
      <div v-if="error" class="alert alert-danger small m-3">{{ error }}</div>
      <div class="table-responsive">
        <table class="table table-sm align-middle small mb-0">
          <thead><tr><th>Negosyo</th><th>Hiling</th><th>Ngayon</th><th>Petsa</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="6" class="text-center py-3"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="6" class="text-center text-muted py-3">Walang hiling.</td></tr>
            <tr v-for="r in rows" v-else :key="r._id">
              <td><div class="fw-semibold">{{ r.tenantName }}</div><code class="small">{{ r.slug }}</code></td>
              <td class="fw-semibold">{{ what(r) }}<div v-if="r.note" class="fw-normal text-muted">"{{ r.note }}" — {{ r.requestedByName }}</div></td>
              <td class="text-muted">
                <div>{{ r.enabledBusinessTypes.map(businessTypeLabel).join(", ") }}</div>
                <div>{{ r.activeBranches }} / {{ r.branchLimit || "∞" }} branch · {{ peso(r.monthlyFee) }}/buwan</div>
              </td>
              <td class="text-nowrap">{{ fmt(r.createdAt) }}</td>
              <td>
                <span class="badge" :class="STATUS[r.status]">{{ r.status }}</span>
                <div v-if="r.decidedByName && r.status !== 'PENDING'" class="text-muted">{{ r.decidedByName }}<span v-if="r.monthlyFeeAdded"> · +{{ peso(r.monthlyFeeAdded) }}</span></div>
                <div v-if="r.decisionNote" class="text-muted">{{ r.decisionNote }}</div>
              </td>
              <td class="text-end text-nowrap">
                <template v-if="r.status === 'PENDING'">
                  <button class="btn btn-sm btn-success me-1" @click="open('approve', r)">Approve</button>
                  <button class="btn btn-sm btn-outline-danger" @click="open('reject', r)">Reject</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-if="act" :title="act.mode === 'approve' ? `Approve: ${what(act.row)}` : `Reject: ${what(act.row)}`" :icon="act.mode === 'approve' ? 'bi-check-circle' : 'bi-x-circle'" @close="act = null">
      <div v-if="actErr" class="alert alert-danger small py-2">{{ actErr }}</div>
      <p class="small mb-2"><strong>{{ act.row.tenantName }}</strong> ({{ act.row.slug }})</p>
      <template v-if="act.mode === 'approve'">
        <div class="alert alert-light border small py-2">
          <template v-if="act.row.kind === 'BRANCH'">Ang branch limit ay magiging <strong>{{ Math.max(act.row.branchLimit, act.row.activeBranches) + act.row.qty }}</strong>.</template>
          <template v-else>Idadagdag ang <strong>{{ businessTypeLabel(act.row.businessType) }}</strong>, kasama ang starter categories at default features nito.</template>
        </div>
        <label class="form-label small fw-semibold" for="arFee">Dagdag sa monthly fee (₱)</label>
        <input id="arFee" v-model="form.fee" type="number" min="0" step="0.01" class="form-control form-control-sm mb-1" placeholder="0" />
        <div class="form-text mb-2">Kasalukuyan: {{ peso(act.row.monthlyFee) }}/buwan. Iwanang 0 kung one-time ang bayad.</div>
      </template>
      <label class="form-label small fw-semibold" for="arNote">{{ act.mode === "approve" ? "Paalala (optional)" : "Dahilan *" }}</label>
      <input id="arNote" v-model="form.note" maxlength="300" class="form-control form-control-sm" :placeholder="act.mode === 'approve' ? 'Hal. bayad na, ref 1234' : 'Hal. hindi pa natatanggap ang bayad'" />
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="act = null">Kanselahin</button>
        <button class="btn btn-sm" :class="act.mode === 'approve' ? 'btn-success' : 'btn-danger'" :disabled="busy || (act.mode === 'reject' && form.note.trim().length < 3)" @click="submit">
          {{ act.mode === "approve" ? "I-approve" : "Tanggihan" }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
