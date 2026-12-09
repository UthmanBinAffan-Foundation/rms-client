<script setup>
import { ref, computed } from "vue";
import { pesoC } from "../utils/qty.js";

// Bar chart ng net sales kada araw (isang serye → isang kulay, walang legend; ang title ang nagpapangalan).
// Manipis na bar, 4px na bilog sa dulo, nakaangkla sa baseline, label sa pinakabago lang, tooltip sa hover.
const props = defineProps({ days: { type: Array, required: true } }); // [{ day, netC, count }]
const hover = ref(-1);
const max = computed(() => Math.max(1, ...props.days.map((d) => d.netC)));
const short = (d) => new Date(`${d}T12:00:00+08:00`).toLocaleDateString("en-PH", { weekday: "short", timeZone: "Asia/Manila" });
const compact = (c) => {
  const p = c / 100;
  return p >= 1000 ? `₱${(p / 1000).toFixed(p >= 10000 ? 0 : 1)}k` : `₱${Math.round(p)}`;
};
</script>

<template>
  <div class="daily-bars" @mouseleave="hover = -1">
    <div class="plot">
      <div v-for="(d, i) in days" :key="d.day" class="col" @mouseenter="hover = i" @focus="hover = i" @blur="hover = -1" tabindex="0" :aria-label="`${d.day}: ${pesoC(d.netC)}, ${d.count} benta`">
        <div v-if="i === days.length - 1 && hover === -1" class="val">{{ compact(d.netC) }}</div>
        <div class="bar" :class="{ dim: hover !== -1 && hover !== i }" :style="{ height: `${(d.netC / max) * 100}%` }"></div>
        <div v-if="hover === i" class="tip shadow-sm">
          <div class="fw-semibold">{{ d.day }}</div>
          <div>{{ pesoC(d.netC) }}</div>
          <div class="text-muted">{{ d.count }} benta</div>
        </div>
      </div>
    </div>
    <div class="axis">
      <span v-for="(d, i) in days" :key="d.day" :class="{ 'fw-semibold text-body': i === days.length - 1 }">{{ i === days.length - 1 ? "Ngayon" : short(d.day) }}</span>
    </div>
  </div>
</template>

<style scoped>
.daily-bars { width: 100%; }
.plot { display: flex; align-items: flex-end; gap: 2px; height: 140px; border-bottom: 1px solid var(--bs-border-color); padding-top: 18px; }
.col { position: relative; flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; outline: none; }
.bar { width: 60%; max-width: 28px; min-height: 2px; background: var(--bs-primary); border-radius: 4px 4px 0 0; transition: opacity 0.15s; }
.bar.dim { opacity: 0.45; }
.val { font-size: 11px; color: var(--bs-body-color); margin-bottom: 2px; white-space: nowrap; }
.tip { position: absolute; bottom: calc(100% - 10px); left: 50%; transform: translateX(-50%); background: var(--bs-body-bg); border: 1px solid var(--bs-border-color); border-radius: 6px; padding: 4px 8px; font-size: 12px; white-space: nowrap; z-index: 5; pointer-events: none; }
.axis { display: flex; gap: 2px; font-size: 11px; color: var(--bs-secondary-color); }
.axis span { flex: 1; text-align: center; }
</style>
