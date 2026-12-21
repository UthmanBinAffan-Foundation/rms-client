<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import BarcodeLabelsModal from "../../components/BarcodeLabelsModal.vue";
import { pesoC, fmtM } from "../../utils/qty.js";
import { businessTypeLabel } from "../../utils/labels.js";
import { imageUrl, showImage, markBroken } from "../../utils/productImage.js";
import ProductFormModal from "../../components/ProductFormModal.vue";
import { readXlsx, rowsToCsv, writeXlsx } from "../../utils/xlsx.js";

// ============================================================================
// Products & Pricing (ADMIN). Ang presyo ay kada unit (kg, sako, piraso, case).
// Ang stock ay nasa Inventory page.
// ============================================================================

const auth = useAuthStore();
const f = computed(() => auth.features || {});

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const limit = 50;
const loading = ref(false);
const error = ref("");
const filters = reactive({ search: "", category: "", status: "active" });
const categories = ref([]);
const catName = (id) => categories.value.find((c) => c._id === id)?.name || "";

async function loadCategories() {
  categories.value = (await api.get("/categories", { params: { all: 1 } })).data;
}

async function load(p = page.value) {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/products", { params: { ...filters, page: p, limit } });
    rows.value = data.rows;
    total.value = data.total;
    page.value = data.page;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

let searchTimer;
watch(() => filters.search, () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => load(1), 300); });
watch(() => [filters.category, filters.status], () => load(1));

// ---------------------------------------------------------------------------
// Gawa / edit ng produkto (components/ProductFormModal.vue)
// ---------------------------------------------------------------------------
const modal = ref(null); // { product } (null = bago)
// Print ng barcode / QR: null = sarado; [produkto…] = bukas
const labels = ref(null);

// Batch print: i-check ang mga produkto (naaalala kahit lumipat ng page o filter)
const MAX_PICK = 600; // kapareho ng limit ng label kada print
const picked = reactive(new Map()); // id → produkto
const isPicked = (p) => picked.has(p._id);
const togglePick = (p) => (picked.has(p._id) ? picked.delete(p._id) : picked.set(p._id, p));
const pageAllPicked = computed(() => rows.value.length > 0 && rows.value.every(isPicked));
const pageSomePicked = computed(() => rows.value.some(isPicked) && !pageAllPicked.value);
function togglePage() {
  if (pageAllPicked.value) rows.value.forEach((p) => picked.delete(p._id));
  else rows.value.forEach((p) => picked.size < MAX_PICK && picked.set(p._id, p));
}
const pickingAll = ref(false);
// Lahat ng tugma sa filter (hindi lang ang page na ito)
async function pickAllMatching() {
  pickingAll.value = true;
  error.value = "";
  try {
    for (let p = 1; picked.size < MAX_PICK; p++) {
      const { data } = await api.get("/products", { params: { ...filters, page: p, limit: 200 } });
      data.rows.forEach((x) => picked.size < MAX_PICK && picked.set(x._id, x));
      if (p * 200 >= data.total) break;
    }
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    pickingAll.value = false;
  }
}
const clearPicked = () => picked.clear();
const batchOpen = ref(false);
const printPicked = () => { batchOpen.value = true; labels.value = [...picked.values()]; };
function onLabelsPrinted() { if (batchOpen.value) clearPicked(); }
function closeLabels() { labels.value = null; batchOpen.value = false; }
const busy = ref(false);
const openNew = () => { modal.value = { product: null }; };
const openEdit = (p) => { modal.value = { product: p }; };
async function onSaved({ problem }) {
  modal.value = null;
  await load();
  if (problem) error.value = problem;
}


// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
const catModal = ref(false);
// Multi-business: uri ng negosyo ng produkto/category (para sa report kada negosyo)
const bizTypes = computed(() => auth.tenant?.enabledBusinessTypes || []);
const multiBiz = computed(() => bizTypes.value.length > 1);
const newCat = ref("");
const catErr = ref("");
async function addCategory() {
  catErr.value = "";
  try {
    await api.post("/categories", { name: newCat.value });
    newCat.value = "";
    await loadCategories();
  } catch (e) {
    catErr.value = errMsg(e);
  }
}
async function patchCategory(c, body) {
  catErr.value = "";
  try {
    await api.patch(`/categories/${c._id}`, body);
    await loadCategories();
  } catch (e) {
    catErr.value = errMsg(e);
    await loadCategories();
  }
}

