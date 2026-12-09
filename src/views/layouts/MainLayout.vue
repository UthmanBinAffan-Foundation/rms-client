<script setup>
import { ref, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import SidebarNav from "../../components/SidebarNav.vue";
import ChangePasswordModal from "../../components/ChangePasswordModal.vue";
import { formatLongDatePH } from "../../utils/phTime.js";
import { ROLE_LABELS } from "../../utils/labels.js";

const route = useRoute();
const auth = useAuthStore();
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
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}

onMounted(() => { auth.refreshMe().catch(() => {}); });
</script>

<template>
  <div class="d-lg-flex min-vh-100 bg-light">
    <!-- Mobile top bar -->
    <nav class="navbar bg-primary px-3 py-2 sticky-top shadow-sm d-lg-none">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <button class="btn btn-sm btn-outline-light" aria-label="Menu" @click="sidebarOpen = !sidebarOpen">
          <i :class="sidebarOpen ? 'bi bi-x-lg' : 'bi bi-list'" style="font-size: 1.2rem;"></i>
        </button>
        <div class="min-w-0">
          <div class="text-white fw-bold lh-1 small text-truncate"><i class="bi bi-shop me-1"></i>{{ auth.businessName || "RDT Retail" }}</div>
          <div class="text-white lh-1 text-truncate" style="font-size: 0.7rem; opacity: 0.85;">
            <i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name || "—" }}
          </div>
        </div>
      </div>
      <div class="ms-auto d-flex align-items-center gap-2">
        <span class="badge bg-light text-primary" style="font-size: 0.65rem;">{{ auth.username }} · {{ ROLE_LABELS[auth.role] }}</span>
        <button class="btn btn-sm btn-outline-light" aria-label="Logout" @click="logout"><i class="bi bi-box-arrow-left"></i></button>
      </div>
    </nav>

    <div v-if="sidebarOpen" class="sidebar-backdrop d-lg-none" @click="sidebarOpen = false"></div>

    <aside class="sidebar bg-primary text-white d-flex flex-column shadow-lg" :class="{ open: sidebarOpen }">
      <div class="p-3 border-bottom border-primary-subtle">
        <div class="d-flex align-items-start justify-content-between">
          <div class="min-w-0">
            <div class="fw-bold text-truncate"><i class="bi bi-shop me-2"></i>{{ auth.businessName || "RDT Retail" }}</div>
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
      <div class="p-3 border-top border-primary-subtle">
        <button class="btn btn-outline-light btn-sm w-100" @click="logout"><i class="bi bi-box-arrow-left me-2"></i>Logout</button>
      </div>
    </aside>

    <main class="flex-grow-1 min-w-0">
      <div class="bg-white border-bottom px-4 py-2 align-items-center justify-content-between shadow-sm d-none d-lg-flex">
        <h6 class="mb-0 fw-bold text-primary text-truncate">
          <i class="bi bi-shop me-2"></i>{{ auth.businessName || "RDT Retail" }}
          <span class="badge text-bg-primary-subtle text-primary-emphasis ms-2 fw-semibold"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name || "—" }}</span>
        </h6>
        <small class="text-muted">{{ today }}</small>
      </div>
      <div class="p-3 p-lg-4" :class="{ 'pb-5': auth.impersonating }">
        <div class="text-muted small mb-3 d-lg-none"><i class="bi bi-calendar me-1"></i>{{ today }}</div>
        <!-- path sa key: bagong customer/dokumento (ibang :id) = bagong load -->
        <router-view :key="`${viewKey}:${route.path}`" />
      </div>
    </main>
    <ChangePasswordModal v-if="pwOpen" @close="pwOpen = false" />

    <div v-if="auth.impersonating" class="imp-banner shadow">
      <i class="bi bi-eye me-1"></i>Viewing: <strong>{{ auth.impersonating.businessName }}</strong>
      bilang <strong>{{ auth.impersonating.username }}</strong> ({{ ROLE_LABELS[auth.impersonating.role] }}) · may tatak na [SA] ang mga gagawin mo
      <button class="btn btn-sm btn-dark ms-2 py-0" @click="backToSuperAdmin"><i class="bi bi-arrow-return-left me-1"></i>Bumalik sa Super Admin</button>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.imp-banner { position: fixed; bottom: 0; left: 0; right: 0; z-index: 1080; background: #ffc107; color: #212529; font-size: 0.8rem; text-align: center; padding: 6px 12px; }
.sidebar { position: fixed; top: 0; left: 0; height: 100%; width: 260px; z-index: 1050; transform: translateX(-100%); transition: transform 0.3s ease; }
.sidebar.open { transform: translateX(0); }
.sidebar-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 1040; }
@media (min-width: 992px) {
  .sidebar { position: sticky; width: 240px; height: 100vh; flex-shrink: 0; transform: none; transition: none; box-shadow: none !important; }
}
</style>
