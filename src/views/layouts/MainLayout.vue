<script>
// Kada bukas ng app (hindi kada render ng layout): naipakita na ba ang wizard sa pag-load na ito?
let shownThisLoad = false;
const isReload = () => performance.getEntriesByType?.("navigation")?.[0]?.type === "reload";
</script>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import { useSetupStore } from "../../stores/setup.js";
import GuidePanel from "../../components/GuidePanel.vue";
import SetupHideModal from "../../components/SetupHideModal.vue";
import SidebarNav from "../../components/SidebarNav.vue";
import ChangePasswordModal from "../../components/ChangePasswordModal.vue";
import InstallGuide from "../../components/InstallGuide.vue";
import NotificationBell from "../../components/NotificationBell.vue";
import OfflineStatus from "../../components/OfflineStatus.vue";
import { offline, startOffline } from "../../offline/index.js";
import { canInstall, manualInstall, installGuideOpen, onInstallClick } from "../../pwa.js";
import { formatLongDatePH } from "../../utils/phTime.js";
import { ROLE_LABELS } from "../../utils/labels.js";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const setup = useSetupStore();
const guideOpen = ref(false);
const hideSetupOpen = ref(false); // ✕ sa Setup button → kumpirmasyon bago itago
// Puwedeng buksan ng ibang page ang gabay sa isang paksa: window.dispatchEvent(new CustomEvent("open-guide", { detail: "import-excel" }))
const guideTopic = ref("");
const onOpenGuide = (e) => { guideTopic.value = typeof e.detail === "string" ? e.detail : ""; guideOpen.value = true; };
window.addEventListener("open-guide", onOpenGuide);
// Setup Wizard: aktibo hanggang matapos/itago (multi-business — ADMIN lang)
const setupOn = computed(() => auth.can("settings.manage") && !!auth.settings.setupActive && !auth.impersonating);
const showPill = computed(() => setupOn.value && route.name !== "setup");
const onKey = (e) => { if (e.key === "Escape" && guideOpen.value) guideOpen.value = false; };
const sidebarOpen = ref(false);
const pwOpen = ref(false);
const today = formatLongDatePH();
// Kapag nagpalit ng branch, ire-render ulit ang page para walang lumang data (spec §10.4)
const viewKey = ref(0);

watch(() => route.path, () => { sidebarOpen.value = false; });

function changeBranch(e) {
  auth.setActiveBranch(e.target.value);
  viewKey.value++;
}

function backToSuperAdmin() {
  window.location.href = auth.stopImpersonation() ? "/superadmin" : "/login";
}

async function logout() {
  if (auth.impersonating) return backToSuperAdmin();
  if (offline.pending && !window.confirm(`May ${offline.pending} offline na benta pa na hindi naipapadala. Mananatili ito sa device at ipapadala kapag nag-login ka ulit dito. Mag-logout pa rin?`)) return;
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}

onMounted(async () => {
  window.addEventListener("keydown", onKey);
  await auth.refreshMe().catch(() => {});
  startOffline(auth); // catalog + queue ng offline na POS
  const trialDue = auth.trialSetupDue;
  if (!setupOn.value && !trialDue) return;
  // Kapag hindi makuha (hal. offline): huwag harangan ang POS; susubukan ulit sa susunod na bukas
  if (!(await setup.load().catch(() => null))) return;
  // TRIAL na hindi pa tapos: kada bukas ng app at kada login, kahit itinago (hindi sa refresh, para hindi maabala ang ginagawa).
  // Iba pa: minsan bawat login habang hindi pa tapos o itinatago.
  const due = !sessionStorage.getItem("setupAutoShown") || (trialDue && !shownThisLoad && !isReload());
  shownThisLoad = true;
  if (!due) return;
  sessionStorage.setItem("setupAutoShown", "1");
  if (route.name !== "setup") router.push("/setup");
});
onBeforeUnmount(() => { window.removeEventListener("keydown", onKey); window.removeEventListener("open-guide", onOpenGuide); });
// Pagbalik mula sa ibang page habang nagse-setup → i-update ang progress
watch(() => route.path, () => { if (setupOn.value) setup.load().catch(() => {}); });
</script>

