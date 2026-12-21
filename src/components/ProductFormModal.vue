<script setup>
import { ref, reactive, computed, watch } from "vue";
import api, { errMsg } from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";
import CameraScanModal from "./CameraScanModal.vue";
import { pesoC, inputC, inputM, fmtM, UNIT_PRESETS, BIG_UNIT_PRESETS } from "../utils/qty.js";
import { businessTypeLabel } from "../utils/labels.js";
import { ICON_GROUPS, iconFor, NO_ICON } from "../utils/productIcons.js";
import { imageUrl, shrinkImage, cameraScanSupported, showImage, markBroken } from "../utils/productImage.js";
import { barcodeSvg } from "../utils/barcode.js";
import { qrSvg } from "../utils/qrcode.js";

// ============================================================================
// Mabilis na form ng produkto (bago o edit): litrato/icon, pangalan, category,
// barcode (scan o kusang gawa), presyo, puhunan at stock ngayon; ang iba ay nasa
// "Iba pang detalye". Ginagamit ng Products page at ng Setup Wizard.
//   product: ang ine-edit (null = bago) · categories: listahan
//   defaultCategory: para sa bago · preset: "rice" = bigas (kg, fraction, sako)
//   emits: saved({ id, name, withStock, problem }), close, category-added(category)
// ============================================================================
const props = defineProps({
  product: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
  defaultCategory: { type: String, default: "" },
  preset: { type: String, default: "" },
});
const emit = defineEmits(["saved", "close", "category-added"]);

const auth = useAuthStore();
const f = computed(() => auth.features || {});
// Preview ng code: Barcode o QR (default mula sa Settings; iisa ang laman)
const codeView = ref(auth.settings.codeType === "QR" ? "QR" : "BARCODE");
const codePreview = computed(() => {
  const c = String(form.base?.barcode || "").trim();
  if (!c) return null;
  return codeView.value === "QR" ? qrSvg(c) : barcodeSvg(c, { height: 40 });
});
// Sariling kopya ng categories para maidagdag agad ang bagong gawa
const cats = ref([...props.categories]);
watch(() => props.categories, (list) => {
  const extra = cats.value.filter((c) => !list.some((x) => x._id === c._id));
  cats.value = [...list, ...extra];
});
const catName = (id) => cats.value.find((c) => c._id === id)?.name || "";

// ===== Bagong category mula mismo sa form =====
const NEW_CAT = "__new__";
const newCatOpen = ref(false);
const newCatName = ref("");
const newCatErr = ref("");
const newCatBusy = ref(false);
let catBefore = "";
function onCatChange(e) {
  if (e.target.value !== NEW_CAT) return;
  form.category = catBefore; // ibalik muna habang tina-type ang bago
  newCatName.value = "";
  newCatErr.value = "";
  newCatOpen.value = true;
  setTimeout(() => document.getElementById("pNewCat")?.focus(), 0);
}
const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
async function addNewCategory() {
  const name = newCatName.value.trim().replace(/\s+/g, " ");
  newCatErr.value = "";
  if (name.length < 2) { newCatErr.value = "Ilagay ang pangalan ng category (2 letra pataas)."; return; }
  // May ganito na? Piliin na lang
  const same = cats.value.find((c) => norm(c.name) === norm(name));
  if (same && same.active !== false) { form.category = same._id; newCatOpen.value = false; return; }
  if (same) { newCatErr.value = `Naka-archive ang category na "${same.name}". Buksan ito sa Categories para magamit ulit.`; return; }
  newCatBusy.value = true;
  try {
    const { data } = await api.post("/categories", { name, ...(multiBiz.value && form.bizTag ? { businessTag: form.bizTag } : {}) });
    cats.value = [...cats.value, data];
    form.category = data._id;
    newCatOpen.value = false;
    emit("category-added", data);
  } catch (e) {
    newCatErr.value = errMsg(e);
  } finally {
    newCatBusy.value = false;
  }
}
const bizTypes = computed(() => auth.tenant?.enabledBusinessTypes || []);
const multiBiz = computed(() => bizTypes.value.length > 1);

const form = reactive({});
const formErr = ref("");
const busy = ref(false);
// Para sa template: { id, product } ng ine-edit, o { id: null } kapag bago
const modal = computed(() => ({ id: props.product?._id || null, product: props.product }));

