<script setup>
import { ref, computed } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { businessDay } from "../../utils/phTime.js";
import { downloadCsvTables, saveBlob } from "../../utils/csv.js";

// ============================================================================
// Data Backup (gaya ng LPG): pumili ng Records at Reports, petsa at branch, tapos
// i-download bilang CSV o PDF. May Full Backup (JSON) ng lahat ng data ng negosyo.
// ============================================================================
const auth = useAuthStore();
const today = businessDay();
// [key, label, icon, kasalukuyang listahan (walang petsa)]
const RECORDS = [
  ["sales", "Sales Record", "bi-receipt-cutoff"],
  ["saleItems", "Detalye ng Benta", "bi-list-ul"],
  ["utang", "Utang at Bayad", "bi-journal-minus"],
  ["expenses", "Expenses", "bi-wallet2"],
  ["attendance", "Attendance", "bi-person-check"],
  ["salaries", "Sahod at Payslip", "bi-table"],
  ["shifts", "Cash Shifts", "bi-cash-coin"],
  ["purchases", "Purchases", "bi-bag-check"],
  ["movements", "Galaw ng Stock", "bi-arrow-left-right"],
  ["customers", "Customers", "bi-person-lines-fill", true],
  ["products", "Products at Presyo", "bi-tags", true],
  ["inventory", "Inventory", "bi-box-seam", true],
  ["suppliers", "Suppliers", "bi-truck", true],
  ["employees", "Employees", "bi-people", true],
  ["loans", "Bale ng Empleyado", "bi-cash-stack", true],
];
const REPORTS = [
  ["daily", "Daily Summary", "bi-calendar-day"],
  ["productSales", "Benta kada Produkto", "bi-graph-up"],
  ["mtd", "Month to Date", "bi-calendar-month"],
  ["ytd", "Year to Date", "bi-calendar-range"],
];
const MAX_PDF_ROWS = 5000;

const sel = ref(new Set());
const mode = ref("today");
const from = ref(today);
const to = ref(today);
const branch = ref("all");
const busy = ref("");
const error = ref("");
const flash = ref("");
const warn = ref("");

const toggle = (k) => { const s = new Set(sel.value); s.has(k) ? s.delete(k) : s.add(k); sel.value = s; };
const allKeys = [...RECORDS, ...REPORTS].map((x) => x[0]);
const allOn = computed(() => allKeys.every((k) => sel.value.has(k)));
const toggleAll = () => { sel.value = allOn.value ? new Set() : new Set(allKeys); };
const range = computed(() =>
  mode.value === "today" ? { from: today, to: today }
    : mode.value === "month" ? { from: `${today.slice(0, 7)}-01`, to: today }
      : { from: from.value, to: to.value });

async function fetchTables() {
  const { from: a, to: b } = range.value;
  if (!a || !b) throw new Error("Ilagay ang Mula at Hanggang na petsa.");
  if (a > b) throw new Error("Mas maaga dapat ang Mula kaysa Hanggang.");
  const keys = (list) => list.map((x) => x[0]).filter((k) => sel.value.has(k)).join(",");
  const { data } = await api.get("/backup/tables", { params: { records: keys(RECORDS), reports: keys(REPORTS), from: a, to: b, branch: branch.value } });
  const cut = data.tables.filter((t) => t.truncated).map((t) => t.title);
  if (cut.length) warn.value = `Hindi kumpleto ang ${cut.join(", ")}: lampas sa limit ang dami. Paikliin ang petsa, o gamitin ang Full Backup.`;
  return data;
}
const slug = computed(() => auth.slug || "retail");
const fname = (d, ext) => `${slug.value}-backup-${d.from}${d.to !== d.from ? `_to_${d.to}` : ""}.${ext}`;
const heading = (d) => [auth.businessName, `Data Backup: ${d.from} hanggang ${d.to}`, d.branch];

async function run(kind, fn) {
  error.value = flash.value = warn.value = "";
  busy.value = kind;
  try {
    flash.value = await fn();
  } catch (e) {
    // Full Backup: Blob ang sagot, pati ang error
    if (e?.response?.data instanceof Blob) e.response.data = await e.response.data.text().then(JSON.parse).catch(() => null);
    error.value = e?.isAxiosError ? errMsg(e) : e.message;
  } finally {
    busy.value = "";
  }
}