<template>
  <div class="d-lg-flex min-vh-100 bg-light">
    <!-- Mobile top bar -->
    <nav class="navbar flex-nowrap bg-primary px-3 py-2 sticky-top shadow-sm d-lg-none">
      <div class="d-flex align-items-center gap-2 min-w-0 flex-grow-1" style="flex-basis: 0;">
        <button class="btn btn-sm btn-outline-light" aria-label="Menu" @click="sidebarOpen = !sidebarOpen">
          <i :class="sidebarOpen ? 'bi bi-x-lg' : 'bi bi-list'" style="font-size: 1.2rem;"></i>
        </button>
        <div class="min-w-0">
          <div class="text-white fw-bold lh-1 small text-truncate"><img src="/icons/logo-96.png" alt="" class="app-logo me-1" width="20" height="20" />{{ auth.businessName || "RDT Retail" }}</div>
          <div class="text-white lh-1 text-truncate" style="font-size: 0.7rem; opacity: 0.85;">
            <i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name || "—" }}
          </div>
        </div>
      </div>
      <div class="ms-auto d-flex align-items-center gap-1 flex-shrink-0">
        <OfflineStatus light />
        <NotificationBell light />
        <button class="btn btn-sm btn-outline-light" aria-label="Gabay" @click="guideOpen = true"><i class="bi bi-question-circle"></i></button>
        <span class="badge bg-light text-primary d-none d-sm-inline" style="font-size: 0.65rem;">{{ auth.username }} · {{ ROLE_LABELS[auth.role] }}</span>
        <button class="btn btn-sm btn-outline-light" aria-label="Logout" @click="logout"><i class="bi bi-box-arrow-left"></i></button>
      </div>
    </nav>

    <div v-if="sidebarOpen" class="sidebar-backdrop d-lg-none" @click="sidebarOpen = false"></div>

    <aside class="sidebar bg-primary text-white d-flex flex-column shadow-lg" :class="{ open: sidebarOpen }">
      <div class="p-3 border-bottom border-primary-subtle">
        <div class="d-flex align-items-start justify-content-between">
          <div class="min-w-0">
            <div class="fw-bold text-truncate"><img src="/icons/logo-96.png" alt="" class="app-logo me-2" width="22" height="22" />{{ auth.businessName || "RDT Retail" }}</div>
            <div style="font-size: 0.7rem; opacity: 0.8;">Retail Management System</div>
          </div>
          <button class="btn btn-sm btn-outline-light d-lg-none" aria-label="Isara" @click="sidebarOpen = false"><i class="bi bi-x-lg"></i></button>
        </div>
      </div>
      <!-- Branch: ADMIN = pwedeng palitan; CASHIER = nakapirmi -->
      <div class="px-3 py-2 border-bottom border-primary-subtle">
        <label class="small opacity-75 d-block mb-1" for="branchSel"><i class="bi bi-geo-alt me-1"></i>Branch</label>
        <select v-if="auth.isAdmin && auth.branches.length > 1" id="branchSel" class="form-select form-select-sm"
          :value="auth.activeBranch?.id" @change="changeBranch">
          <option v-for="b in auth.branches" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option>
        </select>
        <div v-else class="fw-semibold small">{{ auth.activeBranch ? `${auth.activeBranch.code} — ${auth.activeBranch.name}` : "Walang branch" }}</div>
      </div>
      <div class="px-3 py-2 border-bottom border-primary-subtle">
        <small class="opacity-75">Logged in as</small>
        <div class="fw-semibold small">{{ auth.fullName || auth.username }}</div>
        <span class="badge bg-light text-primary" style="font-size: 0.65rem;">{{ ROLE_LABELS[auth.role] }}</span>
        <button v-if="!auth.impersonating" class="btn btn-link btn-sm text-white p-0 ms-2 align-baseline" style="font-size: 0.7rem; opacity: 0.85;" @click="pwOpen = true">
          <i class="bi bi-key me-1"></i>Password
        </button>
      </div>
      <SidebarNav />
      <div class="p-3 border-top border-primary-subtle d-grid gap-2">
        <!-- Install: Android/PC/Mac (Chrome/Edge) = native prompt; iPhone/iPad at Safari sa Mac = gabay -->
        <button v-if="canInstall || manualInstall" class="btn btn-light btn-sm text-primary fw-semibold" @click="onInstallClick">
          <i class="bi bi-download me-2"></i>I-install ang app
        </button>
        <button class="btn btn-outline-light btn-sm w-100" @click="logout"><i class="bi bi-box-arrow-left me-2"></i>Logout</button>
      </div>
    </aside>

    <main class="flex-grow-1 min-w-0" :class="{ 'pill-space': showPill }">
      <div class="bg-white border-bottom px-4 py-2 align-items-center justify-content-between shadow-sm d-none d-lg-flex">
        <h6 class="mb-0 fw-bold text-primary text-truncate">
          <img src="/icons/logo-96.png" alt="" class="app-logo me-2" width="24" height="24" />{{ auth.businessName || "RDT Retail" }}
          <span class="badge text-bg-primary-subtle text-primary-emphasis ms-2 fw-semibold"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name || "—" }}</span>
        </h6>
        <div class="d-flex align-items-center gap-3">
          <small class="text-muted">{{ today }}</small>
          <OfflineStatus />
          <NotificationBell />
          <button class="btn btn-sm btn-outline-primary" @click="guideOpen = true"><i class="bi bi-question-circle me-1"></i>Gabay</button>
        </div>
      </div>
      <div class="p-3 p-lg-4" :class="{ 'pb-5': auth.impersonating }">
        <div class="text-muted small mb-3 d-lg-none"><i class="bi bi-calendar me-1"></i>{{ today }}</div>
        <!-- path sa key: bagong customer/dokumento (ibang :id) = bagong load -->
        <router-view :key="`${viewKey}:${route.path}`" />
      </div>
    </main>
    <ChangePasswordModal v-if="pwOpen" @close="pwOpen = false" />
    <GuidePanel :open="guideOpen" :topic="guideTopic" @close="guideOpen = false; guideTopic = ''" />
    <InstallGuide v-if="installGuideOpen" @close="installGuideOpen = false" />

    <!-- Setup progress (habang hindi pa tapos ang setup) -->
    <div v-if="showPill" class="setup-pill shadow">
      <router-link to="/setup" class="d-inline-flex align-items-center text-white text-decoration-none">
        <i class="bi bi-magic me-2"></i>
        <span class="me-2">Setup <strong>{{ setup.progress.done }}/{{ setup.progress.total || "…" }}</strong></span>
        <span class="badge text-bg-light">Ituloy</span>
      </router-link>
      <button type="button" class="btn btn-sm setup-pill-x ms-1" title="Itago ang Setup guide" aria-label="Itago ang Setup guide" @click="hideSetupOpen = true"><i class="bi bi-x-lg"></i></button>
    </div>
    <SetupHideModal v-if="hideSetupOpen" @close="hideSetupOpen = false" @hidden="hideSetupOpen = false" />

    <div v-if="auth.impersonating" class="imp-banner shadow">
      <i class="bi bi-eye me-1"></i>Viewing: <strong>{{ auth.impersonating.businessName }}</strong>
      bilang <strong>{{ auth.impersonating.username }}</strong> ({{ ROLE_LABELS[auth.impersonating.role] }}) · may tatak na [SA] ang mga gagawin mo
      <button class="btn btn-sm btn-dark ms-2 py-0" @click="backToSuperAdmin"><i class="bi bi-arrow-return-left me-1"></i>Bumalik sa Super Admin</button>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.setup-pill { position: fixed; right: 16px; bottom: 16px; z-index: 1030; background: var(--bs-success); color: #fff; border-radius: 999px; padding: 8px 14px; font-size: 0.85rem; display: inline-flex; align-items: center; }
/* Puwang sa ibaba para hindi matakpan ng Setup button ang huling laman (pagination, Burahin ang cart) */
.pill-space { padding-bottom: 64px; }
.setup-pill a:hover { filter: brightness(1.08); }
.setup-pill-x { color: #fff; padding: 0 0.35rem; line-height: 1; border: 0; opacity: 0.85; }
.setup-pill-x:hover, .setup-pill-x:focus-visible { color: #fff; opacity: 1; background: rgba(255, 255, 255, 0.2); }
.imp-banner { position: fixed; bottom: 0; left: 0; right: 0; z-index: 1080; background: #ffc107; color: #212529; font-size: 0.8rem; text-align: center; padding: 6px 12px; }
.sidebar { position: fixed; top: 0; left: 0; height: 100%; width: 260px; z-index: 1050; transform: translateX(-100%); transition: transform 0.3s ease; }
.sidebar.open { transform: translateX(0); }
.sidebar-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 1040; }
@media (min-width: 992px) {
  .sidebar { position: sticky; width: 240px; height: 100vh; flex-shrink: 0; transform: none; transition: none; box-shadow: none !important; }
}
</style>
