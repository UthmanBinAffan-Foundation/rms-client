<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { ROLE_LABELS } from "../../utils/labels.js";

const auth = useAuthStore();
const users = ref([]);
const branches = ref([]);
const loading = ref(false);
const error = ref("");
const modal = ref(null); // { mode: "new" | "edit" | "password" | "pin", user? }
const form = reactive({});
const formErr = ref("");
const busy = ref(false);

const activeBranches = computed(() => branches.value.filter((b) => b.active));
const me = computed(() => users.value.find((u) => u._id === auth.user?.id));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [u, b] = await Promise.all([api.get("/users"), api.get("/branches", { params: { all: 1 } })]);
    users.value = u.data.users;
    branches.value = b.data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

function open(mode, user = null) {
  formErr.value = "";
  const defaultBranch = auth.activeBranch?.id || activeBranches.value[0]?._id || "";
  if (mode === "new") Object.assign(form, { username: "", fullName: "", role: "CASHIER", branch: defaultBranch, password: "" });
  if (mode === "edit") Object.assign(form, { fullName: user.fullName, role: user.role, branch: user.branch || defaultBranch });
  if (mode === "password") Object.assign(form, { password: "" });
  if (mode === "pin") Object.assign(form, { pin: "", currentPassword: "" });
  modal.value = { mode, user };
}