const downloadCsv = () => run("csv", async () => {
  const d = await fetchTables();
  downloadCsvTables(fname(d, "csv"), heading(d), d.tables);
  return `Na-download ang CSV (${d.tables.length} table).`;
});

const downloadPdf = () => run("pdf", async () => {
  const d = await fetchTables();
  const total = d.tables.reduce((a, t) => a + t.rows.length, 0);
  if (total > MAX_PDF_ROWS) throw new Error(`Masyadong marami para sa PDF (${total.toLocaleString("en-PH")} na linya). Gamitin ang CSV, o paikliin ang petsa.`);
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  // Walang ₱ at emoji sa font ng PDF; pwede ang ñ at iba pang Latin
  const txt = (s) => String(s ?? "").replace(/₱/g, "PHP ").replace(/[–—]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
  const cell = (v) => (typeof v === "number" ? v.toLocaleString("en-PH", { maximumFractionDigits: 4 }) : txt(v));
  const [name, ...sub] = heading(d);
  doc.setFontSize(13);
  doc.text(txt(name), 40, 40);
  doc.setFontSize(10);
  doc.text(txt(sub.join("  |  ")), 40, 56);
  let y = 72;
  for (const t of d.tables) {
    if (y > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); y = 40; }
    doc.setFontSize(11);
    doc.text(txt(`${t.title} (${t.rows.length})`), 40, y + 12);
    autoTable(doc, {
      startY: y + 18,
      head: [t.columns.map(txt)],
      body: t.rows.length ? t.rows.map((r) => r.map(cell)) : [[{ content: "Walang data", colSpan: t.columns.length }]],
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [13, 110, 253] },
      margin: { left: 40, right: 40 },
    });
    y = doc.lastAutoTable.finalY + 16;
  }
  saveBlob(doc.output("blob"), fname(d, "pdf"));
  return `Na-download ang PDF (${d.tables.length} table).`;
});

const downloadFull = () => run("full", async () => {
  const { data } = await api.get("/backup/full", { responseType: "blob" });
  // Nasa dulo ang "counts"; kapag wala, naputol ang download
  const tail = (await data.slice(-3000).text()).match(/"counts":(\{[^}]*\})\}\s*$/);
  if (!tail) throw new Error("Hindi nakumpleto ang download. Subukan ulit.");
  saveBlob(data, `${slug.value}-full-backup-${today}.json`);
  const n = Object.values(JSON.parse(tail[1])).reduce((a, x) => a + x, 0);
  return `Na-download ang Full Backup (${n.toLocaleString("en-PH")} records, ${(data.size / 1048576).toFixed(1)} MB).`;
});
</script>