// ---------------------------------------------------------------------------
// Import (Excel .xlsx o CSV; ang Excel ay ginagawang CSV text muna para iisa ang proseso)
// ---------------------------------------------------------------------------
const IMPORT_COLS = ["name", "sku", "barcode", "category", "baseUnit", "price", "bigUnit", "bigFactor", "bigPrice", "reorderPoint"];
const importModal = ref(false);
const importText = ref("");
const importResult = ref(null);
const importErr = ref("");

// Simpleng CSV parser (may suporta sa "may, comma" na naka-quote). Kapag may TAB ang unang
// linya (kinopya mula sa Excel at i-paste), tab ang pagitan ng mga cell.
const parseCsv = (text) => {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const sep = firstLine.includes("\t") ? "\t" : ",";
  const lines = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); lines.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); lines.push(row); }
  return lines.filter((r) => r.some((c) => c.trim()));
};
const importRows = computed(() => {
  const lines = parseCsv(importText.value);
  if (!lines.length) return [];
  // Header: hindi sensitibo sa malaki/maliit na titik at espasyo (hal. "Name", " PRICE ")
  const canon = Object.fromEntries(IMPORT_COLS.map((c) => [c.toLowerCase(), c]));
  const header = lines[0].map((h) => { const k = h.replace(/^\ufeff/, "").trim(); return canon[k.toLowerCase().replace(/\s+/g, "")] || k; });
  const hasHeader = header.includes("name");
  const cols = hasHeader ? header : IMPORT_COLS;
  return (hasHeader ? lines.slice(1) : lines).map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] || "").trim()])));
});
// Template: Excel (.xlsx, default) o CSV (may BOM para tama ang ñ at ₱ sa Excel)
const TEMPLATE_ROWS = [
  IMPORT_COLS,
  ["Martilyo", "HW-001", "", "Hardware", "pc", 150, "box", 12, 1700, 5],
  ["Pako 1 inch", "HW-002", "", "Hardware", "pc", 2, "kahon", 100, 180, 200],
];
function downloadTemplate(kind = "xlsx") {
  const blob = kind === "xlsx"
    ? writeXlsx(TEMPLATE_ROWS, { sheetName: "Products", widths: [26, 12, 16, 14, 9, 9, 9, 10, 10, 13], textCols: [1, 2] })
    : new Blob(["\ufeff" + TEMPLATE_ROWS.map((r) => r.join(",")).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: `products-template.${kind}` });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openImportGuide() {
  importModal.value = false;
  window.dispatchEvent(new CustomEvent("open-guide", { detail: "import-excel" }));
}
const fileBusy = ref(false);
// Bagong laman (file o paste): alisin ang lumang error
watch(importText, () => { importErr.value = ""; });
async function onFile(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  importErr.value = "";
  importResult.value = null;
  const name = file.name.toLowerCase();
  if (name.endsWith(".xls")) {
    importErr.value = "Lumang Excel (.xls) ang file. Buksan ito sa Excel → File → Save As → \"Excel Workbook (.xlsx)\", tapos i-upload ulit.";
    return;
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
    // Excel: basahin ang unang sheet at gawing CSV text (para makita at ma-edit bago i-import)
    fileBusy.value = true;
    try {
      const rows = await readXlsx(file);
      if (!rows.length) throw new Error("Walang laman ang unang sheet ng Excel file.");
      importText.value = rowsToCsv(rows);
    } catch (err) {
      importErr.value = err.message || "Hindi mabasa ang Excel file.";
    } finally {
      fileBusy.value = false;
    }
    return;
  }
  // UTF-8 muna; kung may sirang letra (hal. "CSV (Comma delimited)" ng Excel na hindi UTF-8), basahin bilang Windows-1252
  const read = (enc) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve("");
    reader.readAsText(file, enc);
  });
  const txt = await read("utf-8");
  importText.value = txt.includes("\ufffd") ? await read("windows-1252") : txt;
}
async function runImport() {
  importErr.value = "";
  busy.value = true;
  try {
    importResult.value = (await api.post("/products/import", { rows: importRows.value })).data;
    await Promise.all([load(1), loadCategories()]);
  } catch (e) {
    importErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
const sampleCsv = `name,sku,barcode,category,baseUnit,price,bigUnit,bigFactor,bigPrice,reorderPoint
Sinandomeng,RICE-SIN,,Bigas,kg,48,sako,50,2350,25
Sardinas 155g,SARD155,4800000000028,Delata,pc,25,case,48,1150,24`;

const pages = computed(() => Math.max(1, Math.ceil(total.value / limit)));

// ---------------------------------------------------------------------------
// Variants (feature: productVariants) — bawat variant ay sariling produkto
// ---------------------------------------------------------------------------
const vModal = ref(null); // { src, group: [] }
const vRows = ref([]);
const vErr = ref("");
const vBusy = ref(false);
const blankVariant = () => ({ label: "", sku: "", price: "", barcode: "" });
async function openVariants(p) {
  vErr.value = "";
  vRows.value = [blankVariant()];
  const group = (await api.get(`/products/${p._id}/variants`)).data;
  vModal.value = { src: p, group };
}
async function saveVariants() {
  vBusy.value = true;
  vErr.value = "";
  try {
    const variants = vRows.value.filter((v) => v.label.trim()).map((v) => ({ label: v.label, sku: v.sku, price: v.price === "" ? undefined : v.price, barcode: v.barcode }));
    await api.post(`/products/${vModal.value.src._id}/variants`, { variants });
    await openVariants(vModal.value.src);
    await load();
  } catch (e) {
    vErr.value = errMsg(e);
  } finally {
    vBusy.value = false;
  }
}
async function renameVariant(v) {
  const label = window.prompt("Bagong label ng variant:", v.variantLabel);
  if (!label || label === v.variantLabel) return;
  try {
    await api.patch(`/products/${v._id}/variant-label`, { label });
    await openVariants(vModal.value.src);
    await load();
  } catch (e) {
    vErr.value = errMsg(e);
  }
}
// ------------------------------------------------------------------ delete (maling input)
const del = ref(null); // { p, busy, err }
const delNotice = ref("");
const openDelete = (p) => { delNotice.value = ""; del.value = { p, busy: false, err: "" }; };
async function doDelete() {
  const d = del.value;
  d.busy = true;
  d.err = "";
  try {
    const { data } = await api.delete(`/products/${d.p._id}`);
    delNotice.value = data.deleted
      ? `Na-delete ang ${d.p.name}.`
      : `May ${data.usedIn?.length ? data.usedIn.join(", ") : "ibang variant"} na ang ${d.p.name}, kaya itinago na lang (Archived) para hindi masira ang mga record. Makikita sa filter na "Archived".`;
    del.value = null;
    await load();
  } catch (e) {
    d.err = errMsg(e);
  } finally {
    if (del.value) del.value.busy = false;
  }
}

const basePrice = (p) => p.units.find((u) => u.code === p.baseUnit.code)?.priceC || 0;

onMounted(async () => {
  await loadCategories();
  await load(1);
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-tags me-2"></i>Products &amp; Pricing</h5>
      <div class="ms-auto d-flex flex-wrap gap-2">
        <button class="btn btn-outline-secondary btn-sm" @click="catModal = true"><i class="bi bi-folder2 me-1"></i>Categories</button>
        <button class="btn btn-outline-secondary btn-sm" @click="importModal = true; importResult = null; importErr = ''"><i class="bi bi-file-earmark-excel me-1"></i>Import Excel/CSV</button>
        <button class="btn btn-primary btn-sm" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Produkto</button>
      </div>
    </div>

    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body py-2 d-flex flex-wrap gap-2">
        <div class="input-group input-group-sm" style="max-width: 280px;">
          <span class="input-group-text"><i class="bi bi-search"></i></span>
          <input v-model="filters.search" class="form-control" placeholder="Pangalan, SKU o barcode" aria-label="Hanapin" />
        </div>
        <select v-model="filters.category" class="form-select form-select-sm w-auto" aria-label="Category">
          <option value="">Lahat ng category</option>
          <option v-for="c in categories.filter((x) => x.active)" :key="c._id" :value="c._id">{{ c.name }}</option>
          <option value="none">(Walang category)</option>
        </select>
        <select v-model="filters.status" class="form-select form-select-sm w-auto" aria-label="Status">
          <option value="active">Active</option><option value="archived">Archived</option><option value="all">Lahat</option>
        </select>
        <span class="ms-auto small text-muted align-self-center">{{ total }} produkto</span>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div v-if="f.barcodeScanning && picked.size" class="alert alert-primary py-2 small d-flex flex-wrap align-items-center gap-2">
      <strong>{{ picked.size }} napili</strong>
      <button type="button" class="btn btn-primary btn-sm" @click="printPicked"><i class="bi bi-upc-scan me-1"></i>I-print ang barcode / QR</button>
      <button v-if="total > rows.length && picked.size < Math.min(total, MAX_PICK)" type="button" class="btn btn-link btn-sm p-0" :disabled="pickingAll" @click="pickAllMatching">
        <span v-if="pickingAll" class="spinner-border spinner-border-sm me-1"></span>Piliin lahat ng {{ total }}</button>
      <button type="button" class="btn btn-link btn-sm p-0 ms-auto" @click="clearPicked">I-deselect lahat</button>
    </div>
    <div v-if="delNotice" class="alert alert-success small py-2 d-flex align-items-start gap-2">
      <i class="bi bi-check-circle mt-1"></i><div class="flex-grow-1">{{ delNotice }}</div>
      <button type="button" class="btn-close btn-sm" aria-label="Isara" @click="delNotice = ''"></button>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr>
            <th v-if="f.barcodeScanning" class="pick-col">
              <input class="form-check-input" type="checkbox" :checked="pageAllPicked" :indeterminate="pageSomePicked" :disabled="!rows.length"
                :title="pageAllPicked ? 'I-deselect lahat' : 'Piliin lahat'" :aria-label="pageAllPicked ? 'I-deselect lahat ng nasa page' : 'Piliin lahat ng nasa page para i-print ang barcode'" @change="togglePage" />
            </th><th>Produkto</th><th>Category</th><th>Units at presyo</th><th class="text-end">Reorder</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td :colspan="f.barcodeScanning ? 7 : 6" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td :colspan="f.barcodeScanning ? 7 : 6" class="text-center text-muted py-4">Walang produkto. Pindutin ang "Bagong Produkto" o mag-import ng CSV.</td></tr>
            <tr v-for="p in rows" v-else :key="p._id" :class="{ 'opacity-50': !p.active, 'table-primary': f.barcodeScanning && isPicked(p) }">
              <td v-if="f.barcodeScanning" class="pick-col">
                <input class="form-check-input" type="checkbox" :checked="isPicked(p)" :disabled="!isPicked(p) && picked.size >= MAX_PICK"
                  :aria-label="`Piliin ang ${p.name} para i-print ang barcode`" @change="togglePick(p)" />
              </td>
              <td>
                <div class="d-flex align-items-center gap-2">
                <img v-if="showImage(p)" :src="imageUrl(p.imageId)" alt="" class="row-thumb rounded border flex-shrink-0" loading="lazy" @error="markBroken(p)" />
                <div>
                <div class="fw-semibold name-clamp" :title="p.name">{{ p.name }}<span v-if="p.variantGroup" class="badge text-bg-info-subtle text-info-emphasis border ms-1 fw-normal" title="Bahagi ng variant group"><i class="bi bi-diagram-3"></i></span></div>
                <div class="small text-muted">
                  <span v-if="p.sku">{{ p.sku }}</span>
                  <span v-if="p.riceVariety" class="ms-1 badge text-bg-light border">{{ p.riceVariety }}</span>
                  <span v-if="p.scanCodes?.length" class="ms-1"><i class="bi bi-upc"></i> {{ p.scanCodes.length }}</span>
                </div>
                </div>
                </div>
              </td>
              <td class="small">{{ catName(p.category) }}</td>
              <td>
                <span v-for="u in p.units" :key="u.code" class="badge text-bg-light border me-1 fw-normal" :class="{ 'text-decoration-line-through': !u.sell }">
                  {{ u.label }} <strong>{{ pesoC(u.priceC) }}</strong>
                  <span v-if="u.wholesalePriceC" class="text-success"> · {{ pesoC(u.wholesalePriceC) }} ≥{{ fmtM(u.wholesaleMinQtyM) }}</span>
                </span>
              </td>
              <td class="text-end small">{{ p.reorderPointM ? `${fmtM(p.reorderPointM)} ${p.baseUnit.code}` : "—" }}</td>
              <td><span class="badge" :class="p.active ? 'text-bg-success' : 'text-bg-secondary'">{{ p.active ? "Active" : "Archived" }}</span></td>
              <td class="text-end text-nowrap">
                <button v-if="f.productVariants" class="btn btn-sm btn-outline-secondary me-1" title="Variants (size, kulay…)" :aria-label="`Variants ng ${p.name}`" @click="openVariants(p)"><i class="bi bi-diagram-3"></i></button>
                <button v-if="f.barcodeScanning" class="btn btn-sm btn-outline-secondary me-1" title="I-print ang barcode / QR code" :aria-label="`I-print ang barcode ng ${p.name}`" @click="labels = [p]"><i class="bi bi-upc-scan"></i></button>
                <button class="btn btn-sm btn-outline-primary me-1" title="I-edit" :aria-label="`I-edit ang ${p.name}`" @click="openEdit(p)"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-outline-danger" title="I-delete" :aria-label="`I-delete ang ${p.name}`" @click="openDelete(p)"><i class="bi bi-trash"></i></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pages > 1" class="card-footer bg-white d-flex justify-content-end gap-2 py-2">
        <button class="btn btn-sm btn-outline-secondary" :disabled="page <= 1" @click="load(page - 1)"><i class="bi bi-chevron-left"></i></button>
        <span class="small align-self-center">Page {{ page }} / {{ pages }}</span>
        <button class="btn btn-sm btn-outline-secondary" :disabled="page >= pages" @click="load(page + 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
    </div>

    <!-- Gawa / edit -->
    <ProductFormModal v-if="modal" :product="modal.product" :categories="categories" :default-category="filters.category" @saved="onSaved" @close="modal = null" @category-added="loadCategories" />

    <!-- Categories -->
    <!-- Variants -->
    <AppModal v-if="vModal" :title="`Variants — ${vModal.src.variantBaseName || vModal.src.name}`" icon="bi-diagram-3" size="modal-lg" @close="vModal = null">
      <div v-if="vErr" class="alert alert-danger py-2 small">{{ vErr }}</div>
      <p class="small text-muted">Bawat variant (hal. size, kulay, flavor) ay sariling produkto: may sariling stock, presyo at barcode. Kinokopya ang category, units at presyo ng pinagmulan.</p>
      <div class="table-responsive mb-3">
        <table class="table table-sm align-middle small mb-0">
          <thead><tr><th>Produkto</th><th>Label</th><th>SKU</th><th class="text-end">Presyo</th><th></th></tr></thead>
          <tbody>
            <tr v-for="v in vModal.group" :key="v._id" :class="{ 'opacity-50': !v.active }">
              <td class="fw-semibold">{{ v.name }}</td>
              <td>{{ v.variantLabel || "—" }}</td>
              <td>{{ v.sku || "—" }}</td>
              <td class="text-end">{{ pesoC(basePrice(v)) }}/{{ v.baseUnit.code }}</td>
              <td class="text-end text-nowrap">
                <button v-if="v.variantLabel" class="btn btn-sm btn-link p-0 me-2" @click="renameVariant(v)">Label</button>
                <button class="btn btn-sm btn-link p-0" @click="vModal = null; openEdit(v)">I-edit</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <h6 class="small fw-bold">Magdagdag ng variant</h6>
      <div v-for="(v, i) in vRows" :key="i" class="row g-1 mb-1">
        <div class="col-6 col-md-3"><input v-model="v.label" class="form-control form-control-sm" maxlength="40" placeholder="Label * (hal. 340ml)" :aria-label="`Label ng variant ${i + 1}`" /></div>
        <div class="col-6 col-md-3"><input v-model="v.sku" class="form-control form-control-sm" maxlength="40" placeholder="SKU" :aria-label="`SKU ng variant ${i + 1}`" /></div>
        <div class="col-6 col-md-3"><input v-model="v.price" type="number" min="0" step="0.01" class="form-control form-control-sm" :placeholder="`Presyo (${pesoC(basePrice(vModal.src))})`" :aria-label="`Presyo ng variant ${i + 1}`" /></div>
        <div class="col-6 col-md-3"><input v-model="v.barcode" class="form-control form-control-sm" maxlength="40" placeholder="Barcode" :aria-label="`Barcode ng variant ${i + 1}`" /></div>
      </div>
      <button class="btn btn-sm btn-link px-0" @click="vRows.push(blankVariant())"><i class="bi bi-plus-lg me-1"></i>Isa pang linya</button>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="vModal = null">Isara</button>
        <button class="btn btn-primary btn-sm" :disabled="vBusy || !vRows.some((v) => v.label.trim())" @click="saveVariants">Idagdag ang variants</button>
      </template>
    </AppModal>

    <AppModal v-if="del" title="I-delete ang produkto" icon="bi-trash" @close="del = null">
      <p class="mb-2">I-delete ang <strong>{{ del.p.name }}</strong>?</p>
      <ul class="small text-muted ps-3 mb-2">
        <li>Kung <strong>wala pang stock o benta</strong>, tuluyan itong mabubura (kasama ang litrato).</li>
        <li>Kung <strong>mayroon na</strong> (kahit panimulang stock lang), itatago ito (Archived) para hindi masira ang stock record, benta at report. Hindi na ito lalabas sa POS. Maibabalik sa filter na "Archived".</li>
      </ul>
      <div v-if="del.err" class="alert alert-danger small py-2 mb-0">{{ del.err }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="del = null">Bumalik</button>
        <button class="btn btn-danger btn-sm" :disabled="del.busy" @click="doDelete"><span v-if="del.busy" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-trash me-1"></i>I-delete</button>
      </template>
    </AppModal>

    <AppModal v-if="catModal" title="Categories" icon="bi-folder2" @close="catModal = false; load()">
      <div v-if="catErr" class="alert alert-danger py-2 small">{{ catErr }}</div>
      <div class="input-group input-group-sm mb-3">
        <input v-model="newCat" class="form-control" placeholder="Bagong category" maxlength="60" aria-label="Bagong category" @keyup.enter="addCategory" />
        <button class="btn btn-primary" :disabled="newCat.trim().length < 2" @click="addCategory"><i class="bi bi-plus-lg"></i> Idagdag</button>
      </div>
      <ul class="list-group list-group-flush small">
        <li v-for="c in categories" :key="c._id" class="list-group-item d-flex align-items-center gap-2 px-0" :class="{ 'opacity-50': !c.active }">
          <input :value="c.name" class="form-control form-control-sm" maxlength="60" :aria-label="`Pangalan ng ${c.name}`" @change="patchCategory(c, { name: $event.target.value })" />
          <select v-if="multiBiz" :value="c.businessTag || ''" class="form-select form-select-sm w-auto" :aria-label="`Uri ng negosyo ng ${c.name}`" @change="patchCategory(c, { businessTag: $event.target.value })">
            <option value="">(Walang negosyo)</option>
            <option v-for="k in bizTypes" :key="k" :value="k">{{ businessTypeLabel(k) }}</option>
          </select>
          <span class="badge text-bg-light border">{{ c.products }}</span>
          <button class="btn btn-sm text-nowrap" :class="c.active ? 'btn-outline-danger' : 'btn-outline-success'" @click="patchCategory(c, { active: !c.active })">{{ c.active ? "Archive" : "Restore" }}</button>
        </li>
      </ul>
    </AppModal>

    <BarcodeLabelsModal v-if="labels" :products="labels" @printed="onLabelsPrinted" @close="closeLabels" />

    <!-- Import CSV -->
    <AppModal v-if="importModal" title="Import ng Products (Excel o CSV)" icon="bi-upload" size="modal-lg" @close="importModal = false">
      <div v-if="importErr" class="alert alert-danger py-2 small">{{ importErr }}</div>
      <p class="small text-muted mb-2">
        Mga column: <code>{{ IMPORT_COLS.join(", ") }}</code>. Ang presyo ay kada base unit; ang <code>bigUnit</code> (hal. sako, case) ay optional.
        Hanggang 500 na linya. Ang category na wala pa ay gagawin. Excel (<strong>.xlsx</strong>): ang <strong>unang sheet</strong> ang babasahin.
      </p>
      <div class="d-flex flex-wrap gap-2 mb-2">
        <button type="button" class="btn btn-sm btn-outline-success" @click="downloadTemplate('xlsx')"><i class="bi bi-file-earmark-excel me-1"></i>I-download ang template (Excel)</button>
        <button type="button" class="btn btn-sm btn-link px-1" @click="downloadTemplate('csv')">CSV template</button>
        <button type="button" class="btn btn-sm btn-outline-primary" @click="openImportGuide"><i class="bi bi-question-circle me-1"></i>Paano gawin sa Excel?</button>
      </div>
      <label class="form-label small fw-semibold mb-1" for="importFile">Excel o CSV file</label>
      <input id="importFile" type="file" accept=".xlsx,.xlsm,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="form-control form-control-sm mb-2" :disabled="fileBusy" @change="onFile" />
      <div v-if="fileBusy" class="small text-muted mb-2"><span class="spinner-border spinner-border-sm me-1"></span>Binabasa ang Excel file…</div>
      <div class="small text-muted mb-1">Laman na ii-import (puwedeng i-edit dito, o i-paste mula sa Excel/CSV):</div>
      <textarea v-model="importText" class="form-control form-control-sm font-monospace" rows="7" :placeholder="sampleCsv" aria-label="CSV text"></textarea>
      <div class="small mt-1">{{ importRows.length }} linya ang mai-import.</div>
      <div v-if="importResult" class="alert alert-light border small mt-2 mb-0">
        <div class="text-success fw-semibold">{{ importResult.created }} produkto ang nagawa.</div>
        <div v-for="e in importResult.errors" :key="e.line" class="text-danger">Linya {{ e.line }} ({{ e.name || "walang pangalan" }}): {{ e.message }}</div>
      </div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm me-auto" @click="importText = sampleCsv">Halimbawa</button>
        <button class="btn btn-secondary btn-sm" @click="importModal = false">Isara</button>
        <button class="btn btn-primary btn-sm" :disabled="busy || !importRows.length" @click="runImport"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-import</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.prod-thumb { width: 72px; height: 72px; flex: 0 0 72px; }
.prod-emoji { font-size: 2.4rem; line-height: 1; }
.row-thumb { width: 36px; height: 36px; object-fit: cover; }
.pick-col { width: 34px; }
.pick-col .form-check-input { width: 1.2em; height: 1.2em; cursor: pointer; }
.name-clamp { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-width: 150px; max-width: 320px; }
.more-details > summary { cursor: pointer; }
.icon-picker { max-height: 240px; overflow-y: auto; }
.icon-opt { font-size: 1.4rem; line-height: 1; padding: 6px 8px; }
.icon-opt.active { outline: 2px solid var(--bs-primary); background: #e7f1ff; }
</style>
