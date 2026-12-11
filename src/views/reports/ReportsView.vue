<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC, pesoMC, fmtM, MOVEMENT_LABELS } from "../../utils/qty.js";
import { PAYMENT_LABELS } from "../../utils/labels.js";
import { businessDay } from "../../utils/phTime.js";
import { printElement } from "../../utils/print.js";
import { downloadCsv } from "../../utils/csv.js";

// ============================================================================
// Reports (ADMIN). Iisang page: pumili ng report, petsa, at branch (o lahat).
// Export: CSV (Excel) at I-print / Save as PDF. Ang cost/profit ay financial lang.
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const FIN = auth.can("reports.financial.read");

// Column types: C (pera), MC (cost kada base unit), M (dami + base unit), int, pct, date, dt, text
const ALL_REPORTS = [
  { key: "sales-summary", label: "Sales summary", icon: "bi-graph-up", range: true, cols: [
    { k: "day", l: "Araw", t: "text" }, { k: "count", l: "Benta", t: "int" }, { k: "grossC", l: "Gross", t: "C" },
    { k: "discountC", l: "Discount", t: "C" }, { k: "refundedC", l: "Refunds", t: "C" }, { k: "netC", l: "Net sales", t: "C" },
    { k: "creditC", l: "Utang", t: "C" }, { k: "avgTicketC", l: "Avg / benta", t: "C" }, { k: "voidCount", l: "Void", t: "int" },
  ] },
  { key: "product-sales", label: "Product sales", icon: "bi-box", range: true, cols: [
    { k: "name", l: "Produkto", t: "text" }, { k: "qtyM", l: "Nabenta", t: "M" }, { k: "refundedQtyM", l: "Na-refund", t: "M" },
    { k: "discountC", l: "Discount", t: "C" }, { k: "netC", l: "Net sales", t: "C" },
    { k: "cogsC", l: "Cost", t: "C", fin: true }, { k: "profitC", l: "Gross profit", t: "C", fin: true }, { k: "marginPct", l: "Margin", t: "pct", fin: true },
  ] },
  { key: "inventory", label: "Inventory on hand", icon: "bi-boxes", range: false, cols: [
    { k: "name", l: "Produkto", t: "text" }, { k: "category", l: "Kategorya", t: "text" }, { k: "qtyM", l: "Stock", t: "M" },
    { k: "reorderPointM", l: "Reorder point", t: "M" }, { k: "avgCostMC", l: "Avg cost", t: "MC", fin: true }, { k: "valueC", l: "Halaga", t: "C", fin: true },
  ] },
  { key: "low-stock", label: "Low stock", icon: "bi-exclamation-triangle", range: false, cols: [
    { k: "name", l: "Produkto", t: "text" }, { k: "qtyM", l: "Stock", t: "M" }, { k: "reorderPointM", l: "Reorder point", t: "M" },
  ] },
  { key: "stock-movements", label: "Stock movements", icon: "bi-arrow-left-right", range: true, cols: [
    { k: "at", l: "Oras", t: "dt" }, { k: "name", l: "Produkto", t: "text" }, { k: "typeLabel", l: "Uri", t: "text" },
    { k: "deltaM", l: "Galaw", t: "M" }, { k: "afterM", l: "Pagkatapos", t: "M" }, { k: "reason", l: "Dahilan / ref", t: "text" }, { k: "by", l: "Ni", t: "text" },
  ] },
  { key: "cashier-shifts", label: "Cashier shifts", icon: "bi-cash-coin", range: true, cols: [
    { k: "cashierName", l: "Cashier", t: "text" }, { k: "openedAt", l: "Bukas", t: "dt" }, { k: "closedAt", l: "Sarado", t: "dt" },
    { k: "salesCount", l: "Benta", t: "int" }, { k: "netSalesC", l: "Net sales", t: "C" }, { k: "expectedC", l: "Dapat", t: "C" },
    { k: "countedC", l: "Nabilang", t: "C" }, { k: "varianceC", l: "Variance", t: "C" }, { k: "varianceReason", l: "Dahilan", t: "text" },
  ] },
  { key: "purchases", label: "Purchases", icon: "bi-bag-check", range: true, fin: true, cols: [
    { k: "receivedDate", l: "Petsa", t: "date" }, { k: "grNo", l: "GR no.", t: "text" }, { k: "supplierName", l: "Supplier", t: "text" },
    { k: "invoiceRef", l: "Invoice", t: "text" }, { k: "deliveryChargeC", l: "Delivery", t: "C" }, { k: "totalC", l: "Total", t: "C" },
  ] },
  { key: "expenses", label: "Expenses", icon: "bi-wallet2", range: true, fin: true, cols: [
    { k: "date", l: "Petsa", t: "date" }, { k: "expenseNo", l: "No.", t: "text" }, { k: "categoryName", l: "Kategorya", t: "text" },
    { k: "payee", l: "Binayaran", t: "text" }, { k: "methodLabel", l: "Paraan", t: "text" }, { k: "amountC", l: "Halaga", t: "C" },
  ] },
  { key: "receivables", label: "Receivables / aging", icon: "bi-person-lines-fill", range: false, fin: true, cols: [
    { k: "name", l: "Customer", t: "text" }, { k: "phone", l: "Phone", t: "text" }, { k: "d0_30", l: "0–30", t: "C" }, { k: "d31_60", l: "31–60", t: "C" },
    { k: "d61_90", l: "61–90", t: "C" }, { k: "d90p", l: "90+", t: "C" }, { k: "totalC", l: "Kabuuan", t: "C" },
  ] },
  { key: "profit", label: "Profit estimate", icon: "bi-calculator", range: true, fin: true, cols: [] },
  // Multi-business / multi-branch
  { key: "by-business", label: "Kada uri ng negosyo", icon: "bi-shop-window", range: true, cols: [
    { k: "name", l: "Negosyo", t: "text" }, { k: "count", l: "Benta", t: "int" }, { k: "products", l: "Produkto", t: "int" },
    { k: "discountC", l: "Discount", t: "C" }, { k: "netC", l: "Net sales", t: "C" }, { k: "sharePct", l: "Bahagi", t: "pct" },
    { k: "cogsC", l: "Cost", t: "C", fin: true }, { k: "profitC", l: "Gross profit", t: "C", fin: true }, { k: "marginPct", l: "Margin", t: "pct", fin: true },
  ] },
  { key: "branch-compare", label: "Paghahambing ng branch", icon: "bi-columns-gap", range: true, allOnly: true, multiBranch: true, cols: [
    { k: "name", l: "Branch", t: "text" }, { k: "count", l: "Benta", t: "int" }, { k: "avgTicketC", l: "Avg / benta", t: "C" },
    { k: "netC", l: "Net sales", t: "C" }, { k: "sharePct", l: "Bahagi", t: "pct" },
    { k: "profitC", l: "Gross profit", t: "C", fin: true }, { k: "marginPct", l: "Margin", t: "pct", fin: true },
    { k: "expensesC", l: "Expenses", t: "C", fin: true }, { k: "netProfitC", l: "Net profit", t: "C", fin: true }, { k: "stockValueC", l: "Halaga ng stock", t: "C", fin: true },
  ] },
];
// Computed: ang bilang ng branch ay nare-refresh pagka-load (MainLayout → refreshMe)
const REPORTS = computed(() => ALL_REPORTS.filter((r) => (!r.fin || FIN) && (!r.multiBranch || auth.branches.length > 1)));

