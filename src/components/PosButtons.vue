<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import api from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import { offline, listLocal, catalogReady, lookupLocal } from "../offline/index.js";
import { iconFor, NO_ICON } from "../utils/productIcons.js";
import { imageUrl, showImage, markBroken } from "../utils/productImage.js";
import { pesoC } from "../utils/qty.js";

// ============================================================================
// POS: pagpili ng produkto gamit ang mga button (Settings → POS → "Mga button").
// Mga category sa itaas (naka-pili agad ang nasa pinakakaliwa); pindutin ang
// produkto para idagdag sa cart. Galing sa lokal na catalog (gumagana offline);
// kung wala pa ito, sa server. May icon (emoji) bawat produkto.
// Walang search box sa layout na ito, pero gumagana pa rin ang barcode scanner
// (USB/Bluetooth na "keyboard" scanner): binabasa ang mabilis na sunod-sunod na key + Enter.
// ============================================================================
const emit = defineEmits(["select"]);
const auth = useAuthStore();
const CAT_KEY = () => `pos-cats:${auth.tenant?.id || ""}`;

const categories = ref(JSON.parse(localStorage.getItem(CAT_KEY()) || "[]"));
const current = ref(null); // category id o "none"
const products = ref([]);
const loading = ref(false);

async function loadCategories() {
  try {
    const rows = (await api.get("/categories")).data.filter((c) => c.active);
    categories.value = rows.map((c) => ({ _id: c._id, name: c.name }));
    localStorage.setItem(CAT_KEY(), JSON.stringify(categories.value));
  } catch { /* offline → naka-cache na listahan */ }
}

// May produktong walang category? → "Iba pa" sa dulo
const hasUncategorized = ref(false);
const tabs = computed(() => [...categories.value, ...(hasUncategorized.value ? [{ _id: "none", name: "Iba pa" }] : [])]);

async function loadProducts() {
  if (!current.value) { products.value = []; return; }
  if (catalogReady()) {
    hasUncategorized.value = listLocal({ category: "none", limit: 1 }).length > 0;
    products.value = listLocal({ category: current.value });
    return;
  }
  loading.value = true;
  try {
    products.value = (await api.get("/products", { params: { category: current.value, limit: 200 } })).data.rows;
    hasUncategorized.value = (await api.get("/products", { params: { category: "none", limit: 1 } })).data.total > 0;
  } catch { products.value = []; } finally { loading.value = false; }
}

// Default: ang pinakakaliwang category
function ensureCurrent() {
  if (!tabs.value.some((t) => t._id === current.value)) current.value = tabs.value[0]?._id || null;
}
watch(tabs, ensureCurrent);
watch(current, loadProducts);
watch(() => offline.catalogAt, loadProducts); // na-sync ang catalog (bagong produkto/presyo/icon)

// ---- Barcode scanner (keyboard wedge) ----
const scanMsg = ref("");
let buf = "";
let lastKey = 0;
let msgTimer;
const showMsg = (m) => { scanMsg.value = m; clearTimeout(msgTimer); msgTimer = setTimeout(() => { scanMsg.value = ""; }, 3000); };
async function lookupCode(code) {
  let hit = catalogReady() ? lookupLocal(code) : null;
  if (!hit && offline.online) {
    try { hit = (await api.get("/products/lookup", { params: { code } })).data; } catch { hit = null; }
  }
  if (hit?.product) { emit("select", hit.product, hit.unit || null); showMsg(""); }
  else showMsg(`Walang produktong may code na "${code}".`);
}
function onKey(e) {
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (document.querySelector(".modal.show, .modal-backdrop")) return; // may bukas na modal (hal. bayad)
  const now = Date.now();
  if (now - lastKey > 80) buf = ""; // scanner: mabilis; tao: mabagal → bagong buffer
  lastKey = now;
  if (e.key === "Enter") {
    if (buf.length >= 3) { e.preventDefault(); lookupCode(buf); }
    buf = "";
  } else if (e.key.length === 1) buf += e.key;
}
onBeforeUnmount(() => { window.removeEventListener("keydown", onKey); clearTimeout(msgTimer); });

onMounted(async () => {
  window.addEventListener("keydown", onKey);
  ensureCurrent();
  await loadCategories();
  ensureCurrent();
  if (catalogReady()) hasUncategorized.value = listLocal({ category: "none", limit: 1 }).length > 0;
  ensureCurrent();
  loadProducts();
});

