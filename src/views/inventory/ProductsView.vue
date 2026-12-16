<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import BarcodeLabelsModal from "../../components/BarcodeLabelsModal.vue";
import { pesoC, inputC, inputM, fmtM, UNIT_PRESETS, BIG_UNIT_PRESETS } from "../../utils/qty.js";
import { businessTypeLabel } from "../../utils/labels.js";
import { ICON_GROUPS, iconFor, NO_ICON } from "../../utils/productIcons.js";
import { imageUrl, shrinkImage, cameraScanSupported, showImage, markBroken } from "../../utils/productImage.js";
import CameraScanModal from "../../components/CameraScanModal.vue";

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
// Gawa / edit ng produkto
// ---------------------------------------------------------------------------
const modal = ref(null); // { id? }
const form = reactive({});
const formErr = ref("");
// Barcode labels: null = sarado; [] o [produkto…] = bukas
const labels = ref(null);
const busy = ref(false);

const blankUnit = (code = "", label = "", factor = "") => ({ code, label, factor, price: "", wholesalePrice: "", wholesaleMinQty: "", barcode: "", sell: true, buy: true });

function openNew() {
  const rice = auth.tenant?.enabledBusinessTypes?.includes("BIGASAN") && filters.category && catName(filters.category).toLowerCase().includes("bigas");
  Object.assign(form, {
    name: "", sku: "", category: filters.category || "", brand: "", riceVariety: "", aliases: "", barcodes: "", bizTag: "",
    icon: "", imageId: null, photoPending: "", photoRemove: false, openQty: "", openCost: "", openUnit: "",
    baseCode: rice ? "kg" : "pc", baseLabel: rice ? "Kilo" : "Piraso", allowFraction: !!rice, reorderPoint: "", trackExpiry: false,
    base: blankUnit(), extra: [], active: true,
  });
  formErr.value = "";
  photoErr.value = "";
  photoInfo.value = "";
  moreOpen.value = false;
  modal.value = { id: null };
  loadImgUsage();
  // Kusang barcode para sa bagong produkto (puwedeng palitan kung may sariling barcode)
  if (f.value.barcodeScanning) genBarcode(form.base, { auto: true });
}

// Gumawa ng barcode na hindi pa gamit (EAN-13 na "20…", pang-loob na gamit ng tindahan)
const genBusy = ref(false);
async function genBarcode(unit, { auto = false } = {}) {
  if (auto && unit.barcode) return;
  genBusy.value = true;
  try {
    const { data } = await api.get("/products/new-barcode");
    if (!auto || !unit.barcode) { unit.barcode = data.barcodes[0]; unit.autoBarcode = true; }
  } catch (e) {
    if (!auto) formErr.value = errMsg(e);
  } finally {
    genBusy.value = false;
  }
}

function openEdit(p) {
  const base = p.units.find((u) => u.code === p.baseUnit.code) || { priceC: 0 };
  const toForm = (u) => ({
    code: u.code, label: u.label, factor: inputM(u.factorM), price: inputC(u.priceC),
    wholesalePrice: u.wholesalePriceC ? inputC(u.wholesalePriceC) : "", wholesaleMinQty: u.wholesaleMinQtyM ? inputM(u.wholesaleMinQtyM) : "",
    barcode: u.barcode || "", sell: u.sell, buy: u.buy,
  });
  Object.assign(form, {
    name: p.name, sku: p.sku || "", category: p.category || "", brand: p.brand || "", riceVariety: p.riceVariety || "", bizTag: p.businessTags?.[0] || "",
    icon: p.icon || "", imageId: p.imageId || null, photoPending: "", photoRemove: false, openQty: "", openCost: "", openUnit: "",
    aliases: (p.aliases || []).join(", "), barcodes: (p.barcodes || []).join(", "),
    baseCode: p.baseUnit.code, baseLabel: p.baseUnit.label, allowFraction: p.allowFraction,
    reorderPoint: p.reorderPointM ? inputM(p.reorderPointM) : "", trackExpiry: !!p.trackExpiry,
    base: toForm(base), extra: p.units.filter((u) => u.code !== p.baseUnit.code).map(toForm), active: p.active,
  });
  formErr.value = "";
  photoErr.value = "";
  photoInfo.value = "";
  moreOpen.value = true;
  modal.value = { id: p._id, product: p };
  loadImgUsage();
}

