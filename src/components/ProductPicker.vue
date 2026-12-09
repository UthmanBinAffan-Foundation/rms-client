<script setup>
import { ref, watch } from "vue";
import api from "../services/api.js";

// Search box ng produkto (pangalan, SKU o barcode). Enter sa eksaktong barcode → piliin agad.
// scan=true → ang Enter ay susubok muna ng eksaktong barcode/SKU (hal. barcode scanner), saka ang search
const props = defineProps({
  placeholder: { type: String, default: "Magdagdag ng produkto (pangalan, SKU o barcode)…" },
  scan: { type: Boolean, default: false },
  size: { type: String, default: "sm" },
});
const emit = defineEmits(["select"]);

const q = ref("");
const results = ref([]);
const open = ref(false);
const active = ref(0);
let timer;

watch(q, (v) => {
  clearTimeout(timer);
  if (!v.trim()) { results.value = []; open.value = false; return; }
  timer = setTimeout(async () => {
    const { data } = await api.get("/products", { params: { search: v.trim(), limit: 10 } });
    results.value = data.rows;
    active.value = 0;
    open.value = true;
  }, 200);
});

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
    try {
      const { data } = await api.get("/products/lookup", { params: { code } });
      return pick(data.product, data.unit);
    } catch {
      // hindi barcode → gamitin ang resulta ng search
    }
    if (!results.value.length) {
      const { data } = await api.get("/products", { params: { search: code, limit: 10 } });
      results.value = data.rows;
      active.value = 0;
      open.value = true;
      if (data.rows.length === 1) return pick(data.rows[0]);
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
    </div>
    <div v-if="open" class="list-group position-absolute w-100 shadow-sm" style="z-index: 1060; max-height: 280px; overflow-y: auto;">
      <div v-if="!results.length" class="list-group-item small text-muted">Walang tugma.</div>
      <button
        v-for="(p, i) in results" :key="p._id" type="button" class="list-group-item list-group-item-action small py-1"
        :class="{ active: i === active }" @mousedown.prevent="pick(p)"
      >
        <span class="fw-semibold">{{ p.name }}</span>
        <span class="ms-2 opacity-75">{{ p.units.map((u) => u.code).join(" / ") }}</span>
        <span v-if="p.sku" class="ms-2 opacity-75">{{ p.sku }}</span>
      </button>
    </div>
  </div>
</template>
