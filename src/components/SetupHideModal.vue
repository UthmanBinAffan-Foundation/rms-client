<script setup>
import { ref } from "vue";
import { errMsg } from "../services/api.js";
import { useSetupStore } from "../stores/setup.js";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";

// Kumpirmasyon bago itago ang Initial Setup guide (Setup button at wizard).
// Maibabalik sa Gabay (?) → "Ipakita ang Setup guide".
const emit = defineEmits(["close", "hidden"]);
const setup = useSetupStore();
const auth = useAuthStore();
const busy = ref(false);
const err = ref("");

async function hide() {
  busy.value = true;
  err.value = "";
  try {
    await setup.dismiss();
    emit("hidden");
  } catch (e) {
    err.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal title="Itago ang Setup guide?" icon="bi-eye-slash" @close="emit('close')">
    <ul class="small mb-2 ps-3">
      <li v-if="auth.trialSetupDue">Mawawala ang <strong>Setup</strong> button sa ibaba. Dahil naka-<strong>trial</strong> pa, bubukas pa rin ang Setup Wizard kada bukas ng app hanggang <strong>Tapusin ang setup</strong>.</li>
      <li v-else>Mawawala ang <strong>Setup</strong> button sa ibaba at hindi na kusang bubukas ang Setup Wizard.</li>
      <li>Hindi mabubura ang mga nagawa mo na.</li>
      <li>Para ipakita ulit: pindutin ang <i class="bi bi-question-circle"></i> <strong>Gabay</strong> sa itaas, tapos i-on ang <strong>Ipakita ang Setup guide</strong>.</li>
    </ul>
    <div v-if="err" class="alert alert-danger small py-2 mb-0">{{ err }}</div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Kanselahin</button>
      <button class="btn btn-secondary btn-sm" :disabled="busy" @click="hide">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Itago
      </button>
    </template>
  </AppModal>
</template>
