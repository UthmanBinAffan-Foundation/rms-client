<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import AppModal from "../../components/AppModal.vue";
import CustomerProfileModal from "../../components/customers/CustomerProfileModal.vue";
import CustomerOrdersModal from "../../components/customers/CustomerOrdersModal.vue";
import CustomerUtangModal from "../../components/customers/CustomerUtangModal.vue";

// Customers / Utang — isang page lang: listahan, at modal para sa profile,
// order history, utang history (bayad + adjustment), at delete.
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const isAdmin = auth.can("customers.credit.manage");
const f = reactive({ search: "", withBalance: false, status: "active" });
const data = ref({ rows: [], total: 0, receivableC: 0, withBalance: 0 });
const notice = ref("");
const view = ref(null); // { kind: "profile" | "orders" | "utang", id, name }
const loading = ref(false);
const error = ref("");
const modal = ref(false);
// Default na credit limit ng bagong customer: galing sa Settings (₱5,000 sa simula), puwedeng palitan
const defaultLimit = () => String((auth.settings.defaultCreditLimitC ?? 500000) / 100);
const form = reactive({ name: "", phone: "", address: "", creditLimit: defaultLimit(), notes: "", openingBalance: "0", openingDate: "" });
// Ngayon (PH) bilang YYYY-MM-DD: pinakahuling petsang puwede sa "kailan inutang"
const todayPH = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const openingOverLimit = computed(() => Number(form.openingBalance) > 0 && Number(form.creditLimit || 0) >= 0 && Number(form.openingBalance) > Number(form.creditLimit || 0));
const formErr = ref("");
const busy = ref(false);


