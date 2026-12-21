<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import AppModal from "./AppModal.vue";
import ProductPicker from "./ProductPicker.vue";
import { barcodeSvg } from "../utils/barcode.js";
import { qrSvg } from "../utils/qrcode.js";
import { useAuthStore } from "../stores/auth.js";
import { printElement } from "../utils/print.js";
import { pesoC } from "../utils/qty.js";

// ============================================================================
// Pag-print ng label ng produkto (icon sa bawat hilera ng Products & Pricing; puwedeng magsama ng iba kung naka-ON sa Settings). Isang hilera = isang code (base unit o
// mas malaking unit), may bilang ng kopya. Barcode (pahaba) o QR code (parisukat):
// iisa ang laman, kaya pareho silang nababasa sa POS. Sticker sa A4 o label
// printer (isang label kada "pahina").
// ============================================================================
const props = defineProps({ products: { type: Array, default: () => [] } });
const emit = defineEmits(["close", "printed"]);

const LAYOUTS = {
  A4_3X10: { label: "A4 sticker: 3 × 10 (70 × 29.7 mm, 30 bawat sheet)", page: "A4", w: 70, h: 29.7, cols: 3, perPage: 30 },
  A4_3X8: { label: "A4 sticker: 3 × 8 (70 × 37 mm, 24 bawat sheet)", page: "A4", w: 70, h: 37, cols: 3, perPage: 24 },
  T40X30: { label: "Label printer: 40 × 30 mm", page: "40mm 30mm", w: 40, h: 30, cols: 1, perPage: 1 },
  T50X25: { label: "Label printer: 50 × 25 mm", page: "50mm 25mm", w: 50, h: 25, cols: 1, perPage: 1 },
};
const auth = useAuthStore();
// Natatandaan sa device ang huling ginamit: sa susunod, Qty at I-print na lang.
//   def = default na code sa Settings noong na-save; kapag binago ng Admin ang default, iyon ang masusunod
const SAVE_KEY = "label-opts";
const defCode = auth.settings.codeType === "QR" ? "QR" : "BARCODE";
const readSaved = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch { return null; } };
const saved = readSaved();
const oldLayout = localStorage.getItem("label-layout"); // dating key (papel lang)
const opts = reactive({
  layout: [saved?.layout, oldLayout].find((k) => Object.hasOwn(LAYOUTS, k || "")) || "A4_3X10",
  codeType: saved && saved.def === defCode && ["QR", "BARCODE"].includes(saved.codeType) ? saved.codeType : defCode,
  showName: saved?.showName ?? true,
  showPrice: saved?.showPrice ?? true,
});
const multi = computed(() => !!auth.settings.labelMultiProduct); // Settings → puwedeng magsama ng ibang produkto
const showOpts = ref(!saved); // nakatiklop kapag may na-save na
function saveOpts() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...opts, def: defCode })); } catch { /* ok */ }
}
const summary = computed(() => [
  opts.codeType === "QR" ? "QR code" : "Barcode", LAYOUTS[opts.layout].label,
  opts.showName && opts.showPrice ? "may pangalan at presyo" : opts.showName ? "may pangalan" : opts.showPrice ? "may presyo" : "code lang",
].join(" · "));

const rows = ref([]); // { key, name, unit, code, priceC, qty }
const missing = ref([]); // mga produktong walang barcode

// Lahat ng barcode ng produkto: base unit (unit barcode, tapos "Iba pang barcode") at mas malalaking unit
function addProduct(p) {
  const found = [];
  for (const u of p.units || []) {
    if (!u.sell) continue;
    const isBase = u.code === p.baseUnit?.code;
    const code = u.barcode || (isBase ? p.barcodes?.[0] : "");
    if (code) found.push({ key: `${p._id}:${u.code}`, name: p.name, unit: u.label || u.code, code, priceC: u.priceC, qty: found.length ? 0 : 1 }); // sako/case: 0 muna
  }
  if (!found.length) {
    if (!missing.value.includes(p.name)) missing.value.push(p.name);
    return;
  }
  for (const r of found) if (!rows.value.some((x) => x.key === r.key)) rows.value.push(r);
}
props.products.forEach(addProduct);
const title = computed(() => `I-print ang barcode / QR — ${props.products.length === 1 ? props.products[0].name : `${props.products.length} produkto`}`);
// Qty agad ang naka-focus (naka-select para palitan na lang)
onMounted(() => setTimeout(() => document.querySelector(".bl-qty")?.select(), 100));

