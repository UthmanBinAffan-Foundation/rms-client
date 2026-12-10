<script setup>
import { ref, computed } from "vue";
import AppModal from "./AppModal.vue";
import { offline, flushQueue, syncCatalog, retryFailed, dismissFailed } from "../offline/index.js";
import { pesoC } from "../utils/qty.js";

// Indicator: Offline / may naghihintay na benta / may tinanggihan. Click → listahan.
defineProps({ light: { type: Boolean, default: false } });
const open = ref(false);
const show = computed(() => !offline.online || offline.pending || offline.failed);
const label = computed(() => {
  if (!offline.online) return offline.pending ? `Offline · ${offline.pending}` : "Offline";
  if (offline.syncing) return "Nagsi-sync…";
  if (offline.failed) return `${offline.failed} may problema`;
  return `${offline.pending} naghihintay`;
});
const cls = computed(() => (!offline.online || offline.failed ? "btn-danger" : "btn-warning"));
const fmt = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" });
async function syncNow() {
  await flushQueue();
  syncCatalog();
}
const STATUS = { PENDING: ["Naghihintay", "text-bg-warning"], SYNCED: ["Naipadala", "text-bg-success"], FAILED: ["Tinanggihan", "text-bg-danger"] };
const FLAG = { PRICE_CHANGED: "nagbago ang presyo", DISCOUNT_OVER_LIMIT: "lampas sa discount limit", AFTER_CLOSE: "sarado na ang shift", NEGATIVE_STOCK: "kulang ang stock" };
</script>

<template>
  <button v-if="show" class="btn btn-sm" :class="cls" :aria-label="`Offline status: ${label}`" @click="open = true">
    <i class="bi" :class="offline.online ? 'bi-cloud-arrow-up' : 'bi-wifi-off'"></i>
    <span class="ms-1 small d-none d-sm-inline">{{ label }}</span>
  </button>

  <AppModal v-if="open" title="Offline na benta" icon="bi-cloud-arrow-up" size="modal-lg" @close="open = false">
    <div class="d-flex flex-wrap gap-2 small mb-2">
      <span class="badge" :class="offline.online ? 'text-bg-success' : 'text-bg-danger'">{{ offline.online ? "May internet" : "Offline" }}</span>
      <span class="text-muted">Listahan ng produkto: {{ offline.catalogAt ? fmt(offline.catalogAt) : "wala pa" }}</span>
    </div>
    <div v-if="offline.lastError" class="alert alert-warning small py-2">{{ offline.lastError }}</div>
    <p class="small text-muted">Ang mga bentang ginawa habang offline ay naka-save sa device na ito at kusang ipinapadala pagbalik ng internet. Huwag i-clear ang browser data hangga't may naghihintay.</p>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead><tr><th>Resibo</th><th>Oras</th><th class="text-end">Total</th><th>Status</th><th></th></tr></thead>
        <tbody>
          <tr v-if="!offline.items.length"><td colspan="5" class="text-center text-muted py-3">Walang offline na benta.</td></tr>
          <tr v-for="it in offline.items" :key="it.key">
            <td class="fw-semibold">{{ it.sale?.saleNo }}<div v-if="it.saleNo" class="fw-normal text-muted">→ {{ it.saleNo }}</div></td>
            <td class="text-nowrap">{{ fmt(it.createdAt) }}</td>
            <td class="text-end">{{ pesoC(it.sale?.totalC) }}</td>
            <td>
              <span class="badge" :class="STATUS[it.status][1]">{{ STATUS[it.status][0] }}</span>
              <div v-if="it.flags?.length" class="text-warning-emphasis">{{ it.flags.map((f) => FLAG[f] || f).join(", ") }}</div>
              <div v-if="it.error" class="text-danger">{{ it.error }}</div>
            </td>
            <td class="text-end text-nowrap">
              <template v-if="it.status === 'FAILED'">
                <button class="btn btn-sm btn-link p-0 me-2" @click="retryFailed(it.key)">Subukan ulit</button>
                <button class="btn btn-sm btn-link text-danger p-0" @click="confirm('Alisin ang bentang ito sa listahan? Hindi na ito maipapadala; itala ito nang manual kung kailangan.') && dismissFailed(it.key)">Alisin</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #footer>
      <button class="btn btn-secondary btn-sm" @click="open = false">Isara</button>
      <button class="btn btn-primary btn-sm" :disabled="offline.syncing || !offline.online" @click="syncNow"><span v-if="offline.syncing" class="spinner-border spinner-border-sm me-1"></span>I-sync ngayon</button>
    </template>
  </AppModal>
</template>
