<script setup>
import { ref, reactive, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import { businessDay } from "../../utils/phTime.js";
import { PAYMENT_LABELS, SALE_STATUS } from "../../utils/labels.js";
import SaleDetailModal from "../../components/SaleDetailModal.vue";

// Sales Record — cashier: sariling benta; admin: lahat sa branch
const auth = useAuthStore();
const route = useRoute();
const f = reactive({ day: route.query.session || route.query.customer ? "" : businessDay(), status: "", q: "", session: route.query.session || "", customer: route.query.customer || "" });
const page = ref(1);
const data = ref({ rows: [], total: 0, totals: {} });
const loading = ref(false);
const error = ref("");
const openId = ref("");

const fmtTime = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", timeStyle: "short", dateStyle: f.day ? undefined : "short" });
const methods = (r) => [...new Set((r.payments || []).map((p) => PAYMENT_LABELS[p.method] || p.method))].join(" + ");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const params = { page: page.value, limit: 50, day: f.day || undefined, status: f.status || undefined, q: f.q || undefined, session: f.session || undefined, customer: f.customer || undefined };
    data.value = (await api.get("/sales", { params })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
let t;
watch(() => [f.day, f.status, f.session, f.customer], () => { page.value = 1; load(); });
watch(() => f.q, () => { clearTimeout(t); t = setTimeout(() => { page.value = 1; load(); }, 300); });
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-receipt-cutoff me-2"></i>Sales Record</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <span v-if="!auth.can('sales.read_branch')" class="badge text-bg-light border">Sariling benta lang</span>
      <router-link v-if="auth.can('sales.create')" to="/pos" class="btn btn-primary btn-sm ms-auto"><i class="bi bi-cart-check me-1"></i>POS</router-link>
    </div>

    <div class="row g-2 mb-3">
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Benta</div><div class="fs-5 fw-bold">{{ pesoC(data.totals.salesC) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Refunds</div><div class="fs-5 fw-bold text-warning-emphasis">{{ pesoC(data.totals.refundedC) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Net</div><div class="fs-5 fw-bold text-success">{{ pesoC(data.totals.netC) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm rounded-4"><div class="card-body py-2">
          <div class="small text-muted">Bilang ng benta</div><div class="fs-5 fw-bold">{{ data.totals.count || 0 }}</div>
        </div></div>
      </div>
    </div>

    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-3">
        <div class="row g-2 mb-2">
          <div class="col-6 col-md-3">
            <input v-model="f.day" type="date" class="form-control form-control-sm" aria-label="Petsa" />
          </div>
          <div class="col-6 col-md-3">
            <select v-model="f.status" class="form-select form-select-sm" aria-label="Status">
              <option value="">Lahat ng status</option>
              <option v-for="(v, k) in SALE_STATUS" :key="k" :value="k">{{ v[0] }}</option>
            </select>
          </div>
          <div class="col-md-4">
            <input v-model.trim="f.q" class="form-control form-control-sm" placeholder="Sale no. (hal. 000123)" aria-label="Hanapin ang sale no." />
          </div>
          <div v-if="f.customer" class="col-md-2">
            <button class="btn btn-outline-secondary btn-sm w-100" @click="f.customer = ''">Isang customer lang <i class="bi bi-x"></i></button>
          </div>
          <div v-if="f.session" class="col-md-2">
            <button class="btn btn-outline-secondary btn-sm w-100" @click="f.session = ''">Isang shift lang <i class="bi bi-x"></i></button>
          </div>
        </div>
        <div v-if="error" class="alert alert-danger small">{{ error }}</div>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead class="small text-muted"><tr><th>Sale no.</th><th>Oras</th><th>Cashier</th><th>Items</th><th>Bayad</th><th class="text-end">Total</th><th>Status</th></tr></thead>
            <tbody>
              <tr v-if="loading"><td colspan="7" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
              <tr v-else-if="!data.rows.length"><td colspan="7" class="text-center text-muted py-4">Walang benta.</td></tr>
              <tr v-for="r in data.rows" v-else :key="r._id" role="button" @click="openId = r._id">
                <td class="fw-semibold">{{ r.saleNo }}</td>
                <td class="small">{{ fmtTime(r.soldAt) }}</td>
                <td class="small">{{ r.cashierName }}<div v-if="r.customerName" class="text-muted text-truncate" style="max-width: 180px" :title="r.customerName"><i class="bi bi-person"></i> {{ r.customerName }}</div></td>
                <td class="small">{{ r.itemCount }}</td>
                <td class="small">{{ methods(r) }}</td>
                <td class="text-end" :class="{ 'text-decoration-line-through text-muted': r.status === 'VOIDED' }">
                  {{ pesoC(r.totalC) }}<div v-if="r.refundedC" class="small text-warning-emphasis">-{{ pesoC(r.refundedC) }}</div>
                </td>
                <td><span class="badge" :class="SALE_STATUS[r.status]?.[1]">{{ SALE_STATUS[r.status]?.[0] }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="data.total > 50" class="d-flex justify-content-end gap-2 mt-2">
          <button class="btn btn-light btn-sm" :disabled="page === 1" @click="page--; load()">‹ Nauna</button>
          <span class="small align-self-center">Page {{ page }} / {{ Math.ceil(data.total / 50) }}</span>
          <button class="btn btn-light btn-sm" :disabled="page * 50 >= data.total" @click="page++; load()">Susunod ›</button>
        </div>
      </div>
    </div>

    <SaleDetailModal v-if="openId" :sale-id="openId" @close="openId = ''" @changed="load" />
  </div>
</template>