<template>
  <div>
    <h5 class="fw-bold mb-1"><i class="bi bi-cloud-download me-2"></i>Data Backup</h5>
    <p class="small text-muted mb-3">Mag-download ng sariling kopya ng data ng tindahan.</p>
    <div class="card shadow-sm border-0 mb-3">
      <div class="card-body">
        <div class="row g-3">
          <div class="col-md">
            <div class="form-label small fw-semibold mb-1">Petsa</div>
            <div class="d-flex flex-wrap gap-3 align-items-center">
              <div v-for="[v, l] in [['today', 'Ngayong araw'], ['month', 'Ngayong buwan'], ['range', 'Mula – Hanggang']]" :key="v" class="form-check mb-0">
                <input :id="`m-${v}`" v-model="mode" class="form-check-input" type="radio" :value="v" />
                <label class="form-check-label small" :for="`m-${v}`">{{ l }}</label>
              </div>
            </div>
            <div v-if="mode === 'range'" class="d-flex align-items-center gap-2 mt-2">
              <input v-model="from" type="date" :max="today" class="form-control form-control-sm date" aria-label="Mula" />
              <span class="text-muted">–</span>
              <input v-model="to" type="date" :max="today" class="form-control form-control-sm date" aria-label="Hanggang" />
            </div>
          </div>
          <div v-if="auth.branches.length > 1" class="col-md-4">
            <label class="form-label small fw-semibold mb-1" for="bkBranch">Branch</label>
            <select id="bkBranch" v-model="branch" class="form-select form-select-sm">
              <option value="all">Lahat ng branch</option>
              <option v-for="b in auth.branches" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option>
            </select>
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 mb-3">
      <div class="card-header bg-primary text-white py-2 px-3 d-flex justify-content-between align-items-center">
        <span><i class="bi bi-database me-2"></i>Records</span>
        <div class="form-check form-switch mb-0">
          <input id="bkAll" class="form-check-input border-white" type="checkbox" role="switch" :checked="allOn" @change="toggleAll" />
          <label class="form-check-label small" for="bkAll">Piliin lahat</label>
        </div>
      </div>
      <div class="card-body">
        <div class="row g-2">
          <div v-for="r in RECORDS" :key="r[0]" class="col-6 col-lg-3">
            <button type="button" class="btn w-100 h-100 text-start small py-2" :class="sel.has(r[0]) ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="sel.has(r[0])" @click="toggle(r[0])">
              <i :class="['bi me-2', sel.has(r[0]) ? 'bi-check-square-fill' : 'bi-square']"></i><i :class="['bi me-1', r[2]]"></i>{{ r[1] }}<span v-if="r[3]">&nbsp;*</span>
            </button>
          </div>
        </div>
        <small class="text-muted d-block mt-2">* Kasalukuyang listahan; hindi nakadepende sa petsa.</small>
      </div>
    </div>

    <div class="card shadow-sm border-0 mb-3">
      <div class="card-header bg-success text-white py-2 px-3"><i class="bi bi-bar-chart-line me-2"></i>Reports</div>
      <div class="card-body">
        <div class="row g-2">
          <div v-for="r in REPORTS" :key="r[0]" class="col-6 col-lg-3">
            <button type="button" class="btn w-100 h-100 text-start small py-2" :class="sel.has(r[0]) ? 'btn-success' : 'btn-outline-secondary'" :aria-pressed="sel.has(r[0])" @click="toggle(r[0])">
              <i :class="['bi me-2', sel.has(r[0]) ? 'bi-check-square-fill' : 'bi-square']"></i><i :class="['bi me-1', r[2]]"></i>{{ r[1] }}
            </button>
          </div>
        </div>
        <small class="text-muted d-block mt-2">Ang Month to Date at Year to Date ay hanggang {{ range.to || "—" }}.</small>
      </div>
    </div>

    <!-- Katabi ng mga button para makita agad sa cellphone -->
    <div v-if="error" class="alert alert-danger py-2 small" role="alert">{{ error }}</div>
    <div v-if="warn" class="alert alert-warning py-2 small" role="alert">{{ warn }}</div>
    <div v-if="flash" class="alert alert-success py-2 small" role="status">{{ flash }}</div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-4">
      <button class="btn btn-primary" :disabled="!!busy || !sel.size" @click="downloadCsv">
        <span v-if="busy === 'csv'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-filetype-csv me-2"></i>Download CSV
      </button>
      <button class="btn btn-danger" :disabled="!!busy || !sel.size" @click="downloadPdf">
        <span v-if="busy === 'pdf'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-filetype-pdf me-2"></i>Download PDF
      </button>
      <small class="text-muted">{{ sel.size ? `${sel.size} ang napili` : "Pumili muna ng Record o Report." }}</small>
    </div>

    <div class="card shadow-sm border-0">
      <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div class="flex-grow-1" style="flex-basis: 260px;">
          <div class="fw-semibold"><i class="bi bi-archive me-2 text-secondary"></i>Full Backup (JSON)</div>
          <small class="text-muted">Lahat ng data ng negosyo, lahat ng petsa at branch. Walang password, PIN at litrato. Itago sa ligtas na lugar: may personal na impormasyon ng customers.</small>
        </div>
        <button class="btn btn-outline-dark" :disabled="!!busy" @click="downloadFull">
          <span v-if="busy === 'full'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-download me-2"></i>Download Full Backup
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.date { max-width: 160px; }
</style>
