<script setup>
import { ref, watch } from "vue";
import api from "../services/api.js";
import { offline, searchLocal, lookupLocal, listLocal, catalogReady } from "../offline/index.js";
import { iconFor } from "../utils/productIcons.js";
import { imageUrl, showImage, markBroken } from "../utils/productImage.js";

// Search box ng produkto (pangalan, SKU o barcode). Enter sa eksaktong barcode → piliin agad.
// scan=true → ang Enter ay susubok muna ng eksaktong barcode/SKU (hal. barcode scanner), saka ang search
const props = defineProps({
  placeholder: { type: String, default: "Magdagdag ng produkto (pangalan, SKU o barcode)…" },
  scan: { type: Boolean, default: false },
  size: { type: String, default: "sm" },
  // POS: kapag offline, sa lokal na catalog maghahanap
  offlineOk: { type: Boolean, default: false },
});
const emit = defineEmits(["select"]);

const q = ref("");
const results = ref([]);
const open = ref(false);
const active = ref(0);
let timer;

watch(q, (v) => {
  clearTimeout(timer);
  more.value = false;
  if (!v.trim()) { results.value = []; open.value = false; return; }
  timer = setTimeout(async () => {
    results.value = await search(v.trim());
    active.value = 0;
    open.value = true;
  }, 200);
});

const useLocal = () => props.offlineOk && !offline.online;

// Dropdown: ipakita ang listahan ng produkto kahit walang tina-type
const BROWSE_LIMIT = 60;
const more = ref(false);
async function browse() {
  if (open.value && !q.value) { open.value = false; return; }
  let rows = [];
  if (props.offlineOk && (useLocal() || catalogReady())) {
    const all = listLocal({ limit: BROWSE_LIMIT + 1 });
    rows = all.slice(0, BROWSE_LIMIT);
    more.value = all.length > BROWSE_LIMIT;
  } else {
    try {
      const { data } = await api.get("/products", { params: { limit: BROWSE_LIMIT } });
      rows = data.rows;
      more.value = data.total > rows.length;
    } catch { rows = []; }
  }
  results.value = rows;
  active.value = 0;
  open.value = true;
  input.value?.focus();
}
async function search(text) {
  if (useLocal()) return searchLocal(text);
  try {
    return (await api.get("/products", { params: { search: text, limit: 10 } })).data.rows;
  } catch (e) {
    if (props.offlineOk && !e.response) return searchLocal(text);
    return [];
  }
}

const input = ref(null);
defineExpose({ focus: () => input.value?.focus() });

function pick(p, unit = null) {
  emit("select", p, unit);
  q.value = "";
  results.value = [];
  open.value = false;
}
const onBlur = () => setTimeout(() => (open.value = false), 150);
async function onEnter() {
  const code = q.value.trim();
  if (props.scan && code) {
    clearTimeout(timer);
    if (useLocal()) {
      const hit = lookupLocal(code);
      if (hit) return pick(hit.product, hit.unit);
    } else {
      try {
        const { data } = await api.get("/products/lookup", { params: { code } });
        return pick(data.product, data.unit);
      } catch (e) {
        // walang internet → lokal; hindi barcode → gamitin ang resulta ng search
        const hit = props.offlineOk && !e.response ? lookupLocal(code) : null;
        if (hit) return pick(hit.product, hit.unit);
      }
    }
    if (!results.value.length) {
      const rows = await search(code);
      results.value = rows;
      active.value = 0;
      open.value = true;
      if (rows.length === 1) return pick(rows[0]);
      return;
    }
  }
  if (results.value[active.value]) pick(results.value[active.value]);
}
</script>

<template>
  <div class="position-relative">
    <div class="input-group" :class="size === 'lg' ? 'input-group-lg' : 'input-group-sm'">
      <span class="input-group-text"><i class="bi bi-search"></i></span>
      <input
        ref="input" v-model="q" class="form-control" :placeholder="props.placeholder" aria-label="Hanapin ang produkto" autocomplete="off"
        @keydown.down.prevent="active = Math.min(active + 1, results.length - 1)" @keydown.up.prevent="active = Math.max(active - 1, 0)"
        @keydown.enter.prevent="onEnter" @keydown.esc="open = false" @blur="onBlur"
      />
      <button class="btn btn-outline-secondary" type="button" :aria-expanded="open" aria-label="Ipakita ang listahan ng produkto" title="Pumili sa listahan" @mousedown.prevent="browse">
        <i class="bi" :class="open && !q ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
      </button>
    </div>
    <div v-if="open" class="list-group position-absolute w-100 shadow-sm" style="z-index: 1060; max-height: 280px; overflow-y: auto;">
      <div v-if="!results.length" class="list-group-item small text-muted">{{ q ? "Walang tugma." : "Wala pang produkto." }}</div>
      <button
        v-for="(p, i) in results" :key="p._id" type="button" class="list-group-item list-group-item-action small py-1"
        :class="{ active: i === active }" @mousedown.prevent="pick(p)"
      >
        <img v-if="showImage(p)" :src="imageUrl(p.imageId)" alt="" class="pick-photo rounded me-1" loading="lazy" @error="markBroken(p)" />
        <span v-else-if="iconFor(p)" class="me-1" aria-hidden="true">{{ iconFor(p) }}</span><span class="fw-semibold">{{ p.name }}</span>
        <span class="ms-2 opacity-75">{{ p.units.map((u) => u.code).join(" / ") }}</span>
        <span v-if="p.sku" class="ms-2 opacity-75">{{ p.sku }}</span>
      </button>
      <div v-if="more && !q" class="list-group-item small text-muted">Marami pa: i-type ang pangalan para maghanap.</div>
    </div>
  </div>
</template>

<style scoped>
.pick-photo { width: 28px; height: 28px; object-fit: cover; vertical-align: middle; }
</style>