const priceOf = (p) => {
  const u = p.units.find((x) => x.sell && x.code === p.baseUnit.code) || p.units.find((x) => x.sell);
  return u ? `${pesoC(u.priceC)} / ${u.code}` : "";
};
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const currentName = computed(() => tabs.value.find((t) => t._id === current.value)?.name || "");
const iconOf = (p) => iconFor(p, current.value === "none" ? "" : currentName.value);
// sinadyang walang icon (at walang litrato) → pangalan at presyo lang
const noIcon = (p) => p.icon === NO_ICON && !showImage(p);
</script>

<template>
  <div class="pos-buttons">
    <div class="cat-tabs d-flex gap-2 overflow-auto pb-2" role="tablist" aria-label="Mga category">
      <button v-for="c in tabs" :key="c._id" type="button" role="tab" :aria-selected="current === c._id"
        class="btn btn-sm text-nowrap cat-btn" :class="current === c._id ? 'btn-primary' : 'btn-outline-secondary'" @click="current = c._id">
        {{ c.name }}
      </button>
      <span v-if="!tabs.length" class="small text-muted">Wala pang category. Gumawa sa Products → Categories.</span>
    </div>

    <div v-if="scanMsg" class="alert alert-warning py-1 px-2 small mb-2" role="status">{{ scanMsg }}</div>
    <div class="grid-wrap">
      <div v-if="loading" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></div>
      <div v-else-if="!products.length && tabs.length" class="text-center text-muted small py-4">Walang produkto sa category na ito.</div>
      <div v-else class="prod-grid">
        <button v-for="p in products" :key="p._id" type="button" class="prod-btn" :class="{ 'no-icon': noIcon(p) }" :title="p.name" @click="emit('select', p)">
          <span v-if="!noIcon(p)" class="prod-img" :style="{ background: `hsl(${hue(p.name)} 55% ${iconOf(p) ? 93 : 88}%)`, color: `hsl(${hue(p.name)} 45% 30%)` }">
            <img v-if="showImage(p)" :src="imageUrl(p.imageId)" alt="" class="prod-photo" loading="lazy" @error="markBroken(p)" />
            <span v-else-if="iconOf(p)" class="prod-emoji" aria-hidden="true">{{ iconOf(p) }}</span>
            <span v-else class="prod-initials" aria-hidden="true">{{ initials(p.name) }}</span>
          </span>
          <span class="prod-name">{{ p.name }}<template v-if="p.variantLabel"> {{ p.variantLabel }}</template></span>
          <span class="prod-price">{{ priceOf(p) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cat-btn { border-radius: 999px; }
.grid-wrap { max-height: 46vh; overflow-y: auto; padding: 2px 2px 6px; }
.prod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 10px; }
/* "3D" na button: may anino at makapal na gilid sa ilalim; lumulubog kapag pinindot */
.prod-btn {
  display: flex; flex-direction: column; align-items: stretch; text-align: left; gap: 4px;
  padding: 6px; border: 1px solid #dee2e6; border-bottom: 4px solid #c4cbd3; border-radius: 12px;
  background: linear-gradient(#fff, #f6f7f9); box-shadow: 0 3px 6px rgba(0, 0, 0, 0.08);
  transition: transform 0.06s, box-shadow 0.06s, border-bottom-width 0.06s; cursor: pointer; min-width: 0;
}
.prod-btn:hover { border-color: #b6d4fe; border-bottom-color: #8bb9fe; }
.prod-btn:active { transform: translateY(3px); border-bottom-width: 1px; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1); }
.prod-btn:focus-visible { outline: 3px solid #86b7fe; outline-offset: 1px; }
.prod-btn.no-icon { justify-content: center; min-height: 72px; }
.prod-btn.no-icon .prod-name { font-size: 0.9rem; min-height: 0; -webkit-line-clamp: 3; line-clamp: 3; }
.prod-img { display: flex; align-items: center; justify-content: center; aspect-ratio: 1 / 1; border-radius: 8px; overflow: hidden; background: #f1f3f5; }
.prod-emoji { font-size: 2.6rem; line-height: 1; }
.prod-photo { width: 100%; height: 100%; object-fit: cover; background: #fff; }
.prod-initials { font-weight: 700; font-size: 1.4rem; letter-spacing: 1px; }
.prod-name { font-size: 0.8rem; font-weight: 600; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 2.3em; }
.prod-price { font-size: 0.75rem; color: #198754; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
