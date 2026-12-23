<script setup>
import { ref, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { pesoC, pesoMC } from "../../utils/qty.js";

// Audit log: sino, ano, kailan, at ANO ANG BINAGO (luma → bago).
// Itinatago lang ng 30 araw (kusang nabubura ang mas luma).
const rows = ref([]);
const page = ref(1);
const type = ref("");
const retentionDays = ref(30);
const loading = ref(false);
const error = ref("");
const fmt = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

const TYPES = [
  ["", "Lahat"], ["Product", "Produkto at stock"], ["Sale", "Benta"], ["Customer", "Customer"], ["StockCount", "Bilang ng stock"],
  ["Expense", "Gastos"], ["Employee", "Empleyado at sahod"], ["CashSession", "Shift"], ["Settings", "Settings"], ["User", "User"], ["Branch", "Branch"],
  ["Category", "Category"], ["Supplier", "Supplier"],
];

const ACTIONS = {
  PRODUCT_CREATED: "Bagong produkto", PRODUCT_UPDATED: "Binago ang produkto", PRODUCT_PRICE_CHANGED: "Binago ang presyo",
  PRODUCT_ARCHIVED: "In-archive ang produkto", PRODUCT_DELETED: "Na-delete ang produkto", PRODUCT_RESTORED: "Ibinalik ang produkto", PRODUCTS_IMPORTED: "Import ng produkto",
  PRODUCT_IMAGE_SET: "Litrato ng produkto", PRODUCT_IMAGE_REMOVED: "Tinanggal ang litrato", PRODUCT_VARIANTS_CREATED: "Bagong variants",
  SALE_VOIDED: "Void ng benta", SALE_REFUNDED: "Refund", SALE_EDITED: "Edit ng benta", SALE_DISCOUNT: "Discount sa benta", SALE_PRICE_EDITED: "Pinalitan ang presyo sa POS",
  SALE_REPRINT: "Reprint ng resibo", SALE_CREDIT_OVER_LIMIT: "Utang na lampas sa limit", OFFLINE_SALE_FLAGGED: "Offline na benta (may flag)",
  CUSTOMER_CREATED: "Bagong customer", CUSTOMER_UPDATED: "Binago ang customer", CUSTOMER_CREDIT_LIMIT_CHANGED: "Binago ang credit limit",
  CUSTOMER_ARCHIVED: "Na-delete ang customer", CUSTOMER_RESTORED: "Ibinalik ang customer", CUSTOMER_PAYMENT: "Bayad sa utang",
  CUSTOMER_BALANCE_ADJUSTED: "Adjustment sa utang",
  STOCK_ADJUSTED: "Stock adjustment", STOCK_OPENING: "Panimulang stock", STOCK_COST_CORRECTED: "Itinama ang puhunan", STOCK_COUNT_CREATED: "Bilang ng stock", STOCK_COUNT_APPROVED: "Na-approve ang bilang",
  SETTINGS_UPDATED: "Binago ang settings", NEGATIVE_STOCK_TOGGLED: "Negative stock (settings)", SETUP_COMPLETED: "Tapos ang setup",
  USER_CREATED: "Bagong user", USER_UPDATED: "Binago ang user", USER_PASSWORD_RESET: "Reset ng password",
  BRANCH_CREATED: "Bagong branch", BRANCH_UPDATED: "Binago ang branch", CATEGORY_CREATED: "Bagong category", CATEGORY_UPDATED: "Binago ang category",
  SUPPLIER_CREATED: "Bagong supplier", SUPPLIER_UPDATED: "Binago ang supplier",
  EXPENSE_CREATED: "Bagong gastos", EXPENSE_VOIDED: "Void ng gastos", CASH_SESSION_OPENED: "Bukas ng shift", CASH_SESSION_CLOSED: "Sara ng shift", CASH_COUNTED: "Bilang ng kaha",
  EMPLOYEE_CREATED: "Bagong empleyado", EMPLOYEE_UPDATED: "Binago ang empleyado", EMPLOYEE_DELETED: "Na-delete ang empleyado", EMPLOYEE_DEACTIVATED: "Ginawang inactive ang empleyado",
  ATTENDANCE_CHANGED: "Binago ang attendance", ATTENDANCE_CLEARED: "Binura ang attendance", SALARY_PAID: "Bayad ng sahod", SALARY_UNPAID: "Ibinalik sa hindi pa bayad ang sahod",
  PAYSLIP_CREATED: "Bagong payslip", PAYSLIP_DELETED: "Na-delete ang payslip", LOAN_GIVEN: "Bale", LOAN_PAYMENT: "Bayad sa bale", LOAN_PAYMENT_DELETED: "Na-delete ang bayad sa bale", LOAN_DELETED: "Na-delete ang bale",
  BACKUP_DOWNLOADED: "Nag-download ng backup",
};

const LABELS = {
  name: "Pangalan", priceC: "Presyo", wholesalePriceC: "Wholesale na presyo", wholesaleMinQtyM: "Min. dami (wholesale)", label: "Label",
  factorM: "Laman", barcode: "Barcode", barcodes: "Barcodes", sell: "Ibinebenta", sku: "SKU", category: "Category", brand: "Brand",
  active: "Active", allowFraction: "May decimal na dami", reorderPointM: "Reorder point", trackExpiry: "May expiry", icon: "Icon",
  phone: "Contact", address: "Address", notes: "Notes", creditLimitC: "Credit limit", cashierMaxDiscountPct: "Max discount ng cashier (%)",
  creditLimitPolicy: "Lampas sa credit limit", defaultCreditLimitC: "Default na credit limit", enabledPaymentMethods: "Paraan ng bayad",
  allowNegativeStock: "Negative stock", posLayout: "POS display", codeType: "Uri ng code", labelMultiProduct: "Ibang produkto sa iisang print", posPriceEdit: "Palit ng presyo sa POS", items: "Items", cashierCanPayout: "Payout ng cashier", cashierAttendance: "Attendance ng cashier", cashierExpenses: "Gastos ng cashier",
  position: "Posisyon", payType: "Paraan ng sahod", payFrequency: "Cutoff", rateType: "Uri ng rate", dailyRateC: "Daily rate", monthlyRateC: "Monthly rate", workDaysPerMonth: "Araw ng pasok kada buwan", otRate: "OT rate",
  timeIn: "Oras ng dating", otHours: "OT (oras)", netPayC: "Net", source: "Galing", balanceC: "Balanse",
  expiryWarnDays: "Babala bago mag-expire (araw)", types: "Uri ng negosyo", businessName: "Pangalan ng negosyo", ownerName: "May-ari",
  contactNumber: "Contact", role: "Role", fullName: "Buong pangalan", branch: "Branch", qtyM: "Stock", saleNo: "Sale no.",
  totalC: "Total", creditC: "Utang", amountC: "Halaga", expenseNo: "Expense no.", fromDrawer: "Galing sa drawer", discountC: "Discount", grossC: "Gross", method: "Paraan", reference: "Reference",
  approvedBy: "Approved ni", customer: "Customer", direction: "Uri", openingBalanceC: "Lumang utang", openingDate: "Petsa ng lumang utang",
  status: "Status", plan: "Plan", units: "Units", from: "Mula", to: "Hanggang", laman: "Laman", avgCostMC: "Puhunan (kada base unit)", unitCostMC: "Puhunan (kada base unit)",
};
const lab = (k) => LABELS[k] || k;
const fieldLabel = (path) => {
  const p = path.split(".");
  if (p[0] === "units" && p.length === 3) return `${lab(p[2])} (${p[1]})`;
  if (p[0] === "features" && p.length === 2) return `Feature: ${p[1]}`;
  if (p[0] === "printing" && p.length === 2) return `Printing: ${p[1]}`;
  if (p[0] === "profile" && p.length === 2) return lab(p[1]);
  return p.map(lab).join(" › ");
};
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
function val(path, v) {
  const key = path.split(".").pop();
  if (v === null || v === undefined || v === "") return "(wala)";
  if (typeof v === "boolean") return v ? "Oo" : "Hindi";
  if (Array.isArray(v)) return v.length ? v.map((x) => val(key, x)).join(", ") : "(wala)";
  if (typeof v === "number" && /MC$/.test(key)) return pesoMC(v); // bago ang C: milli-centavos
  if (typeof v === "number" && /C$/.test(key)) return pesoC(v);
  if (typeof v === "number" && /M$/.test(key)) return String(v / 1000);
  if (typeof v === "string" && ISO.test(v)) return fmt(v);
  if (typeof v === "object") return JSON.stringify(v).slice(0, 80);
  return String(v);
}

// Patag na object → mga field (para sa lumang log na may before/after, at sa detalye ng event)
const flat = (o, pre = "", out = {}) => {
  for (const [k, v] of Object.entries(o || {})) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) flat(v, key, out);
    else out[key] = v;
  }
  return out;
};
const blank = (v) => (v === undefined || v === null || v === "" ? null : v);
function changesOf(r) {
  if (r.changes) return r.changes;
  if (r.before && r.after) {
    const b = flat(r.before), a = flat(r.after);
    return [...new Set([...Object.keys(b), ...Object.keys(a)])]
      .filter((f) => JSON.stringify(blank(b[f])) !== JSON.stringify(blank(a[f])))
      .map((f) => ({ f, from: b[f], to: a[f] }));
  }
  return null;
}
const details = (r) => Object.entries(flat(r.after || r.before || {})).filter(([k]) => k !== "name").slice(0, 8);

