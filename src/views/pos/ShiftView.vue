<script setup>
import { ref, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import AppModal from "../../components/AppModal.vue";
import ShiftCard from "../../components/ShiftCard.vue";

// Cash Shift — sariling shift (open / cash in-out / close). Ang ADMIN ay nakikita rin
// ang lahat ng shift sa branch at pwedeng magsara ng shift ng cashier.
const auth = useAuthStore();
const mine = ref(null);
const canPayout = ref(false);
const otherBranch = ref(false);
const loading = ref(true);
const error = ref("");
const notice = ref("");
const history = ref([]);
const picked = ref(null);
const openFloat = ref("");
const opening = ref(false);
const manage = auth.can("cash.session.manage");

const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—");

async function load() {
  error.value = "";
  try {
    const [cur, hist] = await Promise.all([
      api.get("/cash-sessions/current"),
      api.get("/cash-sessions", { params: { limit: 30 } }),
    ]);
    mine.value = cur.data.session;
    canPayout.value = !!cur.data.cashierCanPayout;
    otherBranch.value = !!cur.data.otherBranch;
    history.value = hist.data.rows;
    if (picked.value) picked.value = (await api.get(`/cash-sessions/${picked.value._id}`)).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
async function openShift() {
  opening.value = true;
  error.value = "";
  try {
    await api.post("/cash-sessions/open", { openingFloat: openFloat.value || 0 });
    openFloat.value = "";
    await load();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    opening.value = false;
  }
}
async function onChanged(what) {
  if (what === "closed") notice.value = "Naisara ang shift. Naka-save ang bilang at variance.";
  await load();
}
async function pick(row) {
  picked.value = (await api.get(`/cash-sessions/${row._id}`)).data;
}
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-cash-coin me-2"></i>Cash Shift</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <router-link v-if="auth.can('sales.create')" to="/pos" class="btn btn-primary btn-sm ms-auto"><i class="bi bi-cart-check me-1"></i>POS</router-link>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success small">{{ notice }}</div>
    <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border spinner-border-sm"></span></div>

    <template v-else>
      <div class="card border-0 shadow-sm rounded-4 mb-3">
        <div class="card-body p-3">
          <h6 class="fw-bold mb-3">Ang shift ko</h6>
          <div v-if="mine && otherBranch" class="alert alert-warning small">Ang bukas mong shift ay nasa ibang branch. Makikita at maisasara mo pa rin ito dito.</div>
          <ShiftCard v-if="mine" :shift="mine" :can-payout="canPayout" @changed="onChanged" />
          <form v-else class="row g-2 align-items-end" style="max-width: 460px" @submit.prevent="openShift">
            <div class="col-7">
              <label class="form-label small fw-semibold" for="shiftFloat">Opening float (₱)</label>
              <input id="shiftFloat" v-model="openFloat" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0.00" />
            </div>
            <div class="col-5"><button class="btn btn-primary btn-sm w-100" :disabled="opening">Open Shift</button></div>
            <div class="col-12 small text-muted">Wala kang bukas na shift.</div>
          </form>
        </div>
      </div>

      <div class="card border-0 shadow-sm rounded-4">
        <div class="card-body p-3">
          <h6 class="fw-bold mb-3">{{ manage ? "Mga shift sa branch" : "Mga nakaraang shift ko" }}</h6>
          <div class="table-responsive">
            <table class="table table-sm table-hover align-middle small mb-0">
              <thead class="text-muted"><tr><th>Cashier</th><th>Bukas</th><th>Sarado</th><th class="text-end">Dapat</th><th class="text-end">Nabilang</th><th class="text-end">Variance</th><th></th></tr></thead>
              <tbody>
                <tr v-if="!history.length"><td colspan="7" class="text-center text-muted py-3">Wala pa.</td></tr>
                <tr v-for="h in history" :key="h._id" role="button" @click="pick(h)">
                  <td class="fw-semibold">{{ h.cashierName }}</td>
                  <td>{{ fmtDate(h.openedAt) }}</td>
                  <td><span v-if="h.status === 'OPEN'" class="badge text-bg-success">Bukas</span><span v-else>{{ fmtDate(h.closedAt) }}</span></td>
                  <td class="text-end">{{ pesoC(h.status === "OPEN" ? h.summary?.expectedC : h.expectedC) }}</td>
                  <td class="text-end">{{ h.status === "OPEN" ? "—" : pesoC(h.countedC) }}</td>
                  <td class="text-end" :class="h.varianceC < 0 ? 'text-danger' : h.varianceC > 0 ? 'text-primary' : ''">
                    {{ h.status === "OPEN" ? "—" : (h.varianceC > 0 ? "+" : "") + pesoC(h.varianceC) }}
                  </td>
                  <td class="text-end"><i class="bi bi-chevron-right"></i></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>

    <AppModal v-if="picked" :title="`Shift ni ${picked.cashierName}`" icon="bi-cash-coin" size="modal-xl" @close="picked = null">
      <ShiftCard :shift="picked" :can-payout="canPayout" @changed="onChanged" />
    </AppModal>
  </div>
</template>
