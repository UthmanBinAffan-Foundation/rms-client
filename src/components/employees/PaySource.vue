<script setup>
import { ref, computed, onMounted } from "vue";
import api from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";

// Saan galing (o napunta) ang pera: cash drawer ng bukas na shift, o owner.
// f = reactive na form ng parent: { source, session, method }
const props = defineProps({
  f: { type: Object, required: true },
  incoming: { type: Boolean, default: false }, // true = bayad ng empleyado (papasok)
});
const auth = useAuthStore();
const shifts = ref([]);
const loaded = ref(false);
onMounted(async () => {
  shifts.value = (await api.get("/cash-sessions/open-list").catch(() => ({ data: [] }))).data;
  props.f.session = (shifts.value.find((s) => s.cashierName === auth.username) || shifts.value[0])?._id || "";
  loaded.value = true;
});
const hint = computed(() => {
  if (props.f.source === "DRAWER") return props.incoming ? "Madadagdag sa dapat na laman ng drawer." : "Mababawas sa dapat na laman ng drawer.";
  if (props.f.source === "OWNER") return "Labas ng drawer, hindi apektado ang bilang ng kaha.";
  return "";
});
</script>

<template>
  <div>
    <div class="form-label small fw-semibold mb-1">{{ incoming ? "Saan napunta ang bayad?" : "Saan galing ang pera?" }} *</div>
    <div class="d-flex flex-wrap gap-2">
      <div class="btn-group btn-group-sm" role="group" aria-label="Drawer o owner">
        <button type="button" class="btn" :class="f.source === 'DRAWER' ? 'btn-dark' : 'btn-outline-dark'" :disabled="!shifts.length" @click="f.source = 'DRAWER'">Cash drawer</button>
        <button type="button" class="btn" :class="f.source === 'OWNER' ? 'btn-dark' : 'btn-outline-dark'" @click="f.source = 'OWNER'">Owner</button>
      </div>
      <select v-if="f.source === 'DRAWER'" v-model="f.session" class="form-select form-select-sm w-auto mw-100" aria-label="Shift">
        <option v-for="s in shifts" :key="s._id" :value="s._id">Shift ni {{ s.cashierName }} · laman {{ pesoC(s.summary?.expectedC) }}</option>
      </select>
      <select v-if="f.source === 'OWNER'" v-model="f.method" class="form-select form-select-sm w-auto mw-100" aria-label="Paraan">
        <option value="CASH">Cash</option><option value="GCASH">GCash</option><option value="BANK_TRANSFER">Bank Transfer</option>
      </select>
    </div>
    <div class="form-text">{{ hint }}<template v-if="loaded && !shifts.length"> Walang bukas na shift sa branch, kaya Owner lang ang mapipili.</template></div>
  </div>
</template>