const today = businessDay();
const shift = (day, n) => businessDay(new Date(new Date(`${day}T12:00:00+08:00`).getTime() + n * 86400000));
const PRESETS = [
  { l: "Ngayon", f: () => [today, today] },
  { l: "Kahapon", f: () => [shift(today, -1), shift(today, -1)] },
  { l: "7 araw", f: () => [shift(today, -6), today] },
  { l: "Ngayong buwan", f: () => [`${today.slice(0, 8)}01`, today] },
  { l: "Nakaraang buwan", f: () => {
    const first = `${today.slice(0, 8)}01`;
    const lastPrev = shift(first, -1);
    return [`${lastPrev.slice(0, 8)}01`, lastPrev];
  } },
];

const current = ref(ALL_REPORTS.find((r) => r.key === route.query.r && (!r.fin || FIN)) || ALL_REPORTS[0]);
const f = reactive({ from: today, to: today, all: false });
const data = ref(null);
const loading = ref(false);
const error = ref("");
const reportEl = ref(null);

const cols = computed(() => current.value.cols.filter((c) => !c.fin || FIN));
const rows = computed(() => {
  const r = data.value?.rows || [];
  if (current.value.key === "stock-movements") return r.map((x) => ({ ...x, typeLabel: MOVEMENT_LABELS[x.type] || x.type }));
  if (current.value.key === "expenses") return r.map((x) => ({ ...x, methodLabel: (PAYMENT_LABELS[x.method] || x.method) + (x.fromDrawer ? " (drawer)" : "") }));
  if (current.value.key === "receivables") return r.map((x) => ({ ...x, ...x.aging }));
  return r;
});
const unitOf = (row, k) => row.baseUnit || "";