async function load(p = page.value) {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/audit-logs", { params: { page: p, type: type.value || undefined } });
    rows.value = data.rows.map((r) => ({ ...r, ch: changesOf(r) }));
    page.value = data.page;
    retentionDays.value = data.retentionDays || 30;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(() => load(1));
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <h5 class="fw-bold mb-0"><i class="bi bi-journal-text me-2"></i>Audit Log</h5>
      <select v-model="type" class="form-select form-select-sm w-auto ms-auto" aria-label="Uri" @change="load(1)">
        <option v-for="[v, l] in TYPES" :key="v" :value="v">{{ l }}</option>
      </select>
      <div class="btn-group btn-group-sm">
        <button class="btn btn-outline-secondary" :disabled="page <= 1 || loading" aria-label="Nakaraang page" @click="load(page - 1)"><i class="bi bi-chevron-left"></i></button>
        <span class="btn btn-outline-secondary disabled">Page {{ page }}</span>
        <button class="btn btn-outline-secondary" :disabled="rows.length < 50 || loading" aria-label="Susunod na page" @click="load(page + 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
    </div>
    <p class="small text-muted mb-3"><i class="bi bi-clock-history me-1"></i>Itinatago ang audit log nang {{ retentionDays }} araw; kusang nabubura ang mas luma.</p>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0 audit-table">
          <thead><tr><th>Oras</th><th>Sino</th><th>Aksyon</th><th>Ano ang binago (luma → bago)</th><th>Dahilan</th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="5" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="5" class="text-center text-muted py-4">Wala pang record.</td></tr>
            <tr v-for="r in rows" v-else :key="r._id">
              <td class="small text-nowrap">{{ fmt(r.at) }}<div v-if="r.branchCode" class="text-muted">{{ r.branchCode }}</div></td>
              <td class="small">{{ r.actorName }}</td>
              <td class="small">
                <div class="fw-semibold">{{ ACTIONS[r.action] || r.action }}</div>
                <div v-if="r.entityName || r.after?.name" class="text-muted">{{ r.entityName || r.after?.name }}</div>
              </td>
              <td class="small">
                <template v-if="r.ch">
                  <div v-if="!r.ch.length" class="text-muted">Walang nabago</div>
                  <div v-for="c in r.ch" :key="c.f" class="chg">
                    <span class="text-muted">{{ fieldLabel(c.f) }}:</span>
                    <span class="text-danger text-decoration-line-through ms-1">{{ val(c.f, c.from) }}</span>
                    <i class="bi bi-arrow-right mx-1 text-muted"></i>
                    <span class="text-success fw-semibold">{{ val(c.f, c.to) }}</span>
                  </div>
                </template>
                <template v-else>
                  <div v-for="[k, v] in details(r)" :key="k"><span class="text-muted">{{ fieldLabel(k) }}:</span> {{ val(k, v) }}</div>
                </template>
              </td>
              <td class="small">{{ r.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.audit-table td { vertical-align: top; }
.chg { white-space: nowrap; }
@media (max-width: 576px) {
  .chg { white-space: normal; }
}
</style>