const total = computed(() => rows.value.reduce((s, r) => s + Math.max(0, Math.floor(Number(r.qty) || 0)), 0));
const L = computed(() => LAYOUTS[opts.layout]);
const MAX_LABELS = 600;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isQr = computed(() => opts.codeType === "QR");
const codeSvg = (code) => (isQr.value ? qrSvg(code) : barcodeSvg(code, { height: 40 }));
function labelHtml(r) {
  const bc = codeSvg(r.code);
  if (!bc) return "";
  const name = opts.showName ? `<div class="bl-name">${esc(r.name)}${r.unit ? ` <span class="bl-unit">(${esc(r.unit)})</span>` : ""}</div>` : "";
  const price = opts.showPrice ? `<div class="bl-price">${esc(pesoC(r.priceC))}</div>` : "";
  // QR: parisukat sa kaliwa, pangalan/code/presyo sa kanan
  if (isQr.value) return `<div class="bl-label bl-qr"><div class="bl-qrbox">${bc.svg}</div><div class="bl-side">${name}<div class="bl-text">${esc(bc.text)}</div>${price}</div></div>`;
  return `<div class="bl-label">${name}<div class="bl-bars">${bc.svg}</div><div class="bl-text">${esc(bc.text)}</div>${price}</div>`;
}
const badCodes = computed(() => rows.value.filter((r) => !codeSvg(r.code)).map((r) => r.code));

// Buong HTML (may sariling <style>) — iisa para sa preview at sa print
function sheetHtml(limit = Infinity) {
  const l = L.value;
  const labels = [];
  for (const r of rows.value) {
    const n = Math.min(Math.max(0, Math.floor(Number(r.qty) || 0)), MAX_LABELS);
    for (let i = 0; i < n && labels.length < limit; i++) labels.push(labelHtml(r));
  }
  const qr = Math.min(l.h - 3, l.w / 2).toFixed(1); // hanggang kalahati ng lapad, para kasya ang pangalan
  const css = `
    .bl-sheet { font-family: Arial, Helvetica, sans-serif; color: #000; }
    .bl-page { display: grid; grid-template-columns: repeat(${l.cols}, ${l.w}mm); grid-auto-rows: ${l.h}mm; ${l.cols > 1 ? "width: 210mm; justify-content: center;" : ""} break-after: page; page-break-after: always; }
    .bl-page:last-child { break-after: auto; page-break-after: auto; }
    .bl-label { box-sizing: border-box; width: ${l.w}mm; height: ${l.h}mm; padding: 1.5mm 3mm; overflow: hidden;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .bl-name { font-size: ${l.h < 28 ? 6.5 : 7.5}pt; font-weight: 700; line-height: 1.1; max-height: 2.2em; overflow: hidden; width: 100%; }
    .bl-unit { font-weight: 400; }
    .bl-bars { width: 100%; height: ${Math.max(8, l.h * 0.38).toFixed(1)}mm; margin-top: 0.6mm; }
    .bl-bars svg { width: 100%; height: 100%; display: block; }
    .bl-text { font-size: 7pt; letter-spacing: 0.5px; line-height: 1.1; }
    .bl-price { font-size: ${l.h < 28 ? 9 : 10.5}pt; font-weight: 700; line-height: 1.1; }
    .bl-label.bl-qr { flex-direction: row; justify-content: flex-start; gap: 1.5mm; padding: 1.5mm 2mm; text-align: left; }
    .bl-qrbox { flex: 0 0 ${qr}mm; width: ${qr}mm; height: ${qr}mm; }
    .bl-qrbox svg { width: 100%; height: 100%; display: block; }
    .bl-side { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 0.6mm; }
    .bl-qr .bl-name { overflow-wrap: anywhere; max-height: 4.4em; }
    .bl-qr .bl-text { font-size: 6pt; word-break: break-all; }`;
  const pages = [];
  for (let i = 0; i < labels.length; i += l.perPage) pages.push(`<div class="bl-page">${labels.slice(i, i + l.perPage).join("")}</div>`);
  return `<div class="bl-sheet"><style>${css}</style>${pages.join("")}</div>`;
}
const previewHtml = computed(() => sheetHtml(L.value.perPage > 1 ? L.value.perPage : 6));

const err = ref("");
function print() {
  err.value = "";
  if (!total.value) { err.value = "Walang label na ipi-print. Ilagay ang Qty."; return; }
  if (total.value > MAX_LABELS) { err.value = `Hanggang ${MAX_LABELS} na label bawat print.`; return; }
  saveOpts();
  const el = document.createElement("div");
  el.innerHTML = sheetHtml();
  printElement(el.firstElementChild, L.value.page, { margin: "0" });
  emit("printed");
}
</script>