const blankUnit = (code = "", label = "", factor = "") => ({ code, label, factor, price: "", wholesalePrice: "", wholesaleMinQty: "", barcode: "", sell: true, buy: true });

function openNew() {
  // Bigas: kg ang base, may fraction at may sako (preset="rice", o category na "Bigas")
  const riceCat = cats.value.find((c) => c.active !== false && c.name.toLowerCase().includes("bigas"));
  const rice = props.preset === "rice" || (auth.tenant?.enabledBusinessTypes?.includes("BIGASAN") && props.defaultCategory && catName(props.defaultCategory).toLowerCase().includes("bigas"));
  Object.assign(form, {
    name: "", sku: "", category: props.defaultCategory || (props.preset === "rice" ? riceCat?._id || "" : ""), brand: "", riceVariety: "", aliases: "", barcodes: "", bizTag: "",
    icon: "", imageId: null, photoPending: "", photoRemove: false, openQty: "", openCost: "", openUnit: "",
    baseCode: rice ? "kg" : "pc", baseLabel: rice ? "Kilo" : "Piraso", allowFraction: !!rice, reorderPoint: "", trackExpiry: false,
    base: blankUnit(), extra: [], active: true,
  });
  if (rice && f.value.unitConversion !== false) form.extra.push(blankUnit("sako", "Sako (50 kg)", "50"));
  formErr.value = "";
  photoErr.value = "";
  photoInfo.value = "";
  Object.assign(online, { open: false, results: [], err: "" });
  moreOpen.value = false;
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
  Object.assign(online, { open: false, results: [], err: "" });
  moreOpen.value = true;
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
// ===== Hanapin online: hanggang 3 mungkahing litrato (barcode, tapos pangalan) =====
// Listahan lang ng link ang galing sa server; ang litrato ay diretsong dina-download
// ng browser mula sa pinagmulan, pinaliliit dito (160px), saka ina-upload gaya ng dati.
const online = reactive({ open: false, loading: false, results: [], err: "", picking: "" });
const onlineBarcode = computed(() => String(form.base?.barcode || form.barcodes?.[0] || "").trim());
const canSearchOnline = computed(() => String(form.name || "").trim().length >= 2 || /^\d{8,14}$/.test(onlineBarcode.value));
async function searchOnline() {
  photoErr.value = "";
  Object.assign(online, { open: true, loading: true, results: [], err: "" });
  if (!navigator.onLine) { Object.assign(online, { loading: false, err: "Kailangan ng internet para maghanap." }); return; }
  try {
    const { data } = await api.get("/products/image-suggest", { params: { name: String(form.name || "").trim(), barcode: onlineBarcode.value } });
    online.results = data.results || [];
    if (!online.results.length) online.err = "Walang nakitang litrato. Subukang baguhin ang pangalan (hal. brand + produkto), o gamitin ang Kunan.";
  } catch (e) {
    online.err = errMsg(e);
  } finally {
    online.loading = false;
  }
}
async function downloadSuggestion(url) {
  try {
    const r = await fetch(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
    if (r.ok) return await r.blob();
  } catch { /* hindi pinapayagan ng site: sa server na lang */ }
  const { data } = await api.get("/products/image-suggest/file", { params: { u: url }, responseType: "blob" });
  return data;
}
async function pickOnline(r) {
  if (imgFull.value) {
    photoErr.value = `Umabot na sa limit na ${imgUsage.value.limit} litrato. Magbura ng litrato ng ibang produkto, o makipag-ugnayan sa RDT para dagdagan.`;
    return;
  }
  online.picking = r.url;
  online.err = "";
  try {
    const blob = await downloadSuggestion(r.url);
    const out = await shrinkImage(blob);
    form.photoPending = out.dataUrl;
    form.photoRemove = false;
    photoInfo.value = `Mula sa ${r.source}${r.credit ? ` (${r.credit})` : ""} · ${Math.max(1, Math.round(out.bytes / 1024))} KB`;
    online.open = false;
  } catch {
    online.err = "Hindi makuha ang litratong iyan. Pumili ng iba.";
  } finally {
    online.picking = "";
  }
}

function removePhoto() {
  form.photoPending = "";
  form.photoRemove = !!form.imageId;
  photoInfo.value = "";
}
// ===== Edit: pagtatama ng puhunan (average cost sa aktibong branch) =====
const cost = reactive({ loaded: false, has: false, avgMC: 0, unit: "", value: "", touched: false, sales: 0, fixSales: true });
const costUnit = computed(() => stockUnits.value.find((u) => u.code === cost.unit) || stockUnits.value[0]);
const fillCost = () => { if (!cost.touched) cost.value = cost.avgMC ? ((cost.avgMC * costUnit.value.factor) / 100000).toFixed(2) : ""; };
watch(() => costUnit.value.factor, fillCost);
async function loadCost(id) {
  try {
    const { data } = await api.get(`/inventory/${id}/cost`);
    Object.assign(cost, { loaded: true, has: data.hasRecord, avgMC: data.avgCostMC });
    fillCost();
  } catch { /* hindi makuha (hal. offline): itago ang field, tuloy ang edit */ }
}
// Unang palit sa puhunan: ilan ang bentang gumamit ng lumang halaga?
async function onCostInput() {
  if (cost.touched) return;
  cost.touched = true;
  try { cost.sales = (await api.get(`/inventory/${modal.value.id}/cost`, { params: { sales: 1 } })).data.salesCount || 0; } catch { /* ok: walang check box */ }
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
  // Ipadala lang kapag binago talaga (iwas rounding ng average cost)
  const withCost = !!modal.value.id && cost.has && cost.touched;
  if (withCost && (String(cost.value).trim() === "" || !numOk(cost.value))) { formErr.value = "Ilagay ang tamang puhunan (numero lang, walang ₱ o comma)."; return; }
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
  if (withCost) {
    try {
      await api.patch(`/inventory/${savedId}/cost`, { unit: costUnit.value.code, unitCost: String(cost.value).trim(), fixSales: cost.sales > 0 && cost.fixSales });
    } catch (e) {
      problems.push(`puhunan (${errMsg(e).replace(/\.$/, "")})`);
    }
  }
  busy.value = false;
  emit("saved", { id: savedId, name: form.name, withStock, problem: problems.length ? `Na-save ang "${form.name}", pero hindi ang ${problems.join(" at ")}.`.replace(/\.\.$/, ".") : "" });
}

async function toggleArchive(p) {
  if (p.active && !confirm(`I-archive ang "${p.name}"? Hindi na ito lalabas sa POS. Mananatili ang history.`)) return;
  try {
    await api.patch(`/products/${p._id}`, { active: !p.active });
    emit("saved", { id: p._id, name: p.name, problem: "" });
  } catch (e) {
    alert(errMsg(e));
  }
}

// Icon: pinili (form.icon) o hula ayon sa pangalan/category ("" = auto)
const showIcons = ref(false);
const shownIcon = computed(() => iconFor({ icon: form.icon, name: form.name, brand: form.brand }, catName(form.category)));
function pickIcon(e) { form.icon = e; showIcons.value = false; }

if (props.product) {
  openEdit(props.product);
  if (canStock.value && canCost.value) loadCost(props.product._id);
}
else openNew();
</script>

<template>
  <div>
    <AppModal :title="modal.id ? 'I-edit ang Produkto' : 'Bagong Produkto'" icon="bi-tag" size="modal-lg" @close="emit('close')">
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
              <button type="button" class="btn btn-sm btn-outline-primary" :disabled="photoBusy || online.loading || !canSearchOnline"
                :title="canSearchOnline ? 'Maghanap ng litrato online ayon sa pangalan o barcode' : 'Ilagay muna ang pangalan'" @click="searchOnline">
                <i class="bi bi-globe2 me-1"></i>Hanapin online</button>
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
        <div v-if="online.open" class="col-12">
          <div class="border rounded-3 p-2 small" aria-live="polite">
            <div class="d-flex align-items-center mb-1">
              <span class="fw-semibold">Piliin ang litrato</span>
              <span class="text-muted ms-1">para sa "{{ form.name || onlineBarcode }}"</span>
              <button type="button" class="btn-close btn-sm ms-auto" aria-label="Isara ang mga mungkahi" @click="online.open = false"></button>
            </div>
            <div v-if="online.loading" class="text-muted py-2"><span class="spinner-border spinner-border-sm me-1"></span>Naghahanap…</div>
            <div v-else class="d-flex flex-wrap gap-2">
              <button v-for="r in online.results" :key="r.url" type="button" class="btn btn-light p-1 suggest-opt" :disabled="!!online.picking"
                :title="[r.title, r.source].filter(Boolean).join(' — ')" :aria-label="`Gamitin ang litrato: ${r.title || r.source}`" @click="pickOnline(r)">
                <img :src="r.url" alt="" referrerpolicy="no-referrer" loading="lazy" class="rounded" />
                <span v-if="online.picking === r.url" class="suggest-busy"><span class="spinner-border spinner-border-sm"></span></span>
                <span class="d-block text-muted text-truncate suggest-src">{{ r.exact ? "Barcode" : r.source }}</span>
              </button>
            </div>
            <div v-if="online.err" class="text-danger mt-1">{{ online.err }}</div>
            <div v-else-if="!online.loading" class="text-muted mt-1">Pindutin ang litrato para gamitin. Kung walang tama, isara lang at gamitin ang Kunan o Icon.</div>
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
        <div :class="newCatOpen ? 'col-12 col-md-8' : 'col-md-4'">
          <label class="form-label small fw-semibold" :for="newCatOpen ? 'pNewCat' : 'pCat'">{{ newCatOpen ? "Bagong category" : "Category" }}</label>
          <select v-if="!newCatOpen" id="pCat" v-model="form.category" class="form-select" @focus="catBefore = form.category" @change="onCatChange">
            <option value="">(Wala)</option>
            <option v-for="c in cats.filter((x) => x.active !== false || x._id === form.category)" :key="c._id" :value="c._id">{{ c.name }}</option>
            <option :value="NEW_CAT">+ Bagong category…</option>
          </select>
          <template v-else>
            <div class="input-group">
              <input id="pNewCat" v-model="newCatName" class="form-control" maxlength="60" placeholder="hal. Hardware" aria-label="Pangalan ng bagong category" @keydown.enter.prevent="addNewCategory" @keydown.esc.prevent.stop="newCatOpen = false" />
              <button type="button" class="btn btn-primary" :disabled="newCatBusy" title="Idagdag ang category" aria-label="Idagdag ang category" @click="addNewCategory"><span v-if="newCatBusy" class="spinner-border spinner-border-sm"></span><i v-else class="bi bi-check-lg"></i></button>
              <button type="button" class="btn btn-outline-secondary" title="Kanselahin" aria-label="Kanselahin ang bagong category" @click="newCatOpen = false"><i class="bi bi-x-lg"></i></button>
            </div>
            <div v-if="newCatErr" class="form-text text-danger">{{ newCatErr }}</div>
            <div v-else class="form-text">Enter o ✓ para idagdag.</div>
          </template>
        </div>
        <div v-if="f.barcodeScanning" class="col-md-8">
          <label class="form-label small fw-semibold" for="pBarcode">Barcode / QR code</label>
          <div class="input-group">
            <input id="pBarcode" v-model="form.base.barcode" class="form-control" inputmode="numeric" placeholder="I-scan o i-type" @input="form.base.autoBarcode = false" />
            <button v-if="canScan" type="button" class="btn btn-outline-primary" title="I-scan gamit ang camera" aria-label="I-scan gamit ang camera" @click="scanFor = form.base"><i class="bi bi-upc-scan"></i></button>
            <button type="button" class="btn btn-outline-secondary" :disabled="genBusy" title="Gumawa ng bagong barcode" aria-label="Gumawa ng bagong barcode" @click="genBarcode(form.base)"><i class="bi bi-magic"></i></button>
          </div>
          <div class="form-text">{{ form.base.autoBarcode && form.base.barcode ? "Kusang ginawa dahil walang code. Kung may sariling barcode o QR ang produkto, i-scan o i-type ito." : "Kung walang barcode o QR ang produkto, pindutin ang ✨ para gumawa." }}</div>
          <div v-if="form.base.barcode" class="d-flex align-items-center gap-2 mt-1">
            <div class="code-prev border rounded bg-white" :class="codeView === 'QR' ? 'qr' : 'bar'" role="img" :aria-label="`Preview ng ${codeView === 'QR' ? 'QR code' : 'barcode'}`">
              <div v-if="codePreview" class="w-100 h-100" v-html="codePreview.svg"></div>
              <span v-else class="small text-danger px-1">Hindi ma-{{ codeView === "QR" ? "QR" : "barcode" }} ang code na ito</span>
            </div>
            <div class="btn-group btn-group-sm" role="group" aria-label="Itsura ng code">
              <button type="button" class="btn" :class="codeView === 'BARCODE' ? 'btn-secondary' : 'btn-outline-secondary'" :aria-pressed="codeView === 'BARCODE'" title="Barcode" @click="codeView = 'BARCODE'"><i class="bi bi-upc"></i></button>
              <button type="button" class="btn" :class="codeView === 'QR' ? 'btn-secondary' : 'btn-outline-secondary'" :aria-pressed="codeView === 'QR'" title="QR code" @click="codeView = 'QR'"><i class="bi bi-qr-code"></i></button>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4">
          <label class="form-label small fw-semibold" for="pPrice">Presyo * <span class="fw-normal text-muted">kada {{ form.baseLabel || form.baseCode }}</span></label>
          <div class="input-group"><span class="input-group-text">₱</span><input id="pPrice" v-model="form.base.price" class="form-control" inputmode="decimal" placeholder="0.00" /></div>
        </div>
        <div v-if="modal.id && cost.loaded" class="col-12 col-md-6">
          <label class="form-label small fw-semibold" for="pCostEdit">Puhunan <span class="fw-normal text-muted">kada {{ costUnit.label }}<template v-if="auth.branches.length > 1"> · {{ auth.activeBranch?.name }}</template></span></label>
          <template v-if="cost.has">
            <div class="input-group">
              <span class="input-group-text">₱</span>
              <input id="pCostEdit" v-model="cost.value" class="form-control" inputmode="decimal" placeholder="0.00" @input="onCostInput" />
              <select v-if="stockUnits.length > 1" v-model="cost.unit" class="form-select flex-grow-0 w-auto" aria-label="Unit ng puhunan">
                <option v-for="(u, i) in stockUnits" :key="u.code" :value="i ? u.code : ''">{{ u.code }}</option>
              </select>
            </div>
            <div v-if="cost.touched && cost.sales" class="form-check mt-2 mb-0">
              <input id="pCostFix" v-model="cost.fixSales" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="pCostFix">Itama rin ang tubo ng <strong>{{ cost.sales }} benta</strong> na gumamit ng lumang puhunan</label>
              <div class="form-text mt-0">Alisin ang check kung nagbago lang ang presyo ng supplier.</div>
            </div>
            <div v-else class="form-text">Average ng stock ngayon. Palitan kung mali ang nailagay.</div>
          </template>
          <div v-else class="form-text mt-0">Wala pang stock. Ilagay ang puhunan sa Inventory → Opening.</div>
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
        <button class="btn btn-secondary btn-sm" @click="emit('close')">Kanselahin</button>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save</button>
      </template>
    </AppModal>

    <CameraScanModal v-if="scanFor" @detected="onScanned" @close="scanFor = null" />
  </div>
</template>

<style scoped>
.prod-thumb { width: 72px; height: 72px; flex: 0 0 72px; }
.prod-emoji { font-size: 2.4rem; line-height: 1; }
.more-details > summary { cursor: pointer; }
.code-prev { overflow: hidden; display: flex; align-items: center; }
.code-prev.bar { width: 150px; height: 44px; padding: 2px; }
.code-prev.qr { width: 64px; height: 64px; }
.code-prev :deep(svg) { width: 100%; height: 100%; display: block; }
.icon-picker { max-height: 240px; overflow-y: auto; }
.suggest-opt { position: relative; width: 104px; }
.suggest-opt img { width: 96px; height: 96px; object-fit: cover; display: block; background: #fff; }
.suggest-busy { position: absolute; inset: 4px 4px 22px; display: flex; align-items: center; justify-content: center; background: rgba(255, 255, 255, 0.7); }
.suggest-src { font-size: 0.7rem; }
.icon-opt { font-size: 1.4rem; line-height: 1; padding: 6px 8px; }
.icon-opt.active { outline: 2px solid var(--bs-primary); background: #e7f1ff; }
</style>