const fmt = (row, c) => {
  const v = row[c.k];
  if (v === null || v === undefined || v === "") return c.t === "C" && c.k === "countedC" ? "—" : v ?? "";
  switch (c.t) {
    case "C": return pesoC(v);
    case "MC": return pesoMC(v);
    case "M": return `${fmtM(v)} ${unitOf(row, c.k)}`;
    case "pct": return `${v}%`;
    case "int": return String(v);
    case "date": return new Date(v).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" });
    case "dt": return new Date(v).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" });
    default: return String(v);
  }
};
const csvVal = (row, c) => {
  const v = row[c.k];
  if (v === null || v === undefined) return "";
  if (c.t === "C") return (v / 100).toFixed(2);
  if (c.t === "MC") return (v / 100000).toFixed(4);
  if (c.t === "M") return v / 1000;
  if (c.t === "date") return new Date(v).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  if (c.t === "dt") return new Date(v).toLocaleString("en-CA", { timeZone: "Asia/Manila", hour12: false });
  return v;
};
const isNum = (c) => ["C", "MC", "M", "int", "pct"].includes(c.t);
const negClass = (row, c) => (c.t === "C" && row[c.k] < 0 ? "text-danger" : c.k === "deltaM" && row[c.k] > 0 ? "text-success" : "");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const params = { ...(current.value.range ? { from: f.from, to: f.to } : {}), ...(f.all ? { branch: "all" } : {}) };
    data.value = (await api.get(`/reports/${current.value.key}`, { params })).data;
  } catch (e) {
    error.value = errMsg(e);
    data.value = null;
  } finally {
    loading.value = false;
  }
}
function pick(r) {
  current.value = r;
  data.value = null;
  router.replace({ query: { r: r.key } });
}
function preset(p) {
  [f.from, f.to] = p.f();
}
watch([current, () => f.from, () => f.to, () => f.all], load);

