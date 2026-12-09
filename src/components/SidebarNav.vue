<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { MAIN_MENUS, ADMIN_MENUS } from "../menus.js";

const route = useRoute();
const auth = useAuthStore();

const mainMenus = computed(() => MAIN_MENUS.filter(auth.canSeeMenu));
const adminMenus = computed(() => ADMIN_MENUS.filter(auth.canSeeMenu));
const isActive = (path) => route.path === path || route.path.startsWith(path + "/");
</script>

<template>
  <nav class="flex-grow-1 py-2 overflow-auto">
    <div class="px-3 py-1"><small class="text-white opacity-50 text-uppercase menu-heading">Menu</small></div>
    <template v-for="menu in mainMenus" :key="menu.path">
      <!-- Mga module sa susunod na phase: nakikita pero naka-disable -->
      <div v-if="menu.soon" class="d-flex align-items-center gap-2 px-3 py-2 mx-2 text-white sidebar-soon" :title="`Darating sa ${menu.soon}`">
        <i :class="['bi', menu.icon]"></i>
        <span class="small">{{ menu.label }}</span>
        <span class="badge bg-light text-primary ms-auto" style="font-size: 0.55rem;">{{ menu.soon }}</span>
      </div>
      <router-link v-else :to="menu.path" class="d-flex align-items-center gap-2 px-3 py-2 mx-2 text-white text-decoration-none sidebar-link"
        :class="{ 'active-link': isActive(menu.path) }">
        <i :class="['bi', menu.icon]"></i><span class="small">{{ menu.label }}</span>
      </router-link>
    </template>

    <template v-if="adminMenus.length">
      <div class="px-3 py-1 mt-2"><small class="text-white opacity-50 text-uppercase menu-heading">Admin</small></div>
      <router-link v-for="menu in adminMenus" :key="menu.path" :to="menu.path"
        class="d-flex align-items-center gap-2 px-3 py-2 mx-2 text-white text-decoration-none sidebar-link"
        :class="{ 'active-link': isActive(menu.path) }">
        <i :class="['bi', menu.icon]"></i><span class="small">{{ menu.label }}</span>
      </router-link>
    </template>
  </nav>
</template>

<style scoped>
.menu-heading { font-size: 0.6rem; letter-spacing: 1px; }
.sidebar-link:hover { background-color: rgba(255, 255, 255, 0.15); border-radius: 8px; }
.active-link { background-color: rgba(255, 255, 255, 0.25); border-radius: 8px; font-weight: 600; }
.sidebar-soon { opacity: 0.45; cursor: not-allowed; }
</style>
