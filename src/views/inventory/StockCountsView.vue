<script setup>
import { ref, reactive, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";

// Listahan ng stock count ng napiling branch (ADMIN)
const auth = useAuthStore();
const router = useRouter();
const rows = ref([]);
const categories = ref([]);
const loading = ref(false);
const error = ref("");
const modal = ref(false);
const form = reactive({ category: "", notes: "" });
const formErr = ref("");
const busy = ref(false);

const STATUS = { OPEN: ["Nagbibilang", "text-bg-primary"], SUBMITTED: ["Naghihintay ng approve", "text-bg-warning"], APPROVED: ["Approved", "text-bg-success"], CANCELLED: ["Cancelled", "text-bg-secondary"] };
const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "");
const catName = (id) => categories.value.find((c) => c._id === id)?.name || "Lahat";

async function load() {
  loading.value = true;
  error.value = "";
  try {
    rows.value = (await api.get("/stock-counts")).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
async function create() {
  busy.value = true;
  formErr.value = "";
  try {
    const { data } = await api.post("/stock-counts", { category: form.category || undefined, notes: form.notes });
    router.push(`/stock-counts/${data._id}`);
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
onMounted(async () => {
  categories.value = (await api.get("/categories")).data;
  await load();
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-clipboard-check me-2"></i>Stock Count</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <button class="btn btn-primary btn-sm ms-auto" @click="modal = true; formErr = ''"><i class="bi bi-plus-lg me-1"></i>Bagong Bilang</button>
    </div>
    <div class="alert alert-light border small py-2">
      Bilangin ang pisikal na stock, i-submit, tapos i-approve para itama ang system. Ang diperensya ay kinukuha sa oras na inilagay ang bilang ng bawat produkto, kaya pwedeng tuloy ang benta habang nagbibilang.
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>No.</th><th>Category</th><th>Status</th><th class="text-center">Nabilang</th><th class="text-center">May diperensya</th><th>Ginawa</th><th>Approved</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="8" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="8" class="text-center text-muted py-4">Wala pang stock count.</td></tr>
            <tr v-for="c in rows" v-else :key="c._id">
              <td class="fw-semibold">{{ c.countNo }}<div class="small text-muted">{{ c.notes }}</div></td>
              <td class="small">{{ catName(c.category) }}</td>
              <td><span class="badge" :class="STATUS[c.status][1]">{{ STATUS[c.status][0] }}</span></td>
              <td class="text-center">{{ c.counted }} / {{ c.lines }}</td>
              <td class="text-center">{{ c.withVariance }}</td>
              <td class="small">{{ fmtDate(c.createdAt) }}<div class="text-muted">{{ c.createdByName }}</div></td>
              <td class="small">{{ fmtDate(c.approvedAt) }}<div class="text-muted">{{ c.approvedByName }}</div></td>
              <td class="text-end"><router-link :to="`/stock-counts/${c._id}`" class="btn btn-sm btn-outline-primary">{{ c.status === "OPEN" ? "Bilangin" : "Tingnan" }}</router-link></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-if="modal" title="Bagong Stock Count" icon="bi-clipboard-check" @close="modal = false">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <label class="form-label small fw-semibold" for="cCat">Bibilangin</label>
      <select id="cCat" v-model="form.category" class="form-select form-select-sm mb-2">
        <option value="">Lahat ng active na produkto</option>
        <option v-for="c in categories" :key="c._id" :value="c._id">{{ c.name }} lang</option>
      </select>
      <label class="form-label small fw-semibold" for="cNotes">Notes</label>
      <input id="cNotes" v-model="form.notes" class="form-control form-control-sm" maxlength="300" placeholder="hal. Buwanang bilang" />
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="modal = false">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="create"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Simulan</button>
      </template>
    </AppModal>
  </div>
</template>
