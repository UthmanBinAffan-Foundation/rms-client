<script setup>
import { ref, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { useSetupStore } from "../stores/setup.js";
import { GUIDE, FAQ } from "../guide/content.js";
import { businessTypeLabel } from "../utils/labels.js";

// In-app guide: gabay para sa page na bukas, tips ayon sa uri ng negosyo, FAQ,
// at (ADMIN) ang pagbukas ulit ng Setup Wizard.
// topic: gabay na bubuksan agad (hal. "import-excel" mula sa Import window); blangko = ang page na bukas
const props = defineProps({ open: { type: Boolean, default: false }, topic: { type: String, default: "" } });
const emit = defineEmits(["close"]);
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const setup = useSetupStore();

const pageKey = computed(() => (GUIDE[route.name] ? route.name : route.meta.menu) || "dashboard");
const browse = ref("");
watch(() => [props.open, route.fullPath, props.topic], () => { browse.value = GUIDE[props.topic] ? props.topic : ""; });
const key = computed(() => browse.value || pageKey.value);
const g = computed(() => GUIDE[key.value] || GUIDE.dashboard);
const types = computed(() => auth.tenant?.enabledBusinessTypes || []);
const typeTips = computed(() => types.value.flatMap((t) => (g.value.byType?.[t] || []).map((tip) => ({ t, tip }))));
// Mga gabay na makikita ng user (cashier: hindi ang admin-only)
const available = computed(() => Object.entries(GUIDE).filter(([, v]) => v.roles === "all" || auth.isAdmin));
const canSetup = computed(() => auth.can("settings.manage"));
const busy = ref(false);

watch(() => props.open, (o) => { if (o && canSetup.value) setup.load().catch(() => {}); });

// On/off ng Setup guide (Setup button + kusang pagbukas ng wizard)
const toggleErr = ref("");
async function toggleSetup(on) {
  busy.value = true;
  toggleErr.value = "";
  try {
    if (on) await setup.reopen();
    else await setup.dismiss();
  } catch (e) {
    toggleErr.value = e?.response?.data?.message || "Hindi nabago. Subukan ulit.";
  } finally {
    busy.value = false;
  }
}

async function openWizard() {
  busy.value = true;
  try {
    if (!setup.active) await setup.reopen();
    emit("close");
    router.push("/setup");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="guide-backdrop" @click="emit('close')"></div>
    <aside class="guide-panel shadow-lg" :class="{ open }" role="dialog" aria-label="Gabay" :aria-hidden="!open" @keydown.esc="emit('close')">
      <div class="d-flex align-items-center px-3 py-2 border-bottom bg-primary text-white">
        <i class="bi bi-question-circle me-2"></i><strong>Gabay</strong>
        <button class="btn btn-sm btn-outline-light ms-auto" aria-label="Isara ang gabay" @click="emit('close')"><i class="bi bi-x-lg"></i></button>
      </div>
      <div v-if="open" class="p-3 overflow-auto flex-grow-1">
        <!-- Setup Wizard (ADMIN) -->
        <div v-if="canSetup" class="card border-0 bg-primary-subtle rounded-3 mb-3"><div class="card-body p-2 small">
          <div class="d-flex align-items-center gap-2">
            <i class="bi bi-magic fs-5 text-primary"></i>
            <div class="flex-grow-1">
              <div class="fw-semibold">Setup Wizard</div>
              <div v-if="setup.status" class="text-muted">
                {{ setup.active ? `${setup.progress.done} sa ${setup.progress.total} na hakbang` : setup.status.completedAt ? "Tapos na ang setup" : "Nakatago" }}
              </div>
            </div>
            <button class="btn btn-primary btn-sm" :disabled="busy" @click="openWizard">{{ setup.active ? "Ituloy" : "Buksan ulit" }}</button>
          </div>
          <div v-if="setup.status" class="form-check form-switch mt-2 mb-0">
            <input id="setupShow" class="form-check-input" type="checkbox" role="switch" :checked="setup.active" :disabled="busy" @change="toggleSetup($event.target.checked)" />
            <label class="form-check-label" for="setupShow">Ipakita ang Setup guide</label>
            <div v-if="auth.trialSetupDue" class="text-muted">Ang Setup button sa ibaba ng screen. Habang trial at hindi pa tapos ang setup, kusang bubukas ang wizard kada bukas ng app.</div>
            <div v-else class="text-muted">Ang Setup button sa ibaba ng screen at ang kusang pagbukas ng wizard.</div>
          </div>
          <div v-if="toggleErr" class="text-danger mt-1">{{ toggleErr }}</div>
        </div></div>

        <label class="form-label small text-muted mb-1" for="guidePick">Gabay para sa</label>
        <select id="guidePick" v-model="browse" class="form-select form-select-sm mb-3">
          <option value="">Ang page na ito ({{ GUIDE[pageKey]?.title || "Dashboard" }})</option>
          <option v-for="[k, v] in available" :key="k" :value="k">{{ v.title }}</option>
        </select>

        <h6 class="fw-bold mb-1">{{ g.title }}</h6>
        <p class="small text-muted">{{ g.intro }}</p>
        <div v-if="g.roles === 'admin' && !auth.isAdmin" class="alert alert-warning small py-2">Para sa Admin ang page na ito.</div>

        <div class="small fw-semibold mb-1"><i class="bi bi-list-ol me-1"></i>Paano</div>
        <ol class="small ps-3">
          <li v-for="s in g.steps" :key="s" class="mb-1">{{ s }}</li>
        </ol>

        <template v-if="g.columns">
          <div class="small fw-semibold mb-1"><i class="bi bi-table me-1"></i>Mga column</div>
          <table class="table table-sm small mb-3">
            <thead><tr><th>Column</th><th>Ibig sabihin</th><th>Halimbawa</th></tr></thead>
            <tbody>
              <tr v-for="[c, d, ex] in g.columns" :key="c"><td><code>{{ c }}</code></td><td>{{ d }}</td><td class="text-nowrap">{{ ex }}</td></tr>
            </tbody>
          </table>
        </template>

        <template v-if="typeTips.length">
          <div class="small fw-semibold mb-1"><i class="bi bi-shop me-1"></i>Para sa negosyo mo</div>
          <ul class="small ps-3">
            <li v-for="x in typeTips" :key="x.tip" class="mb-1"><span class="badge text-bg-light border me-1">{{ businessTypeLabel(x.t) }}</span>{{ x.tip }}</li>
          </ul>
        </template>

        <template v-if="g.tips?.length">
          <div class="small fw-semibold mb-1"><i class="bi bi-lightbulb me-1"></i>Tips</div>
          <ul class="small ps-3">
            <li v-for="t in g.tips" :key="t" class="mb-1">{{ t }}</li>
          </ul>
        </template>

        <div class="small fw-semibold mb-1 mt-3"><i class="bi bi-chat-square-text me-1"></i>Madalas itanong</div>
        <details v-for="f in FAQ" :key="f.q" class="small mb-2">
          <summary class="fw-semibold">{{ f.q }}</summary>
          <div class="text-muted mt-1">{{ f.a }}</div>
        </details>
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
.guide-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.3); z-index: 1044; }
.guide-panel { position: fixed; top: 0; right: 0; height: 100%; width: min(380px, 92vw); background: var(--bs-body-bg); z-index: 1045; display: flex; flex-direction: column; transform: translateX(100%); transition: transform 0.25s ease; visibility: hidden; }
.guide-panel.open { transform: translateX(0); visibility: visible; }
summary { cursor: pointer; }
</style>
