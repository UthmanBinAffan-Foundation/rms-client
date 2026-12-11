<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";

const auth = useAuthStore();
const rows = ref([]);
const loading = ref(false);
const error = ref("");
const showAll = ref(false);
// Limit ng branch (kontrolado ng SuperAdmin; dagdag sa Settings → Add-ons)
const limit = ref(0);
const activeCount = computed(() => rows.value.filter((b) => b.active).length);
const atLimit = computed(() => !!limit.value && activeCount.value >= limit.value);
const modal = ref(null); // null | { mode: "new" | "edit", id? }
const form = reactive({});
const formErr = ref("");
const busy = ref(false);

const blank = () => ({ code: "", name: "", address: "", contactNumber: "", receiptHeader: auth.businessName, receiptFooter: "Salamat po! Balik po kayo.", receiptWidth: 58 });

async function load() {
  loading.value = true;
  error.value = "";
  try {
    rows.value = (await api.get("/branches", { params: { all: showAll.value ? 1 : undefined } })).data;
    if (auth.can("settings.manage")) limit.value = (await api.get("/addons")).data.branchLimit || 0;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

function openNew() { Object.assign(form, blank()); formErr.value = ""; modal.value = { mode: "new" }; }
function openEdit(b) {
  Object.assign(form, blank(), { code: b.code, name: b.name, address: b.address, contactNumber: b.contactNumber, receiptHeader: b.receiptHeader, receiptFooter: b.receiptFooter, receiptWidth: b.receiptWidth });
  formErr.value = "";
  modal.value = { mode: "edit", id: b._id };
}

async function save() {
  busy.value = true;
  formErr.value = "";
  try {
    if (modal.value.mode === "new") await api.post("/branches", form);
    else { const { code, ...rest } = form; await api.patch(`/branches/${modal.value.id}`, rest); }
    modal.value = null;
    await Promise.all([load(), auth.refreshMe()]);
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

async function toggleActive(b) {
  const next = !b.active;
  if (!next && !confirm(`I-deactivate ang ${b.name}? Hindi na makakapag-login ang mga cashier nito.`)) return;
  try {
    await api.patch(`/branches/${b._id}`, { active: next });
    await Promise.all([load(), auth.refreshMe()]);
  } catch (e) {
    alert(errMsg(e));
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-shop me-2"></i>Branches</h5>
      <div class="form-check form-switch ms-3 mb-0">
        <input id="showAll" v-model="showAll" class="form-check-input" type="checkbox" @change="load" />
        <label class="form-check-label small" for="showAll">Ipakita ang inactive</label>
      </div>
      <span v-if="limit" class="badge border ms-auto" :class="atLimit ? 'text-bg-warning' : 'text-bg-light'">{{ activeCount }} / {{ limit }} branch</span>
      <router-link v-if="atLimit" to="/settings#addons" class="btn btn-outline-primary btn-sm" :class="{ 'ms-auto': !limit }"><i class="bi bi-plus-square me-1"></i>Humiling ng dagdag na branch</router-link>
      <button v-else class="btn btn-primary btn-sm" :class="{ 'ms-auto': !limit }" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Branch</button>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Code</th><th>Pangalan</th><th>Address</th><th class="text-center">Resibo</th><th class="text-center">Cashiers</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="7" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-for="b in rows" v-else :key="b._id" :class="{ 'opacity-50': !b.active }">
              <td class="fw-semibold">{{ b.code }}</td>
              <td>{{ b.name }}<div class="small text-muted">{{ b.contactNumber }}</div></td>
              <td class="small">{{ b.address }}</td>
              <td class="text-center small">{{ b.receiptWidth }} mm</td>
              <td class="text-center">{{ b.cashiers }}</td>
              <td><span class="badge" :class="b.active ? 'text-bg-success' : 'text-bg-secondary'">{{ b.active ? "Active" : "Inactive" }}</span></td>
              <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-primary me-1" @click="openEdit(b)"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm" :class="b.active ? 'btn-outline-danger' : 'btn-outline-success'" @click="toggleActive(b)">
                  {{ b.active ? "Deactivate" : "Activate" }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-if="modal" :title="modal.mode === 'new' ? 'Bagong Branch' : 'I-edit ang Branch'" icon="bi-shop" @close="modal = null">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="row g-2">
        <div class="col-4">
          <label class="form-label small fw-semibold" for="bCode">Code *</label>
          <input id="bCode" v-model="form.code" class="form-control form-control-sm text-uppercase" maxlength="10" :disabled="modal.mode === 'edit'" placeholder="BR2" />
        </div>
        <div class="col-8">
          <label class="form-label small fw-semibold" for="bName">Pangalan *</label>
          <input id="bName" v-model="form.name" class="form-control form-control-sm" maxlength="80" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="bAddr">Address</label>
          <input id="bAddr" v-model="form.address" class="form-control form-control-sm" maxlength="200" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="bContact">Contact</label>
          <input id="bContact" v-model="form.contactNumber" class="form-control form-control-sm" maxlength="30" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="bWidth">Lapad ng resibo</label>
          <select id="bWidth" v-model.number="form.receiptWidth" class="form-select form-select-sm">
            <option :value="58">58 mm</option><option :value="80">80 mm</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="bHead">Header ng resibo</label>
          <textarea id="bHead" v-model="form.receiptHeader" class="form-control form-control-sm" rows="2" maxlength="300"></textarea>
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="bFoot">Footer ng resibo</label>
          <textarea id="bFoot" v-model="form.receiptFooter" class="form-control form-control-sm" rows="2" maxlength="300"></textarea>
          <div class="form-text">Operational receipt lang ito — hindi BIR official receipt.</div>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="modal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>
  </div>
</template>