async function save() {
  busy.value = true;
  formErr.value = "";
  try {
    const { mode, user } = modal.value;
    if (mode === "new") await api.post("/users", form);
    if (mode === "edit") await api.patch(`/users/${user._id}`, { fullName: form.fullName, role: form.role, branch: form.role === "CASHIER" ? form.branch : undefined });
    if (mode === "password") await api.post(`/users/${user._id}/reset-password`, { password: form.password });
    if (mode === "pin") await api.put("/users/me/pin", { pin: form.pin, currentPassword: form.currentPassword });
    modal.value = null;
    await load();
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

async function toggleActive(u) {
  if (u.active && !confirm(`I-deactivate si ${u.username}? Agad siyang mala-logout.`)) return;
  try {
    await api.patch(`/users/${u._id}`, { active: !u.active });
    await load();
  } catch (e) {
    alert(errMsg(e));
  }
}

const branchLabel = (u) => (u.branchInfo ? `${u.branchInfo.code} — ${u.branchInfo.name}` : u.role === "ADMIN" ? "Lahat ng branch" : "—");
const titles = { new: "Bagong User", edit: "I-edit ang User", password: "Reset Password", pin: "Approval PIN ko" };

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-person-gear me-2"></i>Manage Users</h5>
      <button v-if="!auth.impersonating" class="btn btn-outline-primary btn-sm ms-auto" @click="open('pin')">
        <i class="bi bi-shield-lock me-1"></i>Approval PIN ko <span v-if="me?.hasPin" class="badge text-bg-success ms-1">naka-set</span>
      </button>
      <button class="btn btn-primary btn-sm" :class="{ 'ms-auto': auth.impersonating }" @click="open('new')"><i class="bi bi-plus-lg me-1"></i>Bagong User</button>
    </div>
    <div class="alert alert-light border small py-2">
      <strong>Admin</strong> — lahat ng branch at lahat ng module. <strong>Cashier</strong> — POS, sariling shift, customer lookup at pagkolekta ng utang sa isang branch lang; walang access sa cost, stock adjustment, users, settings, at financial reports.
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Username</th><th>Pangalan</th><th>Role</th><th>Branch</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="6" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-for="u in users" v-else :key="u._id" :class="{ 'opacity-50': !u.active }">
              <td class="fw-semibold">{{ u.username }} <span v-if="u._id === auth.user?.id" class="badge text-bg-light border">ikaw</span></td>
              <td>{{ u.fullName }}</td>
              <td><span class="badge" :class="u.role === 'ADMIN' ? 'text-bg-primary' : 'text-bg-info'">{{ ROLE_LABELS[u.role] }}</span>
                <i v-if="u.hasPin" class="bi bi-shield-lock text-success ms-1" title="May approval PIN"></i></td>
              <td class="small">{{ branchLabel(u) }}<span v-if="u.branchInfo && !u.branchInfo.active" class="text-danger"> (inactive)</span></td>
              <td><span class="badge" :class="u.active ? 'text-bg-success' : 'text-bg-secondary'">{{ u.active ? "Active" : "Inactive" }}</span></td>
              <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-primary me-1" title="I-edit" @click="open('edit', u)"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-outline-secondary me-1" title="Reset password" @click="open('password', u)"><i class="bi bi-key"></i></button>
                <button v-if="u._id !== auth.user?.id" class="btn btn-sm" :class="u.active ? 'btn-outline-danger' : 'btn-outline-success'" @click="toggleActive(u)">
                  {{ u.active ? "Deactivate" : "Activate" }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-if="modal" :title="titles[modal.mode] + (modal.user ? ` — ${modal.user.username}` : '')" icon="bi-person" @close="modal = null">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>

      <div v-if="modal.mode === 'new' || modal.mode === 'edit'" class="row g-2">
        <div v-if="modal.mode === 'new'" class="col-12">
          <label class="form-label small fw-semibold" for="uName">Username *</label>
          <input id="uName" v-model="form.username" class="form-control form-control-sm" maxlength="40" autocapitalize="none" autocomplete="off" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="uFull">Buong pangalan</label>
          <input id="uFull" v-model="form.fullName" class="form-control form-control-sm" maxlength="80" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="uRole">Role</label>
          <select id="uRole" v-model="form.role" class="form-select form-select-sm" :disabled="modal.user?._id === auth.user?.id">
            <option value="CASHIER">Cashier</option><option value="ADMIN">Admin</option>
          </select>
        </div>
        <div v-if="form.role === 'CASHIER'" class="col-6">
          <label class="form-label small fw-semibold" for="uBranch">Branch *</label>
          <select id="uBranch" v-model="form.branch" class="form-select form-select-sm">
            <option v-for="b in activeBranches" :key="b._id" :value="b._id">{{ b.code }} — {{ b.name }}</option>
          </select>
        </div>
        <div v-if="modal.mode === 'new'" class="col-12">
          <label class="form-label small fw-semibold" for="uPw">Password * (min. 8)</label>
          <input id="uPw" v-model="form.password" type="password" class="form-control form-control-sm" autocomplete="new-password" />
        </div>
        <div v-if="modal.mode === 'edit'" class="col-12 form-text">Ang pagpalit ng role o branch ay agad na magla-logout sa user.</div>
      </div>

      <div v-else-if="modal.mode === 'password'">
        <label class="form-label small fw-semibold" for="uNewPw">Bagong password (min. 8)</label>
        <input id="uNewPw" v-model="form.password" type="password" class="form-control form-control-sm" autocomplete="new-password" />
        <div class="form-text">Mala-logout ang user sa lahat ng device.</div>
      </div>

      <div v-else-if="modal.mode === 'pin'">
        <p class="small text-muted">Ang approval PIN ay ilalagay mo sa POS para payagan ang void, refund, o discount ng cashier na lampas sa limit (Phase 3). Iwanang blangko para tanggalin.</p>
        <label class="form-label small fw-semibold" for="uPin">PIN (4–6 na numero)</label>
        <input id="uPin" v-model="form.pin" type="password" inputmode="numeric" maxlength="6" class="form-control form-control-sm mb-2" autocomplete="off" />
        <label class="form-label small fw-semibold" for="uCurPw">Password mo (pang-kumpirma)</label>
        <input id="uCurPw" v-model="form.currentPassword" type="password" class="form-control form-control-sm" autocomplete="current-password" />
      </div>

      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="modal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>
  </div>
</template>
