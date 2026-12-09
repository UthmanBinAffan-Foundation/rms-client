<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC, fmtM } from "../../utils/qty.js";
import { PAYMENT_LABELS } from "../../utils/labels.js";
import { businessDay, formatLongDatePH } from "../../utils/phTime.js";
import DailyBars from "../../components/DailyBars.vue";

// Dashboard. ADMIN: KPIs ng branch (o lahat ng branch). CASHIER: sariling shift at benta ngayon.
const auth = useAuthStore();
const canReports = auth.can("reports.operational.read");
const allBranches = ref(false);
const d = ref(null);
const mine = ref(null);
const mySales = ref(null);
const loading = ref(true);
const error = ref("");

const fmtTime = (x) => new Date(x).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
const quiet = computed(() => d.value && !d.value.today.salesCount && d.value.last7.every((x) => !x.netC));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    if (canReports) {
      d.value = (await api.get("/reports/dashboard", { params: allBranches.value ? { branch: "all" } : {} })).data;
    } else {
      const [cur, sales] = await Promise.all([
        api.get("/cash-sessions/current"),
        api.get("/sales", { params: { day: businessDay(), limit: 5 } }),
      ]);
      mine.value = cur.data.session;
      mySales.value = sales.data;
    }
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
const toggleAll = () => { allBranches.value = !allBranches.value; load(); };
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-end gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Magandang araw, {{ auth.fullName || auth.username }}!</h5>
        <div class="text-muted small">{{ formatLongDatePH() }} · {{ auth.businessName }}</div>
      </div>
      <div class="ms-auto d-flex gap-2 align-items-center">
        <button v-if="canReports && auth.branches.length > 1" class="btn btn-sm" :class="allBranches ? 'btn-primary' : 'btn-outline-secondary'" @click="toggleAll">
          <i class="bi bi-diagram-3 me-1"></i>{{ allBranches ? "Lahat ng branch" : auth.activeBranch?.name }}
        </button>
        <span v-else class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
        <button class="btn btn-light btn-sm" aria-label="I-refresh" @click="load"><i class="bi bi-arrow-clockwise"></i></button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div v-if="loading && !d && !mine && !mySales" class="text-center py-5"><span class="spinner-border spinner-border-sm"></span></div>

    <!-- ============ ADMIN ============ -->
    <template v-if="canReports && d">
      <div v-if="quiet" class="alert alert-light border small">
        <i class="bi bi-list-check me-1"></i><strong>Unang setup:</strong>
        <router-link to="/products" class="ms-2">Products</router-link> ·
        <router-link to="/inventory">Opening stock</router-link> ·
        <router-link to="/users">Cashier account</router-link> ·
        <router-link to="/settings">Settings</router-link> — tapos, mag-open ng shift sa <router-link to="/pos">POS</router-link>.
      </div>

      <div class="row g-3 mb-3">
        <div class="col-6 col-xl-3">
          <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
            <div class="small text-muted">Benta ngayon (net)</div>
            <div class="fs-3 fw-bold text-primary">{{ pesoC(d.today.netC) }}</div>
            <div class="small text-muted">{{ d.today.salesCount }} benta · avg {{ pesoC(d.today.avgTicketC) }}</div>
          </div></div>
        </div>
        <div v-if="d.today.grossProfitC !== undefined" class="col-6 col-xl-3">
          <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
            <div class="small text-muted">Gross profit (tantiya)</div>
            <div class="fs-3 fw-bold text-success">{{ pesoC(d.today.grossProfitC) }}</div>
            <div class="small text-muted">Gastos ngayon: {{ pesoC(d.today.expensesC) }}</div>
          </div></div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
            <div class="small text-muted">Cash sa mga drawer</div>
            <div class="fs-3 fw-bold">{{ pesoC(d.cashInDrawersC) }}</div>
            <div class="small text-muted">{{ d.openShifts.length }} bukas na shift</div>
          </div></div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
            <div class="small text-muted">Kabuuang utang</div>
            <div class="fs-3 fw-bold text-danger">{{ pesoC(d.receivableC) }}</div>
            <div class="small text-muted">{{ d.customersWithBalance }} customer · nakolekta ngayon {{ pesoC(d.today.collectionsC) }}</div>
          </div></div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-7">
          <div class="card border-0 shadow-sm rounded-4 mb-3"><div class="card-body">
            <div class="d-flex align-items-baseline mb-2">
              <h6 class="fw-bold mb-0">Net sales — huling 7 araw</h6>
              <router-link to="/reports?r=sales-summary" class="small ms-auto">Report</router-link>
            </div>
            <DailyBars :days="d.last7" />
          </div></div>

          <div class="card border-0 shadow-sm rounded-4"><div class="card-body">
            <h6 class="fw-bold">Top products ngayon</h6>
            <table class="table table-sm small mb-0">
              <tbody>
                <tr v-if="!d.topProducts.length"><td class="text-muted">Wala pang benta ngayon.</td></tr>
                <tr v-for="p in d.topProducts" :key="p._id"><td>{{ p.name }}</td><td class="text-end text-muted">{{ fmtM(p.qtyM) }} {{ p.baseUnit }}</td><td class="text-end fw-semibold">{{ pesoC(p.netC) }}</td></tr>
              </tbody>
            </table>
          </div></div>
        </div>

        <div class="col-lg-5">
          <div class="card border-0 shadow-sm rounded-4 mb-3"><div class="card-body">
            <h6 class="fw-bold">Bayad ngayon</h6>
            <table class="table table-sm small mb-0">
              <tbody>
                <tr v-if="!Object.keys(d.today.byMethod).length"><td class="text-muted">Wala pa.</td></tr>
                <tr v-for="(c, m) in d.today.byMethod" :key="m"><td>{{ PAYMENT_LABELS[m] || m }}</td><td class="text-end">{{ pesoC(c) }}</td></tr>
                <tr v-if="d.today.refundedC"><td class="text-muted">Refunds</td><td class="text-end text-muted">−{{ pesoC(d.today.refundedC) }}</td></tr>
                <tr v-if="d.today.voidCount"><td class="text-muted">Void</td><td class="text-end text-muted">{{ d.today.voidCount }}</td></tr>
              </tbody>
            </table>
          </div></div>

          <div class="card border-0 shadow-sm rounded-4 mb-3"><div class="card-body">
            <div class="d-flex align-items-baseline mb-2"><h6 class="fw-bold mb-0">Mga bukas na shift</h6><router-link to="/shift" class="small ms-auto">Cash Shift</router-link></div>
            <div v-if="!d.openShifts.length" class="small text-muted">Walang bukas na shift.</div>
            <div v-for="s in d.openShifts" :key="s._id" class="d-flex justify-content-between small py-1 border-bottom">
              <span><i class="bi bi-person me-1"></i>{{ s.cashierName }} <span class="text-muted">mula {{ fmtTime(s.openedAt) }} · {{ s.salesCount }} benta</span></span>
              <span class="fw-semibold">{{ pesoC(s.expectedC) }}</span>
            </div>
          </div></div>

          <div class="card border-0 shadow-sm rounded-4"><div class="card-body">
            <div class="d-flex align-items-baseline mb-2">
              <h6 class="fw-bold mb-0"><i class="bi bi-exclamation-triangle text-warning me-1"></i>Mababang stock <span class="badge text-bg-warning ms-1">{{ d.lowStockCount }}</span></h6>
              <router-link to="/reports?r=low-stock" class="small ms-auto">Lahat</router-link>
            </div>
            <div v-if="!d.lowStock.length" class="small text-muted">Walang produkto na mababa sa reorder point.</div>
            <div v-for="p in d.lowStock" :key="p.product" class="d-flex justify-content-between small py-1 border-bottom">
              <span>{{ p.name }}</span>
              <span><strong :class="p.qtyM <= 0 ? 'text-danger' : ''">{{ fmtM(p.qtyM) }}</strong> <span class="text-muted">/ {{ fmtM(p.reorderPointM) }} {{ p.baseUnit }}</span></span>
            </div>
          </div></div>
        </div>
      </div>
    </template>

    <!-- ============ CASHIER ============ -->
    <div v-else-if="!canReports && !loading" class="row g-3">
      <div class="col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
          <h6 class="fw-bold"><i class="bi bi-cash-coin me-2 text-primary"></i>Ang shift ko</h6>
          <template v-if="mine">
            <div class="small text-muted">Bukas mula {{ fmtTime(mine.openedAt) }}</div>
            <div class="fs-3 fw-bold">{{ pesoC(mine.summary.expectedC) }}</div>
            <div class="small text-muted mb-3">dapat na cash sa drawer · {{ mine.summary.salesCount }} benta</div>
            <router-link to="/pos" class="btn btn-primary btn-sm me-2"><i class="bi bi-cart-check me-1"></i>POS</router-link>
            <router-link to="/shift" class="btn btn-outline-secondary btn-sm">Cash Shift</router-link>
          </template>
          <template v-else>
            <p class="small text-muted">Wala kang bukas na shift.</p>
            <router-link to="/pos" class="btn btn-primary btn-sm"><i class="bi bi-door-open me-1"></i>Mag-open ng shift</router-link>
          </template>
        </div></div>
      </div>
      <div class="col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100"><div class="card-body">
          <h6 class="fw-bold"><i class="bi bi-receipt me-2 text-primary"></i>Benta ko ngayon</h6>
          <div class="fs-3 fw-bold">{{ pesoC(mySales?.totals.netC) }}</div>
          <div class="small text-muted mb-2">{{ mySales?.totals.count || 0 }} benta</div>
          <div v-for="s in mySales?.rows || []" :key="s._id" class="d-flex justify-content-between small border-bottom py-1">
            <span>{{ s.saleNo }} <span class="text-muted">{{ fmtTime(s.soldAt) }}</span></span><span>{{ pesoC(s.totalC) }}</span>
          </div>
          <router-link to="/sales" class="small d-inline-block mt-2">Lahat ng benta ko</router-link>
        </div></div>
      </div>
    </div>
  </div>
</template>
