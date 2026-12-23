<script setup>
import { ref } from "vue";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";
import { DRAWER_MODES, hasDrawer, getDrawerMode, setDrawerMode, rawbtAvailable, openDrawer } from "../utils/printer.js";

// "Buksan ang drawer" — lalabas lang kapag naka-ON ang cash drawer sa Settings → Printer.
// Ang ▾ ay para piliin ang paraan sa device na ito (RawBT o USB / System) at may tulong kung hindi bumukas.
const props = defineProps({
  reason: { type: String, default: "" }, // lalabas sa slip (USB / System)
  btnClass: { type: String, default: "btn-outline-secondary" },
});
const auth = useAuthStore();
const mode = ref(getDrawerMode(auth));
const help = ref(false);
const sent = ref(false);

function open() {
  if (sent.value) return; // dobleng pindot → isang utos / slip lang
  mode.value = getDrawerMode(auth);
  sent.value = true;
  setTimeout(() => { sent.value = false; }, 2000);
  openDrawer(auth, { reason: props.reason });
}
function choose(m) {
  mode.value = m;
  setDrawerMode(m);
}
</script>

<template>
  <span v-if="hasDrawer(auth)" class="d-inline-flex">
    <span class="btn-group btn-group-sm">
      <button type="button" class="btn text-nowrap" :class="btnClass" :title="`Buksan ang cash drawer (${DRAWER_MODES[mode]})`" @click="open">
        <i class="bi me-1" :class="sent ? 'bi-check2-circle' : 'bi-inbox'"></i>{{ sent ? "Naipadala" : "Buksan ang drawer" }}
      </button>
      <button type="button" class="btn dropdown-toggle dropdown-toggle-split" :class="btnClass" aria-label="Paraan ng pagbukas ng drawer" @click="help = true"></button>
    </span>
    <Teleport to="body">
      <AppModal v-if="help" title="Cash drawer sa device na ito" icon="bi-inbox" @close="help = false">
        <div v-for="(label, m) in DRAWER_MODES" :key="m" class="form-check mb-1">
          <input :id="`drawerMode${m}`" class="form-check-input" type="radio" name="drawerMode" :checked="mode === m" :disabled="m === 'RAWBT' && !rawbtAvailable()" @change="choose(m)" />
          <label class="form-check-label" :for="`drawerMode${m}`">{{ label }}</label>
          <div v-if="m === 'RAWBT' && !rawbtAvailable()" class="small text-muted">Sa Android lang, at kung hindi pinatay ang RawBT sa device na ito.</div>
        </div>
        <div class="small text-muted mt-3">
          <strong>Hindi bumukas?</strong> Naipapadala lang ng app ang utos; hindi nito alam kung bumukas talaga ang drawer. Tingnan:
          <ul class="ps-3 mb-0">
            <li>Nakasaksak ang kable ng drawer sa <strong>printer</strong>, at hindi naka-lock ang susi.</li>
            <li v-if="mode === 'RAWBT'">Naka-install ang RawBT at nakakapag-print ng resibo mula rito. Kung ayaw pa rin, papalitan sa Admin ang drawer pin (Settings → Printer).</li>
            <template v-else>
              <li>Naka-on ang "Open cash drawer" sa printer settings (Printing preferences) ng computer.</li>
              <li>Pindutin ang Print sa lalabas na window. Dapat may lumabas na maliit na slip.</li>
            </template>
          </ul>
        </div>
        <template #footer><button type="button" class="btn btn-primary btn-sm" @click="help = false">OK</button></template>
      </AppModal>
    </Teleport>
  </span>
</template>