function pickBasePreset(e) {
  const pr = UNIT_PRESETS.find((u) => u.code === e.target.value);
  if (!pr) return;
  form.baseCode = pr.code;
  form.baseLabel = pr.label;
  form.allowFraction = pr.fraction && f.value.fractionalQuantity !== false;
  e.target.value = "";
}
function addBigUnit(preset) {
  const label = preset.code === "sako" ? `Sako (${preset.factor} ${form.baseCode})` : `${preset.label} (${preset.factor})`;
  form.extra.push(blankUnit(preset.code, label, String(preset.factor)));
}
// Presyo kada base unit ng mas malaking unit — para makita kung may discount
const perBase = (u) => {
  const price = Number(u.price), factor = Number(u.factor);
  return price > 0 && factor > 0 ? pesoC(Math.round((price / factor) * 100)) : "";
};

// ===== Mabilis na form: litrato, camera scan, puhunan at stock =====
const moreOpen = ref(false); // "Iba pang detalye" (bukas kapag nag-e-edit)
const canStock = computed(() => auth.can("inventory.adjust"));
const canCost = computed(() => auth.can("products.cost.read"));
const canScan = cameraScanSupported();
const scanFor = ref(null); // unit na lalagyan ng na-scan na barcode
function onScanned(code) {
  if (scanFor.value) { scanFor.value.barcode = code; scanFor.value.autoBarcode = false; }
  scanFor.value = null;
}
const photoErr = ref("");
// Ilan na ang litrato ng negosyo at ang limit (para masabi agad bago pa i-save)
const imgUsage = ref(null);
const loadImgUsage = () => api.get("/product-images/usage").then(({ data }) => { imgUsage.value = data; }).catch(() => { imgUsage.value = null; });
const imgFull = computed(() => !!imgUsage.value?.limit && imgUsage.value.count >= imgUsage.value.limit && !form.imageId);
const imgNearFull = computed(() => !!imgUsage.value?.limit && imgUsage.value.count >= imgUsage.value.limit * 0.9);
// Unit ng stock ngayon: base o isa sa mas malaking unit (hal. 3 sako, 2 case)
const stockUnits = computed(() => [
  { code: form.baseCode, label: form.baseLabel || form.baseCode, factor: 1 },
  ...(form.extra || []).filter((u) => u.code && Number(u.factor) > 0).map((u) => ({ code: u.code, label: u.label || u.code, factor: Number(u.factor) })),
]);
const stockUnit = computed(() => stockUnits.value.find((u) => u.code === form.openUnit) || stockUnits.value[0]);
watch(stockUnits, (list) => { if (form.openUnit && !list.some((u) => u.code === form.openUnit)) form.openUnit = ""; });
const photoBusy = ref(false);
const photoInfo = ref("");
const photoSrc = computed(() => form.photoPending || (!form.photoRemove && showImage(form) ? imageUrl(form.imageId) : ""));
async function onPhoto(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  photoErr.value = "";
  if (imgFull.value) {
    photoErr.value = `Umabot na sa limit na ${imgUsage.value.limit} litrato. Magbura ng litrato ng ibang produkto, o makipag-ugnayan sa RDT para dagdagan.`;
    return;
  }
  photoBusy.value = true;
  try {
    const r = await shrinkImage(file);
    form.photoPending = r.dataUrl;
    form.photoRemove = false;
    photoInfo.value = `Pinaliit: ${Math.max(1, Math.round(file.size / 1024))} KB → ${Math.max(1, Math.round(r.bytes / 1024))} KB`;
  } catch (err) {
    photoErr.value = err.message;
  } finally {
    photoBusy.value = false;
  }
}
function removePhoto() {
  form.photoPending = "";
  form.photoRemove = !!form.imageId;
  photoInfo.value = "";
}
const numOk = (v) => v === "" || v == null || (Number.isFinite(Number(v)) && Number(v) >= 0);

