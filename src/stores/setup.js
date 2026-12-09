import { defineStore } from "pinia";
import { ref, computed } from "vue";
import api from "../services/api.js";
import { useAuthStore } from "./auth.js";

// Estado ng Initial Setup Wizard (ADMIN). Ang "tapos" ay galing sa server (data-driven).
export const useSetupStore = defineStore("setup", () => {
  const status = ref(null);
  const loading = ref(false);
  const auth = useAuthStore();

  const active = computed(() => !!status.value?.active);
  const progress = computed(() => status.value?.progress || { done: 0, total: 0, requiredLeft: 0 });
  const pct = computed(() => (progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0));
  const nextStep = computed(() => status.value?.steps.find((s) => !s.done && !s.skipped) || null);

  async function load() {
    if (!auth.can("settings.manage")) return null;
    loading.value = true;
    try {
      status.value = (await api.get("/setup")).data;
      return status.value;
    } finally {
      loading.value = false;
    }
  }
  const post = async (path, body) => {
    status.value = (await api.post(`/setup/${path}`, body)).data;
    return status.value;
  };
  // Ang finish/dismiss/reopen ay nagbabago ng settings.setupActive sa session → i-refresh ang auth
  const withRefresh = async (path) => {
    const s = await post(path);
    await auth.refreshMe().catch(() => {});
    return s;
  };
  return {
    status, loading, active, progress, pct, nextStep, load,
    confirm: (step) => post("confirm", { step }),
    skip: (step, skip = true) => post("skip", { step, skip }),
    finish: () => withRefresh("finish"),
    dismiss: () => withRefresh("dismiss"),
    reopen: () => withRefresh("reopen"),
  };
});