function exportCsv() {
  if (!data.value) return;
  const name = `${current.value.key}_${current.value.range ? `${f.from}_${f.to}` : today}${f.all ? "_lahat" : ""}.csv`;
  if (current.value.key === "profit") {
    const p = data.value;
    return downloadCsv(name, ["Item", "Halaga"], [
      ["Net sales", (p.netSalesC / 100).toFixed(2)], ["Cost of goods sold", (p.cogsC / 100).toFixed(2)],
      ["Gross profit", (p.grossProfitC / 100).toFixed(2)], ["Expenses", (p.expensesC / 100).toFixed(2)], ["Net profit (tantiya)", (p.netProfitC / 100).toFixed(2)],
    ]);
  }
  downloadCsv(name, cols.value.map((c) => c.l + (c.t === "M" ? " (base unit)" : "")).concat(cols.value.some((c) => c.t === "M") ? ["Base unit"] : []),
    rows.value.map((r) => cols.value.map((c) => csvVal(r, c)).concat(cols.value.some((c) => c.t === "M") ? [r.baseUnit || ""] : [])));
}
const printPdf = () => printElement(reportEl.value, cols.value.length > 7 ? "A4 landscape" : "A4");

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-bar-chart-line me-2"></i>Reports</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ f.all || current.allOnly ? "Lahat ng branch" : auth.activeBranch?.name }}</span>
    </div>

    <div class="row g-3">
      <div class="col-lg-3">
        <div class="list-group shadow-sm rounded-4">
          <button v-for="r in REPORTS" :key="r.key" type="button" class="list-group-item list-group-item-action small d-flex align-items-center"
            :class="{ active: current.key === r.key }" @click="pick(r)">
            <i :class="['bi', r.icon, 'me-2']"></i>{{ r.label }}
          </button>
        </div>
      </div>

      <div class="col-lg-9">
        <div class="card border-0 shadow-sm rounded-4">
          <div class="card-body p-3">
            <!-- Filters: isang hanay sa itaas -->
            <div class="d-flex flex-wrap align-items-end gap-2 mb-3">
              <template v-if="current.range">
                <div><label class="form-label small mb-0" for="rFrom">Mula</label><input id="rFrom" v-model="f.from" type="date" :max="today" class="form-control form-control-sm" /></div>
                <div><label class="form-label small mb-0" for="rTo">Hanggang</label><input id="rTo" v-model="f.to" type="date" :max="today" class="form-control form-control-sm" /></div>
                <div class="btn-group btn-group-sm" role="group" aria-label="Mabilis na petsa">
                  <button v-for="p in PRESETS" :key="p.l" type="button" class="btn btn-outline-secondary" @click="preset(p)">{{ p.l }}</button>
                </div>
              </template>
              <div v-if="auth.branches.length > 1 && !current.allOnly" class="form-check ms-1 mb-1">
                <input id="rAll" v-model="f.all" class="form-check-input" type="checkbox" />
                <label class="form-check-label small" for="rAll">Lahat ng branch</label>
              </div>
              <div class="ms-auto d-flex gap-2">
                <button class="btn btn-outline-success btn-sm" :disabled="!data" @click="exportCsv"><i class="bi bi-filetype-csv me-1"></i>CSV</button>
                <button class="btn btn-outline-secondary btn-sm" :disabled="!data" @click="printPdf"><i class="bi bi-printer me-1"></i>Print / PDF</button>
              </div>
            </div>

            <div v-if="error" class="alert alert-danger small">{{ error }}</div>
            <div v-if="loading" class="text-center py-5"><span class="spinner-border spinner-border-sm"></span></div>

            <div v-else-if="data" ref="reportEl" class="report">
              <div class="mb-2">
                <div class="fw-bold">{{ auth.businessName }} — {{ current.label }}</div>
                <div class="small text-muted">{{ data.branch }}<span v-if="current.range"> · {{ data.from }}<span v-if="data.to !== data.from"> hanggang {{ data.to }}</span></span></div>
              </div>

              <!-- Profit: buod lang -->
              <template v-if="current.key === 'profit'">
                <table class="table table-sm" style="max-width: 460px">
                  <tbody>
                    <tr><td>Net sales <span class="text-muted small">({{ data.salesCount }} benta)</span></td><td class="text-end">{{ pesoC(data.netSalesC) }}</td></tr>
                    <tr><td>− Cost ng nabenta (COGS)</td><td class="text-end">{{ pesoC(data.cogsC) }}</td></tr>
                    <tr class="fw-semibold"><td>Gross profit <span class="text-muted small">({{ data.grossMarginPct }}%)</span></td><td class="text-end">{{ pesoC(data.grossProfitC) }}</td></tr>
                    <tr><td>− Expenses</td><td class="text-end">{{ pesoC(data.expensesC) }}</td></tr>
                    <tr class="fw-bold fs-5" :class="data.netProfitC < 0 ? 'text-danger' : 'text-success'"><td>Net profit (tantiya)</td><td class="text-end">{{ pesoC(data.netProfitC) }}</td></tr>
                  </tbody>
                </table>
                <div v-if="data.linesWithoutCost" class="alert alert-warning small py-2"><i class="bi bi-exclamation-triangle me-1"></i>{{ data.linesWithoutCost }} item ang walang cost (walang opening/receipt cost) — mas mataas ang lalabas na profit.</div>
                <div class="small text-muted"><i class="bi bi-info-circle me-1"></i>{{ data.disclosure }}</div>
              </template>

              <template v-else>
                <!-- Buod -->
                <div v-if="current.key === 'sales-summary'" class="row g-2 mb-3">
                  <div class="col-6 col-md-3"><div class="border rounded-3 p-2"><div class="small text-muted">Net sales</div><div class="fw-bold fs-5">{{ pesoC(data.totals.netC) }}</div></div></div>
                  <div class="col-6 col-md-3"><div class="border rounded-3 p-2"><div class="small text-muted">Benta</div><div class="fw-bold fs-5">{{ data.totals.count || 0 }}</div></div></div>
                  <div class="col-6 col-md-3"><div class="border rounded-3 p-2"><div class="small text-muted">Discounts</div><div class="fw-bold fs-5">{{ pesoC(data.totals.discountC) }}</div></div></div>
                  <div class="col-6 col-md-3"><div class="border rounded-3 p-2"><div class="small text-muted">Void</div><div class="fw-bold fs-5">{{ data.totals.voidCount || 0 }} <span class="small text-muted">({{ pesoC(data.totals.voidC) }})</span></div></div></div>
                </div>
                <div v-if="current.key === 'inventory' && data.totals.valueC !== undefined" class="mb-2 small">
                  Kabuuang halaga ng stock (sa average cost): <strong>{{ pesoC(data.totals.valueC) }}</strong> · {{ data.totals.products }} produkto · {{ data.totals.lowCount }} mababa
                </div>
                <div v-if="current.key === 'cashier-shifts'" class="mb-2 small">
                  {{ data.totals.shifts }} shift · kulang: <strong class="text-danger">{{ pesoC(data.totals.shortC) }}</strong> · sobra: <strong>{{ pesoC(data.totals.overC) }}</strong>
                </div>
                <div v-if="current.key === 'stock-movements' && data.truncated" class="alert alert-warning small py-1">Unang 2,000 galaw lang ang ipinapakita — paikliin ang petsa.</div>

                <div class="table-responsive">
                  <table class="table table-sm table-hover align-middle small mb-2">
                    <thead class="text-muted"><tr><th v-for="c in cols" :key="c.k" :class="{ 'text-end': isNum(c) }">{{ c.l }}</th></tr></thead>
                    <tbody>
                      <tr v-if="!rows.length"><td :colspan="cols.length" class="text-center text-muted py-4">Walang data sa napiling petsa.</td></tr>
                      <tr v-for="(r, i) in rows" :key="i" :class="{ 'table-warning': r.low }">
                        <td v-for="c in cols" :key="c.k" :class="[{ 'text-end text-nowrap': isNum(c) }, negClass(r, c)]">{{ fmt(r, c) }}</td>
                      </tr>
                    </tbody>
                    <tfoot v-if="data.totals && rows.length && ['sales-summary', 'product-sales', 'purchases', 'expenses', 'receivables', 'by-business', 'branch-compare'].includes(current.key)" class="fw-bold">
                      <tr>
                        <td v-for="(c, i) in cols" :key="c.k" :class="{ 'text-end': isNum(c) }">
                          {{ i === 0 ? "Kabuuan" : c.t === "C" && data.totals[c.k] !== undefined ? pesoC(data.totals[c.k]) : c.t === "int" && data.totals[c.k] !== undefined ? data.totals[c.k] : "" }}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <!-- Mga hati -->
                <div class="row g-3">
                  <div v-if="data.byMethod" class="col-md-6">
                    <div class="small fw-semibold">Ayon sa paraan ng bayad</div>
                    <table class="table table-sm small"><tbody><tr v-for="(c, m) in data.byMethod" :key="m"><td>{{ PAYMENT_LABELS[m] || m }}</td><td class="text-end">{{ pesoC(c) }}</td></tr></tbody></table>
                  </div>
                  <div v-if="data.byCashier" class="col-md-6">
                    <div class="small fw-semibold">Ayon sa cashier</div>
                    <table class="table table-sm small"><tbody><tr v-for="c in data.byCashier" :key="c.cashier"><td>{{ c.cashier }} <span class="text-muted">({{ c.count }})</span></td><td class="text-end">{{ pesoC(c.netC) }}</td></tr></tbody></table>
                  </div>
                  <div v-if="data.byCategory && current.key !== 'receivables'" class="col-md-6">
                    <div class="small fw-semibold">Ayon sa kategorya</div>
                    <table class="table table-sm small"><tbody>
                      <tr v-for="c in data.byCategory" :key="c.category || c.name"><td>{{ c.category || c.name }} <span class="text-muted">({{ c.count ?? c.products }})</span></td><td class="text-end">{{ c.totalC !== undefined ? pesoC(c.totalC) : FIN ? pesoC(c.valueC) : "" }}</td></tr>
                    </tbody></table>
                  </div>
                  <div v-if="data.bySupplier" class="col-md-6">
                    <div class="small fw-semibold">Ayon sa supplier</div>
                    <table class="table table-sm small"><tbody><tr v-for="s in data.bySupplier" :key="s.supplier"><td>{{ s.supplier }} <span class="text-muted">({{ s.count }})</span></td><td class="text-end">{{ pesoC(s.totalC) }}</td></tr></tbody></table>
                  </div>
                  <div v-if="data.byType" class="col-md-6">
                    <div class="small fw-semibold">Ayon sa uri</div>
                    <table class="table table-sm small"><tbody><tr v-for="t in data.byType" :key="t.type"><td>{{ MOVEMENT_LABELS[t.type] || t.type }} <span class="text-muted">({{ t.count }})</span></td><td class="text-end text-success">+{{ fmtM(t.inM) }}</td><td class="text-end text-danger">−{{ fmtM(t.outM) }}</td></tr></tbody></table>
                  </div>
                </div>
                <div v-if="current.key === 'by-business' && data.untagged" class="alert alert-warning small py-2">
                  <i class="bi bi-tag me-1"></i>May benta na "Walang tag". Lagyan ng uri ng negosyo ang produkto (Products → Business tags) o ang kategorya nito para mahati nang tama.
                </div>
                <div v-if="['by-business', 'branch-compare'].includes(current.key) && FIN" class="small text-muted"><i class="bi bi-info-circle me-1"></i>Ang cost ay ang average cost sa oras ng benta (tantiya).<span v-if="current.key === 'branch-compare'"> Ang halaga ng stock ay sa kasalukuyan, hindi sa petsang napili.</span></div>
                <div v-if="current.key === 'product-sales' && FIN" class="small text-muted"><i class="bi bi-info-circle me-1"></i>Ang cost ay ang average cost sa oras ng benta (tantiya).</div>
              </template>
              <div class="small text-muted mt-2">Ginawa: {{ new Date(data.generatedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