async function save() {
  formErr.value = "";
  const withStock = !modal.value.id && canStock.value && String(form.openQty).trim() !== "";
  if (!numOk(form.openQty) || !numOk(form.openCost)) { formErr.value = "Numero lang ang puhunan at stock (walang ₱ o comma)."; return; }
  if (!modal.value.id && String(form.openCost).trim() !== "" && !withStock) { formErr.value = "Ilagay din ang stock ngayon para ma-save ang puhunan (o burahin ang puhunan)."; return; }
  if (withStock) {
    const baseQty = Number(form.openQty) * stockUnit.value.factor;
    if (!(Number(form.openQty) > 0)) { formErr.value = "Dapat higit sa 0 ang stock ngayon (o iwanang blangko)."; return; }
    if (!form.allowFraction && Math.abs(baseQty - Math.round(baseQty)) > 1e-9) {
      formErr.value = `Buo lang ang stock ng produktong ito (hal. 2, hindi 2.5) dahil hindi naka-ON ang "Pwedeng fraction".`;
      return;
    }
  }
  busy.value = true;
  let savedId = null;
  try {
    const unit = (u, isBase) => ({
      code: isBase ? form.baseCode : u.code, label: isBase ? form.baseLabel : u.label, factor: isBase ? "1" : u.factor,
      price: u.price || "0", wholesalePrice: u.wholesalePrice || undefined, wholesaleMinQty: u.wholesaleMinQty || undefined,
      barcode: u.barcode || "", sell: u.sell, buy: u.buy,
    });
    const body = {
      name: form.name, sku: form.sku, category: form.category || null, brand: form.brand, riceVariety: form.riceVariety,
      ...(multiBiz.value ? { businessTags: form.bizTag ? [form.bizTag] : [] } : {}),
      aliases: form.aliases, barcodes: form.barcodes, icon: form.icon,
      baseUnit: { code: form.baseCode, label: form.baseLabel }, allowFraction: form.allowFraction,
      reorderPoint: form.reorderPoint || "0",
      ...(f.value.expiryTracking ? { trackExpiry: form.trackExpiry } : {}),
      units: [unit(form.base, true), ...form.extra.map((u) => unit(u, false))],
    };
    if (modal.value.id) {
      await api.patch(`/products/${modal.value.id}`, body);
      savedId = modal.value.id;
    } else {
      savedId = (await api.post("/products", body)).data._id;
    }
  } catch (e) {
    formErr.value = errMsg(e);
    busy.value = false;
    return;
  }
  // Nagawa na ang produkto: ang litrato at stock ay hiwalay na hakbang. Kapag pumalya,
  // sinasabi kung alin, at hindi na bubuksan ulit ang form (para walang dobleng produkto).
  const problems = [];
  try {
    if (form.photoPending) await api.put(`/products/${savedId}/image`, { dataUrl: form.photoPending });
    else if (form.photoRemove) await api.delete(`/products/${savedId}/image`);
  } catch (e) {
    problems.push(`litrato (${errMsg(e).replace(/\.$/, "")})`);
  }
  if (withStock) {
    try {
      await api.post("/inventory/opening", { product: savedId, qty: String(form.openQty).trim(), unit: stockUnit.value.code, unitCost: String(form.openCost).trim() || "0" });
    } catch (e) {
      problems.push(`stock (${errMsg(e).replace(/\.$/, "")}). Ilagay ito sa Inventory → Opening`);
    }
  }
  busy.value = false;
  modal.value = null;
  await load();
  if (problems.length) error.value = `Na-save ang "${form.name}", pero hindi ang ${problems.join(" at ")}.`.replace(/\.\.$/, ".");
}

async function toggleArchive(p) {
  if (p.active && !confirm(`I-archive ang "${p.name}"? Hindi na ito lalabas sa POS. Mananatili ang history.`)) return;
  try {
    await api.patch(`/products/${p._id}`, { active: !p.active });
    modal.value = null;
    await load();
  } catch (e) {
    alert(errMsg(e));
  }
}