async function load() {
  loading.value = true;
  error.value = "";
  try {
    const params = { search: f.search || undefined, withBalance: f.withBalance ? "1" : undefined, status: f.status, sort: f.withBalance ? "balance" : undefined, limit: 100 };
    data.value = (await api.get("/customers", { params })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
let t;
watch(() => f.search, () => { clearTimeout(t); t = setTimeout(load, 250); });
watch(() => [f.withBalance, f.status], load);

const openView = (kind, c) => { notice.value = ""; view.value = { kind, id: c._id, name: c.name }; };
function onProfileSaved(c) {
  view.value = null;
  notice.value = `Na-save ang profile ni ${c.name}.`;
  load();
}
// "Delete" sa user (archive sa likod: active=false, naibabalik, buo ang history). Laging may modal na nagpapaliwanag,
// kasama kung bakit hindi pa puwede (may utang pa).
const archiveOf = ref(null);
const archiveBusy = ref(false);
const archiveErr = ref("");
function askArchive(c) {
  notice.value = "";
  archiveErr.value = "";
  archiveOf.value = c;
}
async function confirmArchive() {
  const c = archiveOf.value;
  archiveBusy.value = true;
  archiveErr.value = "";
  try {
    await api.patch(`/customers/${c._id}`, { active: !c.active });
    notice.value = c.active ? `Na-delete si ${c.name}. Maibabalik pa siya sa filter na "Na-delete".` : `Naibalik si ${c.name}.`;
    archiveOf.value = null;
    load();
  } catch (e) {
    archiveErr.value = errMsg(e);
  } finally {
    archiveBusy.value = false;
  }
}
function archiveToUtang() {
  const c = archiveOf.value;
  archiveOf.value = null;
  openView("utang", c);
}

function openNew() {
  Object.assign(form, { name: f.search, phone: "", address: "", creditLimit: isAdmin ? defaultLimit() : "", notes: "", openingBalance: "0", openingDate: "" });
  formErr.value = "";
  modal.value = true;
}
async function save() {
  busy.value = true;
  formErr.value = "";
  try {
    const body = { name: form.name, phone: form.phone, address: form.address, notes: form.notes };
    if (isAdmin) {
      body.creditLimit = form.creditLimit || 0;
      const ob = String(form.openingBalance ?? "").trim();
      if (ob && !(Number.isFinite(Number(ob)) && Number(ob) >= 0)) { formErr.value = "Numero lang ang kasalukuyang utang (walang ₱ o comma)."; return; }
      if (Number(ob) > 0) {
        body.openingBalance = ob;
        if (form.openingDate) body.openingDate = form.openingDate;
      }
    }
    const { data: c } = await api.post("/customers", body);
    modal.value = false;
    notice.value = `Nagawa si ${c.name}.`;
    load();
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  load();
  // Lumang link (/customers/:id, hal. mula sa resibo) → buksan ang utang history
  const q = route.query;
  if (q.c) {
    view.value = { kind: ["profile", "orders", "utang"].includes(q.view) ? q.view : "utang", id: String(q.c), name: "" };
    router.replace({ query: {} });
  }
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-person-lines-fill me-2"></i>Customers / Utang</h5>
      <button class="btn btn-primary btn-sm ms-auto" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Customer</button>
    </div>

    <div class="row g-2 mb-3">
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Kabuuang utang</div><div class="fs-5 fw-bold text-danger">{{ pesoC(data.receivableC) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">May utang</div><div class="fs-5 fw-bold">{{ data.withBalance }} customer</div>
        </div></div>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success small py-2">{{ notice }}</div>

    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="row g-2 mb-2 align-items-center">
          <div class="col-md-5"><input v-model.trim="f.search" class="form-control form-control-sm" placeholder="Hanapin (pangalan o contact)" aria-label="Hanapin ang customer" /></div>
          <div class="col-auto form-check ms-2">
            <input id="wb" v-model="f.withBalance" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="wb">May utang lang</label>
          </div>
          <div v-if="isAdmin" class="col-md-3 ms-auto">
            <select v-model="f.status" class="form-select form-select-sm" aria-label="Status">
              <option value="active">Active</option><option value="archived">Na-delete</option><option value="all">Lahat</option>
            </select>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead class="small text-muted"><tr><th>Pangalan</th><th>Contact</th><th class="text-end">Total na utang</th><th class="text-end">Actions</th></tr></thead>
            <tbody>
              <tr v-if="loading && !data.rows.length"><td colspan="4" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
              <tr v-else-if="!data.rows.length"><td colspan="4" class="text-center text-muted py-4">Walang customer.</td></tr>
              <tr v-for="c in data.rows" :key="c._id" :class="{ 'opacity-75': !c.active }">
                <td class="fw-semibold">{{ c.name }}<span v-if="!c.active" class="badge text-bg-secondary ms-1">Na-delete</span></td>
                <td class="small">{{ c.phone || "—" }}</td>
                <td class="text-end text-nowrap" :class="c.balanceC > 0 ? 'text-danger fw-semibold' : c.balanceC < 0 ? 'text-success' : 'text-muted'">
                  {{ pesoC(c.balanceC) }}
                  <div v-if="c.creditLimitC && c.balanceC > c.creditLimitC" class="small text-warning-emphasis fw-normal">lampas sa limit</div>
                </td>
                <td class="text-end">
                  <div class="d-inline-flex flex-wrap justify-content-end gap-1">
                    <button class="btn btn-outline-secondary btn-sm" title="Profile" :aria-label="`Profile ni ${c.name}`" @click="openView('profile', c)"><i class="bi bi-person-vcard"></i><span class="d-none d-md-inline ms-1">Profile</span></button>
                    <button class="btn btn-outline-secondary btn-sm" title="Order history" :aria-label="`Order history ni ${c.name}`" @click="openView('orders', c)"><i class="bi bi-receipt"></i><span class="d-none d-md-inline ms-1">Order history</span></button>
                    <button class="btn btn-outline-primary btn-sm" title="Utang history" :aria-label="`Utang history ni ${c.name}`" @click="openView('utang', c)"><i class="bi bi-journal-text"></i><span class="d-none d-md-inline ms-1">Utang history</span></button>
                    <button v-if="isAdmin" class="btn btn-sm" :class="c.active ? 'btn-outline-danger' : 'btn-outline-success'" :title="c.active ? 'Delete' : 'Ibalik'" :aria-label="`${c.active ? 'I-delete' : 'Ibalik'} si ${c.name}`" @click="askArchive(c)">
                      <i class="bi" :class="c.active ? 'bi-trash' : 'bi-arrow-counterclockwise'"></i><span class="d-none d-md-inline ms-1">{{ c.active ? "Delete" : "Ibalik" }}</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="data.total > data.rows.length" class="small text-muted mt-2">Ipinapakita ang {{ data.rows.length }} sa {{ data.total }}. Gamitin ang Hanapin para sa iba.</div>
      </div>
    </div>

    <AppModal v-if="archiveOf" :title="archiveOf.active ? 'I-delete ang customer' : 'Ibalik ang customer'" :icon="archiveOf.active ? 'bi-trash' : 'bi-arrow-counterclockwise'" @close="archiveOf = null">
      <template v-if="archiveOf.active && archiveOf.balanceC !== 0">
        <div class="alert alert-warning small mb-2">
          <i class="bi bi-exclamation-triangle me-1"></i>Hindi pa ma-delete si <strong>{{ archiveOf.name }}</strong>:
          {{ archiveOf.balanceC > 0 ? `may utang pa siyang ${pesoC(archiveOf.balanceC)}` : `may sobra siyang bayad na ${pesoC(-archiveOf.balanceC)}` }}.
        </div>
        <p class="small mb-0">Ayusin muna sa <strong>Utang history</strong>: Tumanggap ng bayad, o mag-Adjustment (hal. pinatawad). Kapag ₱0.00 na, puwede na siyang i-delete.</p>
      </template>
      <template v-else-if="archiveOf.active">
        <p class="small">I-delete si <strong>{{ archiveOf.name }}</strong>?</p>
        <ul class="small mb-0 ps-3">
          <li>Mawawala siya sa listahan at hindi na mapipili sa POS.</li>
          <li>Hindi mabubura ang mga benta at utang history niya (kailangan sa reports).</li>
          <li>Nagkamali? Maibabalik siya anumang oras: piliin ang <strong>Na-delete</strong> sa filter, tapos <strong>Ibalik</strong>.</li>
        </ul>
      </template>
      <p v-else class="small mb-0">Ibalik si <strong>{{ archiveOf.name }}</strong>? Lalabas ulit siya sa listahan at sa POS.</p>
      <div v-if="archiveErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ archiveErr }}</div>
      <template #footer>
        <template v-if="archiveOf.active && archiveOf.balanceC !== 0">
          <button class="btn btn-light btn-sm" @click="archiveOf = null">Isara</button>
          <button class="btn btn-primary btn-sm" @click="archiveToUtang"><i class="bi bi-journal-text me-1"></i>Buksan ang Utang history</button>
        </template>
        <template v-else>
          <button class="btn btn-light btn-sm" @click="archiveOf = null">Kanselahin</button>
          <button class="btn btn-sm" :class="archiveOf.active ? 'btn-danger' : 'btn-success'" :disabled="archiveBusy" @click="confirmArchive">
            <span v-if="archiveBusy" class="spinner-border spinner-border-sm me-1"></span>{{ archiveOf.active ? "Delete" : "Ibalik" }}
          </button>
        </template>
      </template>
    </AppModal>

    <CustomerProfileModal v-if="view?.kind === 'profile'" :customer-id="view.id" @close="view = null" @saved="onProfileSaved" />
    <CustomerOrdersModal v-if="view?.kind === 'orders'" :customer-id="view.id" :customer-name="view.name" @close="view = null" @changed="load" />
    <CustomerUtangModal v-if="view?.kind === 'utang'" :customer-id="view.id" @close="view = null" @changed="load" />

    <AppModal v-if="modal" title="Bagong Customer" icon="bi-person-plus" @close="modal = false">
      <form id="custForm" @submit.prevent="save">
        <div class="mb-2"><label class="form-label small fw-semibold" for="cName">Pangalan</label><input id="cName" v-model.trim="form.name" class="form-control form-control-sm" /></div>
        <div class="row g-2 mb-2">
          <div class="col-6"><label class="form-label small fw-semibold" for="cPhone">Phone</label><input id="cPhone" v-model.trim="form.phone" class="form-control form-control-sm" /></div>
          <div v-if="isAdmin" class="col-6">
            <label class="form-label small fw-semibold" for="cLimit">Credit limit (₱)</label>
            <input id="cLimit" v-model="form.creditLimit" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0 = bawal mag-utang" />
          </div>
        </div>
        <div v-if="isAdmin" class="row g-2 mb-2">
          <div class="col-6">
            <label class="form-label small fw-semibold" for="cOpen">Kasalukuyang utang (₱) <span class="fw-normal text-muted">optional</span></label>
            <input id="cOpen" v-model="form.openingBalance" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" aria-describedby="cOpenHelp" />
          </div>
          <div class="col-6">
            <label class="form-label small fw-semibold" for="cOpenDate">Kailan inutang <span class="fw-normal text-muted">optional</span></label>
            <input id="cOpenDate" v-model="form.openingDate" type="date" :max="todayPH()" min="2000-01-01" class="form-control form-control-sm" :disabled="!(Number(form.openingBalance) > 0)" aria-describedby="cOpenHelp" />
          </div>
          <div id="cOpenHelp" class="col-12 form-text mt-0">
            Utang na nasa kuwaderno na bago gamitin ang app. Blangkong petsa = ngayon. Ang petsa ang batayan ng "ilang araw nang utang" (aging).
            <span v-if="openingOverLimit" class="text-warning-emphasis d-block"><i class="bi bi-exclamation-triangle me-1"></i>Lampas na sa credit limit: hindi muna siya makakautang sa POS hangga't hindi nababawasan o tinataasan ang limit.</span>
          </div>
        </div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="cAddr">Address</label><input id="cAddr" v-model.trim="form.address" class="form-control form-control-sm" /></div>
        <div class="mb-2"><label class="form-label small fw-semibold" for="cNotes">Notes</label><input id="cNotes" v-model.trim="form.notes" class="form-control form-control-sm" /></div>
        <div v-if="!isAdmin" class="small text-muted">Credit limit: {{ pesoC(auth.settings.defaultCreditLimitC ?? 500000) }} (default ng negosyo; ang Admin ang puwedeng magpalit).</div>
        <div v-if="formErr" class="alert alert-danger small py-2 mt-2 mb-0">{{ formErr }}</div>
      </form>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="modal = false">Kanselahin</button>
        <button class="btn btn-primary btn-sm" type="submit" form="custForm" :disabled="busy">I-save</button>
      </template>
    </AppModal>
  </div>
</template>
