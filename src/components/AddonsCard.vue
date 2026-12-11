<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../services/api.js";
import AppModal from "./AppModal.vue";
import { BUSINESS_TYPES, businessTypeLabel } from "../utils/labels.js";

// ============================================================================
// Add-ons: dagdag na uri ng negosyo o branch. Hinihiling dito; ang SuperAdmin
// ang nag-a-approve (pagkatapos ng bayad). Dito rin makikita ang status.
// ============================================================================
const emit = defineEmits(["changed"]);
const data = ref(null);
const error = ref("");
const modal = ref(null); // { kind }
const form = reactive({ businessType: "", qty: 1, note: "" });
const formErr = ref("");
const busy = ref(false);

async function load() {
  try { data.value = (await api.get("/addons")).data; } catch (e) { error.value = errMsg(e); }
}
const available = computed(() => BUSINESS_TYPES.filter((b) => !data.value?.enabledBusinessTypes.includes(b.key)));
const pendingType = (k) => data.value?.rows.some((r) => r.status === "PENDING" && r.kind === "BUSINESS_TYPE" && r.businessType === k);
const pendingBranch = computed(() => data.value?.rows.some((r) => r.status === "PENDING" && r.kind === "BRANCH"));

function open(kind) {
  Object.assign(form, { businessType: available.value.find((b) => !pendingType(b.key))?.key || "", qty: 1, note: "" });
  formErr.value = "";
  modal.value = { kind };
}
async function submit() {
  busy.value = true;
  formErr.value = "";
  try {
    await api.post("/addons", modal.value.kind === "BRANCH" ? { kind: "BRANCH", qty: form.qty, note: form.note } : { kind: "BUSINESS_TYPE", businessType: form.businessType, note: form.note });
    modal.value = null;
    await load();
    emit("changed");
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
async function cancel(r) {
  if (!window.confirm("Bawiin ang hiling na ito?")) return;
  try { await api.post(`/addons/${r._id}/cancel`); await load(); } catch (e) { error.value = errMsg(e); }
}
const STATUS = { PENDING: ["Naghihintay", "text-bg-warning"], APPROVED: ["Approved", "text-bg-success"], REJECTED: ["Tinanggihan", "text-bg-danger"], CANCELLED: ["Binawi", "text-bg-secondary"] };
const what = (r) => (r.kind === "BRANCH" ? `${r.qty} dagdag na branch` : businessTypeLabel(r.businessType));
const fmt = (d) => new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" });
// Galing sa link na /settings#addons → i-scroll dito pagka-load
onMounted(async () => {
  await load();
  if (location.hash === "#addons") document.getElementById("addons")?.scrollIntoView({ behavior: "smooth", block: "start" });
});
defineExpose({ load });
</script>

<template>
  <div id="addons" class="card border-0 shadow-sm mb-3">
    <div class="card-body">
      <h6 class="fw-bold"><i class="bi bi-plus-square me-1"></i>Add-ons: dagdag na negosyo o branch</h6>
      <p class="small text-muted mb-2">May dagdag na bayad ang bawat dagdag na uri ng negosyo o branch. Humiling dito; ia-activate ito kapag na-approve na (pagkatapos ng bayad).</p>
      <div v-if="error" class="alert alert-danger small py-2">{{ error }}</div>
      <template v-if="data">
        <div class="row g-2 small mb-3">
          <div class="col-md-6">
            <div class="border rounded-3 p-2 h-100">
              <div class="text-muted">Uri ng negosyo</div>
              <div class="d-flex flex-wrap gap-1 my-1">
                <span v-for="k in data.enabledBusinessTypes" :key="k" class="badge text-bg-primary">{{ businessTypeLabel(k) }}</span>
              </div>
              <button class="btn btn-sm btn-outline-primary" :disabled="!available.length" @click="open('BUSINESS_TYPE')"><i class="bi bi-plus-lg me-1"></i>Humiling ng dagdag na negosyo</button>
            </div>
          </div>
          <div class="col-md-6">
            <div class="border rounded-3 p-2 h-100">
              <div class="text-muted">Branches</div>
              <div class="fs-5 fw-bold my-1">{{ data.activeBranches }} <span class="fs-6 fw-normal text-muted">/ {{ data.branchLimit || "walang limit" }}</span></div>
              <button v-if="data.branchLimit" class="btn btn-sm btn-outline-primary" :disabled="pendingBranch" @click="open('BRANCH')"><i class="bi bi-plus-lg me-1"></i>Humiling ng dagdag na branch</button>
            </div>
          </div>
        </div>
        <div v-if="data.rows.length" class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead><tr><th>Hiling</th><th>Petsa</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="r in data.rows" :key="r._id">
                <td class="fw-semibold">{{ what(r) }}<div v-if="r.note" class="fw-normal text-muted">{{ r.note }}</div></td>
                <td class="text-nowrap">{{ fmt(r.createdAt) }}</td>
                <td>
                  <span class="badge" :class="STATUS[r.status][1]">{{ STATUS[r.status][0] }}</span>
                  <div v-if="r.decisionNote" class="text-muted">{{ r.decisionNote }}</div>
                </td>
                <td class="text-end"><button v-if="r.status === 'PENDING'" class="btn btn-sm btn-link text-danger p-0" @click="cancel(r)">Bawiin</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <AppModal v-if="modal" :title="modal.kind === 'BRANCH' ? 'Dagdag na branch' : 'Dagdag na uri ng negosyo'" icon="bi-plus-square" @close="modal = null">
      <div v-if="formErr" class="alert alert-danger small py-2">{{ formErr }}</div>
      <div v-if="modal.kind === 'BUSINESS_TYPE'" class="mb-2">
        <label class="form-label small fw-semibold">Uri ng negosyo</label>
        <div class="d-flex flex-wrap gap-2">
          <template v-for="bt in available" :key="bt.key">
            <input :id="`ad-${bt.key}`" v-model="form.businessType" type="radio" class="btn-check" :value="bt.key" :disabled="pendingType(bt.key)" />
            <label class="btn btn-sm btn-outline-primary" :for="`ad-${bt.key}`"><i :class="['bi', bt.icon, 'me-1']"></i>{{ bt.label }}<span v-if="pendingType(bt.key)" class="ms-1 small">(naghihintay)</span></label>
          </template>
        </div>
      </div>
      <div v-else class="mb-2">
        <label class="form-label small fw-semibold" for="adQty">Ilang dagdag na branch</label>
        <input id="adQty" v-model.number="form.qty" type="number" min="1" max="50" class="form-control form-control-sm" style="max-width: 120px" />
      </div>
      <label class="form-label small fw-semibold" for="adNote">Paalala sa admin ng RDT (optional)</label>
      <input id="adNote" v-model="form.note" maxlength="300" class="form-control form-control-sm" placeholder="Hal. bayad na via GCash, ref 1234" />
      <div class="form-text">Aabisuhan ang RDT. Ia-activate ito pagkatapos makumpirma ang bayad.</div>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="modal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy || (modal.kind === 'BUSINESS_TYPE' && !form.businessType)" @click="submit">Ipadala ang hiling</button>
      </template>
    </AppModal>
  </div>
</template>