// Icon: pinili (form.icon) o hula ayon sa pangalan/category ("" = auto)
const showIcons = ref(false);
const shownIcon = computed(() => iconFor({ icon: form.icon, name: form.name, brand: form.brand }, catName(form.category)));
function pickIcon(e) { form.icon = e; showIcons.value = false; }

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
// Import CSV
// ---------------------------------------------------------------------------
const IMPORT_COLS = ["name", "sku", "barcode", "category", "baseUnit", "price", "bigUnit", "bigFactor", "bigPrice", "reorderPoint"];
const importModal = ref(false);
const importText = ref("");
const importResult = ref(null);
const importErr = ref("");

// Simpleng CSV parser (may suporta sa "may, comma" na naka-quote)
const parseCsv = (text) => {
  const lines = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") {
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
  const header = lines[0].map((h) => h.replace(/^\ufeff/, "").trim());
  const hasHeader = header.includes("name");
  const cols = hasHeader ? header : IMPORT_COLS;
  return (hasHeader ? lines.slice(1) : lines).map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] || "").trim()])));
});
// Template para sa Excel (may BOM para tama ang ñ at ₱ sa Excel)
function downloadTemplate() {
  const csv = `${IMPORT_COLS.join(",")}\r\nMartilyo,HW-001,,Hardware,pc,150,box,12,1700,5\r\nPako 1 inch,HW-002,,Hardware,pc,2,kahon,100,180,200\r\n`;
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "products-template.csv" });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openImportGuide() {
  importModal.value = false;
  window.dispatchEvent(new CustomEvent("open-guide", { detail: "import-excel" }));
}
function onFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  // UTF-8 muna; kung may sirang letra (hal. "CSV (Comma delimited)" ng Excel na hindi UTF-8), basahin bilang Windows-1252
  const read = (enc) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve("");
    reader.readAsText(file, enc);
  });
  read("utf-8").then(async (txt) => {
    importText.value = txt.includes("\ufffd") ? await read("windows-1252") : txt;
  });
  e.target.value = "";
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
        <button class="btn btn-outline-secondary btn-sm" @click="importModal = true; importResult = null; importErr = ''"><i class="bi bi-upload me-1"></i>Import CSV</button>
        <button v-if="f.barcodeScanning" class="btn btn-outline-secondary btn-sm" @click="labels = []"><i class="bi bi-upc me-1"></i>Barcode labels</button>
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

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Produkto</th><th>Category</th><th>Units at presyo</th><th class="text-end">Reorder</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="6" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="6" class="text-center text-muted py-4">Walang produkto. Pindutin ang "Bagong Produkto" o mag-import ng CSV.</td></tr>
            <tr v-for="p in rows" v-else :key="p._id" :class="{ 'opacity-50': !p.active }">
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
                <button v-if="f.barcodeScanning" class="btn btn-sm btn-outline-secondary me-1" title="I-print ang barcode label" :aria-label="`I-print ang barcode label ng ${p.name}`" @click="labels = [p]"><i class="bi bi-upc"></i></button>
                <button class="btn btn-sm btn-outline-primary" title="I-edit" @click="openEdit(p)"><i class="bi bi-pencil"></i></button>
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
    <AppModal v-if="modal" :title="modal.id ? 'I-edit ang Produkto' : 'Bagong Produkto'" icon="bi-tag" size="modal-lg" @close="modal = null">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="row g-2">
        <div class="col-12 d-flex align-items-start gap-3">
          <div class="prod-thumb border rounded-3 bg-light d-flex align-items-center justify-content-center overflow-hidden">
            <img v-if="photoSrc" :src="photoSrc" alt="Litrato ng produkto" class="w-100 h-100 object-fit-cover" @error="markBroken(form)" />
            <span v-else-if="shownIcon" class="prod-emoji" aria-hidden="true">{{ shownIcon }}</span>
            <i v-else class="bi bi-image text-muted fs-3"></i>
          </div>
          <div class="small flex-grow-1">
            <div class="fw-semibold">Litrato o icon <span class="fw-normal text-muted">(optional)</span></div>
            <div class="text-muted">
              <template v-if="photoBusy">Pinapaliit ang litrato…</template>
              <template v-else-if="photoSrc">{{ photoInfo || "May litrato. Ito ang lalabas sa POS." }}</template>
              <template v-else>{{ form.icon === NO_ICON ? "Walang icon: pangalan at presyo lang ang nasa button." : form.icon ? "Icon na pinili mo." : shownIcon ? "Icon na kusang napili ayon sa pangalan." : "Walang tugmang icon: initials ang lalabas." }}</template>
            </div>
            <div class="d-flex flex-wrap gap-1 mt-1">
              <label class="btn btn-sm btn-outline-primary mb-0" :class="{ disabled: photoBusy }"><i class="bi bi-camera me-1"></i>Kunan
                <input type="file" accept="image/*" capture="environment" class="d-none" @change="onPhoto" /></label>
              <label class="btn btn-sm btn-outline-primary mb-0" :class="{ disabled: photoBusy }"><i class="bi bi-image me-1"></i>Pumili ng litrato
                <input type="file" accept="image/*" class="d-none" @change="onPhoto" /></label>
              <button v-if="photoSrc" type="button" class="btn btn-sm btn-outline-danger" @click="removePhoto"><i class="bi bi-trash me-1"></i>Alisin</button>
              <template v-else>
                <button type="button" class="btn btn-sm btn-outline-secondary" :aria-expanded="showIcons" @click="showIcons = !showIcons"><i class="bi bi-emoji-smile me-1"></i>Icon</button>
                <button type="button" class="btn btn-sm" :class="form.icon === NO_ICON ? 'btn-secondary' : 'btn-outline-secondary'" :aria-pressed="form.icon === NO_ICON" @click="pickIcon(NO_ICON)"><i class="bi bi-slash-circle me-1"></i>Walang icon</button>
                <button v-if="form.icon" type="button" class="btn btn-sm btn-link" @click="form.icon = ''">Auto</button>
              </template>
            </div>
            <div v-if="photoErr" class="text-danger mt-1">{{ photoErr }}</div>
            <div v-else-if="imgNearFull" class="text-warning-emphasis mt-1"><i class="bi bi-exclamation-triangle me-1"></i>Litrato: {{ imgUsage.count }} sa {{ imgUsage.limit }} na ang nagamit.</div>
          </div>
        </div>
        <div v-if="showIcons && !photoSrc" class="col-12">
          <div class="icon-picker border rounded-3 p-2">
            <div v-for="g in ICON_GROUPS" :key="g.group" class="mb-1">
              <div class="small text-muted fw-semibold">{{ g.group }}</div>
              <div class="d-flex flex-wrap gap-1">
                <button v-for="it in g.items" :key="it.e + it.label" type="button" class="btn btn-light icon-opt" :class="{ active: form.icon === it.e }"
                  :title="it.label" :aria-label="it.label" :aria-pressed="form.icon === it.e" @click="pickIcon(it.e)">{{ it.e }}</button>
              </div>
            </div>
          </div>
        </div>

        <div class="col-md-8"><label class="form-label small fw-semibold" for="pName">Pangalan *</label><input id="pName" v-model="form.name" class="form-control" maxlength="120" placeholder="hal. Martilyo 16oz" /></div>
        <div class="col-md-4">
          <label class="form-label small fw-semibold" for="pCat">Category</label>
          <select id="pCat" v-model="form.category" class="form-select">
            <option value="">(Wala)</option>
            <option v-for="c in categories.filter((x) => x.active || x._id === form.category)" :key="c._id" :value="c._id">{{ c.name }}</option>
          </select>
        </div>
        <div v-if="f.barcodeScanning" class="col-md-8">
          <label class="form-label small fw-semibold" for="pBarcode">Barcode</label>
          <div class="input-group">
            <input id="pBarcode" v-model="form.base.barcode" class="form-control" inputmode="numeric" placeholder="I-scan o i-type" @input="form.base.autoBarcode = false" />
            <button v-if="canScan" type="button" class="btn btn-outline-primary" title="I-scan gamit ang camera" aria-label="I-scan gamit ang camera" @click="scanFor = form.base"><i class="bi bi-upc-scan"></i></button>
            <button type="button" class="btn btn-outline-secondary" :disabled="genBusy" title="Gumawa ng bagong barcode" aria-label="Gumawa ng bagong barcode" @click="genBarcode(form.base)"><i class="bi bi-magic"></i></button>
          </div>
          <div class="form-text">{{ form.base.autoBarcode && form.base.barcode ? "Kusang ginawa dahil walang barcode. Kung may sariling barcode ang produkto, i-scan o i-type ito." : "Kung walang barcode ang produkto, pindutin ang ✨ para gumawa." }}</div>
        </div>
        <div class="col-6 col-md-4">
          <label class="form-label small fw-semibold" for="pPrice">Presyo * <span class="fw-normal text-muted">kada {{ form.baseLabel || form.baseCode }}</span></label>
          <div class="input-group"><span class="input-group-text">₱</span><input id="pPrice" v-model="form.base.price" class="form-control" inputmode="decimal" placeholder="0.00" /></div>
        </div>
        <template v-if="!modal.id && canStock">
          <div v-if="canCost" class="col-6 col-md-4">
            <label class="form-label small fw-semibold" for="pCost">Puhunan <span class="fw-normal text-muted">kada {{ stockUnit.label }}</span></label>
            <div class="input-group"><span class="input-group-text">₱</span><input id="pCost" v-model="form.openCost" class="form-control" inputmode="decimal" placeholder="0.00" /></div>
          </div>
          <div class="col-6 col-md-4">
            <label class="form-label small fw-semibold" for="pQty">Stock ngayon</label>
            <div class="input-group">
              <input id="pQty" v-model="form.openQty" class="form-control" inputmode="decimal" placeholder="hal. 24" />
              <select v-if="stockUnits.length > 1" v-model="form.openUnit" class="form-select flex-grow-0 w-auto" aria-label="Unit ng stock">
                <option v-for="(u, i) in stockUnits" :key="u.code" :value="i ? u.code : ''">{{ u.code }}</option>
              </select>
              <span v-else class="input-group-text">{{ form.baseCode }}</span>
            </div>
            <div v-if="stockUnit.factor > 1 && Number(form.openQty) > 0" class="form-text">= {{ fmtM(Math.round(Number(form.openQty) * stockUnit.factor * 1000)) }} {{ form.baseCode }}</div>
          </div>
          <div class="col-12 form-text mt-0">Puhunan at stock: optional. Kung blangko, puwedeng ilagay mamaya sa Inventory → Opening.</div>
        </template>
      </div>

      <details class="more-details mt-3" :open="moreOpen" @toggle="moreOpen = $event.target.open">
        <summary class="small fw-semibold text-primary">Iba pang detalye <span class="fw-normal text-muted">(SKU, brand, unit gaya ng kg, case o box, wholesale, reorder)</span></summary>
      <div class="row g-2 mt-1">
        <div class="col-md-4"><label class="form-label small fw-semibold" for="pSku">SKU</label><input id="pSku" v-model="form.sku" class="form-control form-control-sm text-uppercase" maxlength="40" /></div>
        <div v-if="multiBiz" class="col-md-4">
          <label class="form-label small fw-semibold" for="pBiz">Uri ng negosyo</label>
          <select id="pBiz" v-model="form.bizTag" class="form-select form-select-sm">
            <option value="">(Sundan ang category)</option>
            <option v-for="k in bizTypes" :key="k" :value="k">{{ businessTypeLabel(k) }}</option>
          </select>
        </div>
        <div class="col-md-4"><label class="form-label small fw-semibold" for="pBrand">Brand</label><input id="pBrand" v-model="form.brand" class="form-control form-control-sm" maxlength="60" /></div>
        <div v-if="f.riceCatalog" class="col-md-4"><label class="form-label small fw-semibold" for="pRice">Uri ng bigas</label><input id="pRice" v-model="form.riceVariety" class="form-control form-control-sm" maxlength="60" placeholder="hal. Dinorado" /></div>
        <div class="col-12"><label class="form-label small fw-semibold" for="pAlias">Ibang tawag (para sa search)</label><input id="pAlias" v-model="form.aliases" class="form-control form-control-sm" placeholder="hiwalayin ng comma" /></div>
      </div>

      <hr />
      <h6 class="fw-bold small">Base unit (dito binibilang ang stock)</h6>
      <div class="row g-2 align-items-end">
        <div class="col-4 col-md-2"><label class="form-label small" for="pBase">Code *</label><input id="pBase" v-model="form.baseCode" class="form-control form-control-sm" maxlength="12" /></div>
        <div class="col-8 col-md-3"><label class="form-label small" for="pBaseL">Label</label><input id="pBaseL" v-model="form.baseLabel" class="form-control form-control-sm" maxlength="30" /></div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" aria-label="Pumili ng karaniwang unit" @change="pickBasePreset">
            <option value="">Karaniwang unit…</option>
            <option v-for="u in UNIT_PRESETS" :key="u.code" :value="u.code">{{ u.label }} ({{ u.code }})</option>
          </select>
        </div>
        <div v-if="f.fractionalQuantity" class="col-md-4">
          <div class="form-check form-switch mb-1">
            <input id="pFrac" v-model="form.allowFraction" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="pFrac">Pwedeng fraction (hal. 0.25 kg)</label>
          </div>
        </div>
        <div v-if="f.expiryTracking" class="col-md-4">
          <div class="form-check form-switch mb-1">
            <input id="pExp" v-model="form.trackExpiry" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="pExp">May expiry (lot at petsa sa pag-receive)</label>
          </div>
        </div>
      </div>

      <div class="table-responsive mt-2">
        <table class="table table-sm align-middle mb-1">
          <thead class="small"><tr>
            <th style="min-width: 90px;">Unit</th><th style="min-width: 140px;">Label</th><th style="width: 90px;">Laman ({{ form.baseCode }})</th><th style="width: 110px;">Presyo (₱)</th>
            <template v-if="f.wholesalePricing"><th style="width: 100px;">Wholesale (₱)</th><th style="width: 80px;">Min qty</th></template>
            <th v-if="f.barcodeScanning" style="min-width: 190px;">Barcode</th><th class="text-center">Benta</th><th></th>
          </tr></thead>
          <tbody>
            <tr class="table-light">
              <td class="fw-semibold">{{ form.baseCode }}</td><td>{{ form.baseLabel }}</td><td>1</td>
              <td class="small">₱{{ form.base.price || "0" }} <span class="text-muted">(nasa itaas)</span></td>
              <template v-if="f.wholesalePricing">
                <td><input v-model="form.base.wholesalePrice" class="form-control form-control-sm" inputmode="decimal" aria-label="Wholesale" /></td>
                <td><input v-model="form.base.wholesaleMinQty" class="form-control form-control-sm" inputmode="decimal" aria-label="Min qty" /></td>
              </template>
              <td v-if="f.barcodeScanning" class="small">{{ form.base.barcode || "—" }} <span class="text-muted">(nasa itaas)</span></td>
              <td class="text-center"><input v-model="form.base.sell" class="form-check-input" type="checkbox" aria-label="Ibinebenta" /></td>
              <td></td>
            </tr>
            <tr v-for="(u, i) in form.extra" :key="i">
              <td><input v-model="u.code" class="form-control form-control-sm" maxlength="12" aria-label="Unit code" /></td>
              <td><input v-model="u.label" class="form-control form-control-sm" maxlength="30" aria-label="Label" /></td>
              <td><input v-model="u.factor" class="form-control form-control-sm" inputmode="decimal" aria-label="Laman" /></td>
              <td>
                <input v-model="u.price" class="form-control form-control-sm" inputmode="decimal" aria-label="Presyo" />
                <div v-if="perBase(u)" class="small text-muted text-nowrap">{{ perBase(u) }}/{{ form.baseCode }}</div>
              </td>
              <template v-if="f.wholesalePricing">
                <td><input v-model="u.wholesalePrice" class="form-control form-control-sm" inputmode="decimal" aria-label="Wholesale" /></td>
                <td><input v-model="u.wholesaleMinQty" class="form-control form-control-sm" inputmode="decimal" aria-label="Min qty" /></td>
              </template>
              <td v-if="f.barcodeScanning">
                <div class="input-group input-group-sm">
                  <input v-model="u.barcode" class="form-control" aria-label="Barcode" />
                  <button v-if="canScan" type="button" class="btn btn-outline-primary" title="I-scan gamit ang camera" aria-label="I-scan gamit ang camera" @click="scanFor = u"><i class="bi bi-upc-scan"></i></button>
                  <button type="button" class="btn btn-outline-secondary" :disabled="genBusy" title="Gumawa ng bagong barcode" aria-label="Gumawa ng bagong barcode" @click="genBarcode(u)"><i class="bi bi-magic"></i></button>
                </div>
              </td>
              <td class="text-center"><input v-model="u.sell" class="form-check-input" type="checkbox" aria-label="Ibinebenta" /></td>
              <td><button class="btn btn-sm btn-link text-danger p-0" title="Tanggalin" @click="form.extra.splice(i, 1)"><i class="bi bi-x-lg"></i></button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="f.unitConversion" class="d-flex flex-wrap gap-1 mb-2">
        <span class="small text-muted align-self-center me-1">Dagdag na unit:</span>
        <button v-for="b in BIG_UNIT_PRESETS" :key="b.code" class="btn btn-sm btn-outline-secondary py-0" :disabled="form.extra.length >= 5" @click="addBigUnit(b)">+ {{ b.label }}</button>
        <button class="btn btn-sm btn-outline-secondary py-0" :disabled="form.extra.length >= 5" @click="form.extra.push(blankUnit())">+ Iba pa</button>
      </div>
      <div v-if="f.wholesalePricing" class="form-text mt-0">Wholesale: ang presyong ito ang gagamitin kapag ang dami sa unit na iyon ay ≥ min qty.</div>

      <div class="row g-2 mt-1">
        <div class="col-md-4">
          <label class="form-label small fw-semibold" for="pReorder">Reorder point ({{ form.baseCode }})</label>
          <input id="pReorder" v-model="form.reorderPoint" class="form-control form-control-sm" inputmode="decimal" placeholder="0 = walang alert" />
        </div>
        <div v-if="f.barcodeScanning" class="col-md-8">
          <label class="form-label small fw-semibold" for="pBarcodes">Iba pang barcode ng {{ form.baseCode }}</label>
          <input id="pBarcodes" v-model="form.barcodes" class="form-control form-control-sm" placeholder="hiwalayin ng comma" />
        </div>
      </div>
      </details>

      <template #footer>
        <button v-if="modal.id" class="btn btn-sm me-auto" :class="modal.product.active ? 'btn-outline-danger' : 'btn-outline-success'" @click="toggleArchive(modal.product)">
          {{ modal.product.active ? "I-archive" : "I-restore" }}
        </button>
        <button class="btn btn-secondary btn-sm" @click="modal = null">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>

    <CameraScanModal v-if="scanFor" @detected="onScanned" @close="scanFor = null" />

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

    <BarcodeLabelsModal v-if="labels" :products="labels" @close="labels = null" />

    <!-- Import CSV -->
    <AppModal v-if="importModal" title="Import ng Products (CSV)" icon="bi-upload" size="modal-lg" @close="importModal = false">
      <div v-if="importErr" class="alert alert-danger py-2 small">{{ importErr }}</div>
      <p class="small text-muted mb-2">
        Mga column: <code>{{ IMPORT_COLS.join(", ") }}</code>. Ang presyo ay kada base unit; ang <code>bigUnit</code> (hal. sako, case) ay optional.
        Hanggang 500 na linya. Ang category na wala pa ay gagawin.
      </p>
      <div class="d-flex flex-wrap gap-2 mb-2">
        <button type="button" class="btn btn-sm btn-outline-success" @click="downloadTemplate"><i class="bi bi-file-earmark-spreadsheet me-1"></i>I-download ang template</button>
        <button type="button" class="btn btn-sm btn-outline-primary" @click="openImportGuide"><i class="bi bi-question-circle me-1"></i>Paano gawin sa Excel?</button>
      </div>
      <input type="file" accept=".csv,text/csv" class="form-control form-control-sm mb-2" aria-label="CSV file" @change="onFile" />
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
.name-clamp { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-width: 150px; max-width: 320px; }
.more-details > summary { cursor: pointer; }
.icon-picker { max-height: 240px; overflow-y: auto; }
.icon-opt { font-size: 1.4rem; line-height: 1; padding: 6px 8px; }
.icon-opt.active { outline: 2px solid var(--bs-primary); background: #e7f1ff; }
</style>
