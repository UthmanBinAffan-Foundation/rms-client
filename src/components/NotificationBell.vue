<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import api from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";

// ============================================================================
// Bell ng notifications: low stock, expiry, shift na hindi sarado, transfers.
// Kinukuha bawat 2 minuto, pagpalit ng branch at pagbalik sa tab.
// ============================================================================
defineProps({ light: { type: Boolean, default: false } });
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const items = shared.items;
const open = ref(false);
const root = ref(null);
let timer;

// force = palit ng branch; kung hindi, hindi lalampas sa isang request kada 15 segundo
async function load(force = false) {
  if (!auth.activeBranch) return;
  const key = auth.activeBranch.id;
  if (shared.inflight || (!force && key === shared.branch && Date.now() - shared.at < 15_000)) return;
  shared.inflight = true;
  try {
    const data = (await api.get("/notifications")).data;
    if (key === auth.activeBranch?.id) { items.value = data.items; shared.branch = key; shared.at = Date.now(); }
  } catch { /* tahimik: offline o expired session */ } finally { shared.inflight = false; }
}
function go(n) {
  open.value = false;
  router.push(n.link);
}
const sevClass = { danger: "text-danger", warning: "text-warning-emphasis", info: "text-primary" };
const onDoc = (e) => { if (open.value && root.value && !root.value.contains(e.target)) open.value = false; };
const onVis = () => { if (document.visibilityState === "visible") load(); };

onMounted(() => {
  load();
  timer = setInterval(load, 120_000);
  document.addEventListener("click", onDoc);
  document.addEventListener("visibilitychange", onVis);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  document.removeEventListener("click", onDoc);
  document.removeEventListener("visibilitychange", onVis);
});
watch(() => auth.activeBranch?.id, () => load(true));
watch(() => route.path, () => { open.value = false; load(); });
</script>

<script>
// Iisang state para sa dalawang bell (mobile top bar at desktop header)
const shared = { items: ref([]), at: 0, branch: "", inflight: false };
</script>

<template>
  <div ref="root" class="position-relative">
    <button class="btn btn-sm position-relative" :class="light ? 'btn-outline-light' : 'btn-outline-primary'" :aria-label="`Notifications (${items.length})`" :aria-expanded="open" @click="open = !open">
      <i class="bi" :class="items.length ? 'bi-bell-fill' : 'bi-bell'"></i>
      <span v-if="items.length" class="position-absolute top-0 start-100 translate-middle badge rounded-pill" :class="items.some((n) => n.severity === 'danger') ? 'bg-danger' : 'bg-warning text-dark'" style="font-size: 0.6rem;">{{ items.length }}</span>
    </button>
    <div v-if="open" class="notif-panel card shadow border-0">
      <div class="card-header bg-white small fw-bold d-flex align-items-center">
        <i class="bi bi-bell me-1"></i>Notifications
        <span class="ms-auto fw-normal text-muted">{{ auth.activeBranch?.name }}</span>
      </div>
      <div class="list-group list-group-flush">
        <div v-if="!items.length" class="list-group-item small text-muted text-center py-4"><i class="bi bi-check2-circle d-block fs-4 mb-1 text-success"></i>Walang kailangang asikasuhin.</div>
        <button v-for="n in items" :key="n.key" class="list-group-item list-group-item-action d-flex gap-2 py-2 text-start" @click="go(n)">
          <i class="bi mt-1" :class="[n.icon, sevClass[n.severity]]"></i>
          <span class="min-w-0">
            <span class="d-block small fw-semibold">{{ n.title }}</span>
            <span v-if="n.text" class="d-block small text-muted text-truncate">{{ n.text }}</span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.notif-panel {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  width: min(340px, calc(100vw - 24px));
  max-height: 70vh;
  overflow-y: auto;
  z-index: 1060;
}
@media (max-width: 575.98px) {
  .notif-panel { position: fixed; top: 58px; left: 12px; right: 12px; width: auto; }
}
</style>