<template>
  <AppModal :title="title" icon="bi-upc" size="modal-xl" @close="emit('close')">
    <div class="row g-3">
      <div class="col-lg-6">
        <div v-if="missing.length" class="alert alert-warning py-2 small mb-2">
          <strong>Walang barcode:</strong> {{ missing.join(", ") }}. I-edit ang produkto at pindutin ang <i class="bi bi-magic"></i> sa tabi ng barcode.
          <button type="button" class="btn btn-link btn-sm p-0 ms-1" @click="missing = []">Isara</button>
        </div>
        <div v-if="rows.length" class="table-responsive" style="max-height: 46vh;">
          <table class="table table-sm align-middle mb-0">
            <thead class="small text-muted"><tr><th>Produkto</th><th>Code</th><th style="width: 90px;">Qty</th><th></th></tr></thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="r.key">
                <td class="small"><div class="fw-semibold">{{ r.name }}</div><div class="text-muted">{{ r.unit }} · {{ pesoC(r.priceC) }}</div></td>
                <td class="small font-monospace">{{ r.code }}</td>
                <td><input v-model="r.qty" type="number" min="0" max="600" step="1" class="form-control form-control-sm bl-qty" inputmode="numeric" :aria-label="`Ilang label ng ${r.name} (${r.unit})`" @keyup.enter="print" /></td>
                <td><button v-if="multi || rows.length > 1" type="button" class="btn btn-sm btn-link text-danger p-0" :aria-label="`Alisin ang ${r.name}`" @click="rows.splice(i, 1)"><i class="bi bi-x-lg"></i></button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="badCodes.length" class="small text-danger mt-1">Hindi maiprint ang {{ isQr ? "QR code" : "barcode" }} na ito: {{ badCodes.join(", ") }}</div>
        <template v-if="multi">
          <div class="small text-muted mt-3 mb-1">Magsama ng ibang produkto sa parehong print (optional)</div>
          <ProductPicker placeholder="Pangalan o barcode…" scan @select="(p) => addProduct(p)" />
        </template>
      </div>

      <div class="col-lg-6">
        <div v-if="!showOpts" class="d-flex align-items-start gap-2 small border rounded-3 bg-light px-2 py-1">
          <div class="flex-grow-1"><div class="text-muted">Gaya ng huling print</div><div class="fw-semibold">{{ summary }}</div></div>
          <button type="button" class="btn btn-sm btn-link p-0" @click="showOpts = true">Baguhin</button>
        </div>
        <div v-show="showOpts">
        <div class="small fw-semibold mb-1">Uri ng code</div>
        <div class="btn-group btn-group-sm mb-2" role="group" aria-label="Uri ng code">
          <button type="button" class="btn" :class="!isQr ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="!isQr" @click="opts.codeType = 'BARCODE'"><i class="bi bi-upc me-1"></i>Barcode</button>
          <button type="button" class="btn" :class="isQr ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="isQr" @click="opts.codeType = 'QR'"><i class="bi bi-qr-code me-1"></i>QR code</button>
        </div>
        <div v-if="isQr" class="small text-muted mb-2">Ang QR ay nababasa ng camera ng phone o ng 2D scanner. Kung laser scanner ang gamit sa POS, Barcode ang piliin.</div>
        <label class="form-label small fw-semibold d-block" for="blLayout">Papel</label>
        <select id="blLayout" v-model="opts.layout" class="form-select form-select-sm">
          <option v-for="(l, k) in LAYOUTS" :key="k" :value="k">{{ l.label }}</option>
        </select>
        <div class="d-flex gap-3 mt-2 small">
          <div class="form-check"><input id="blName" v-model="opts.showName" class="form-check-input" type="checkbox" /><label class="form-check-label" for="blName">Pangalan</label></div>
          <div class="form-check"><input id="blPrice" v-model="opts.showPrice" class="form-check-input" type="checkbox" /><label class="form-check-label" for="blPrice">Presyo</label></div>
        </div>
        <div class="small text-muted mt-2">
          Sa unang print: piliin ang tamang printer at papel, <strong>Scale 100%</strong> (hindi "Fit to page"), at walang header/footer. Karaniwang natatandaan ito ng Chrome, at natatandaan ng app ang mga pinili mo rito.
        </div>
        </div>
        <div class="fw-semibold small mt-3 mb-1">Preview <span class="text-muted fw-normal">({{ L.perPage > 1 ? "unang sheet" : "unang 6 na label" }})</span></div>
        <div class="bl-preview border rounded-3 bg-white">
          <div class="bl-preview-inner" :class="{ sheet: L.perPage > 1 }" v-html="previewHtml"></div>
        </div>
      </div>
    </div>

    <template #footer>
      <div v-if="err" class="text-danger small me-auto">{{ err }}</div>
      <span class="small text-muted me-2">{{ total }} na label</span>
      <button type="button" class="btn btn-secondary" @click="emit('close')">Isara</button>
      <button type="button" class="btn btn-primary" :disabled="!total" @click="print"><i class="bi bi-printer me-1"></i>I-print</button>
    </template>
  </AppModal>
</template>

<style scoped>
.bl-preview { max-height: 46vh; overflow: auto; padding: 8px; }
/* A4: paliitin para kasya ang buong lapad ng sheet sa preview */
.bl-preview-inner.sheet { zoom: 0.55; }
.bl-preview-inner:not(.sheet) :deep(.bl-page) { display: inline-grid; margin: 4px; outline: 1px dashed #ccc; }
.bl-preview-inner.sheet :deep(.bl-label) { outline: 1px dashed #ddd; outline-offset: -1px; }
</style>
