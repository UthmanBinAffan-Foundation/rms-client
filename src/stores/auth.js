import { defineStore } from "pinia";
import { ref, computed } from "vue";
import api, { API_URL } from "../services/api.js";

const KEYS = ["token", "user", "expiresAt", "activeBranch"];
const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };

// Tamang hugis ng user ng Retail? Ang ibang app sa parehong address (hal. localhost:5173) ay
// gumagamit din ng "token" at "user", kaya puwedeng user ng ibang app ang nasa localStorage.
const isRetailUser = (u) => ["SUPER_ADMIN", "ADMIN", "CASHIER"].includes(u?.role) && Array.isArray(u.permissions);

export const useAuthStore = defineStore("auth", () => {
  const token = ref(localStorage.getItem("token") || "");
  const user = ref(readJson("user"));
  const expiresAt = ref(localStorage.getItem("expiresAt") || "");

  const isExpired = computed(() => !expiresAt.value || Date.now() >= new Date(expiresAt.value).getTime());
  const isAuthenticated = computed(() => !!token.value && !!user.value && !isExpired.value);
  const role = computed(() => user.value?.role || null);
  const username = computed(() => user.value?.username || "");
  const fullName = computed(() => user.value?.fullName || "");
  const isSuperAdmin = computed(() => role.value === "SUPER_ADMIN");
  const isAdmin = computed(() => role.value === "ADMIN");
  const isCashier = computed(() => role.value === "CASHIER");
  const permissions = computed(() => user.value?.permissions || []);
  const can = (perm) => permissions.value.includes(perm);
  const tenant = computed(() => user.value?.tenant || null);
  const slug = computed(() => tenant.value?.slug || "");
  const businessName = computed(() => tenant.value?.businessName || "");
  const settings = computed(() => user.value?.settings || {});
  // Trial na hindi pa tapos ang setup (ADMIN): kusang bubukas ang wizard kada bukas ng app, kahit itinago
  const trialSetupDue = computed(() => can("settings.manage") && tenant.value?.status === "TRIAL" && settings.value.setupCompleted === false && !impersonating.value);
  const features = computed(() => settings.value.features || {});
  const homePath = computed(() => (isSuperAdmin.value ? "/superadmin" : "/dashboard"));

  // ===== Branch (spec §10.4: laging nakikita sa header) =====
  // ADMIN: pumipili sa listahan (naka-save sa localStorage → X-Branch header).
  // CASHIER: laging ang naka-assign na branch.
  const branches = computed(() => user.value?.branches || []);
  const activeBranchId = ref(localStorage.getItem("activeBranch") || "");
  const activeBranch = computed(() => {
    if (isCashier.value) return user.value?.branch || null;
    return branches.value.find((b) => b.id === activeBranchId.value) || branches.value[0] || null;
  });
  const syncBranch = () => {
    const id = activeBranch.value?.id || "";
    activeBranchId.value = id;
    if (id) localStorage.setItem("activeBranch", id);
    else localStorage.removeItem("activeBranch");
  };
  const setActiveBranch = (id) => {
    if (!branches.value.some((b) => b.id === id)) return;
    activeBranchId.value = id;
    localStorage.setItem("activeBranch", id);
  };

  // Expired na subscription → Billing page lang (hindi kasama ang SuperAdmin na nag-iimpersonate)
  const billingLocked = computed(() => !!tenant.value?.subscriptionLocked && !impersonating.value);
  const setBillingLocked = (on) => {
    if (!user.value?.tenant || !!user.value.tenant.subscriptionLocked === !!on) return;
    user.value = { ...user.value, tenant: { ...user.value.tenant, subscriptionLocked: !!on } };
    localStorage.setItem("user", JSON.stringify(user.value));
  };

  // Menu visibility (frontend-hide lang — ang backend ang may totoong guard)
  const canSeeMenu = (menu) => {
    if (!menu) return false;
    if (billingLocked.value) return menu.key === "billing"; // cashier: makikita ang status (ADMIN lang ang magbabayad)
    if (menu.feature && !features.value[menu.feature]) return false;
    if (menu.cashierSetting && isCashier.value && !settings.value[menu.cashierSetting]) return false;
    if (menu.perm) return can(menu.perm);
    return true;
  };

  const setSession = (data) => {
    token.value = data.token;
    user.value = data.user;
    expiresAt.value = data.expiresAt;
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.setItem("expiresAt", data.expiresAt);
    syncBranch();
  };

  const clearSession = () => {
    sessionStorage.removeItem("setupAutoShown"); // susunod na login: ipakita ulit ang wizard kung hindi pa tapos
    token.value = "";
    user.value = null;
    expiresAt.value = "";
    activeBranchId.value = "";
    KEYS.forEach((k) => localStorage.removeItem(k));
  };

  // { slug, username, password } — slug = Business ID (blangko para sa SUPER_ADMIN)
  const login = async ({ slug: businessId, username: uname, password }) => {
    // Bagong session: huwag dalhin ang branch ng dating user
    localStorage.removeItem("activeBranch");
    activeBranchId.value = "";
    const { data } = await api.post("/auth/login", {
      businessId: (businessId || "").toLowerCase().trim(),
      username: (uname || "").toLowerCase().trim(),
      password,
    });
    setSession(data);
    return data.user;
  };

  const refreshMe = async () => {
    const { data } = await api.get("/auth/me");
    user.value = data.user;
    localStorage.setItem("user", JSON.stringify(data.user));
    syncBranch();
  };

  const logout = async (type = "LOGOUT") => {
    const t = token.value || localStorage.getItem("token");
    clearSession();
    ["sa_token", "sa_user", "sa_expiresAt", "impersonating"].forEach((k) => localStorage.removeItem(k));
    impersonating.value = null;
    if (t) {
      try { await api.post("/auth/logout-session", { token: t, type }); } catch { /* ok lang */ }
    }
  };

  const beaconLogout = (type = "AUTO_LOGOUT") => {
    const t = localStorage.getItem("token");
    if (!t || !navigator.sendBeacon) return;
    navigator.sendBeacon(`${API_URL}/auth/logout-session`, new Blob([JSON.stringify({ token: t, type })], { type: "text/plain" }));
  };

  // ===== Impersonation ("Access as", galing sa SuperAdmin) =====
  const SA_KEYS = { token: "sa_token", user: "sa_user", expiresAt: "sa_expiresAt" };
  const impersonating = ref(readJson("impersonating"));

  const startImpersonation = (data) => {
    localStorage.setItem(SA_KEYS.token, token.value);
    localStorage.setItem(SA_KEYS.user, JSON.stringify(user.value));
    localStorage.setItem(SA_KEYS.expiresAt, expiresAt.value);
    const info = { businessName: data.user.tenant?.businessName, username: data.user.username, role: data.user.role, by: data.user.impersonatedBy };
    localStorage.setItem("impersonating", JSON.stringify(info));
    impersonating.value = info;
    localStorage.removeItem("activeBranch");
    activeBranchId.value = "";
    setSession(data);
  };
  const stopImpersonation = () => {
    const t = localStorage.getItem(SA_KEYS.token);
    const u = localStorage.getItem(SA_KEYS.user);
    const e = localStorage.getItem(SA_KEYS.expiresAt);
    Object.values(SA_KEYS).forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem("impersonating");
    localStorage.removeItem("activeBranch");
    impersonating.value = null;
    if (!t || !e || Date.now() >= new Date(e).getTime()) { clearSession(); return false; }
    setSession({ token: t, user: JSON.parse(u), expiresAt: e });
    return true;
  };

  // Expired, o hindi sa Retail ang naka-save na login → mag-login ulit (hindi blangkong page)
  if (token.value && (isExpired.value || !isRetailUser(user.value))) {
    if (impersonating.value) stopImpersonation();
    else clearSession();
  }

  return {
    token, user, expiresAt,
    isAuthenticated, isExpired, role, username, fullName,
    isSuperAdmin, isAdmin, isCashier, permissions, can,
    tenant, slug, businessName, settings, features, homePath,
    branches, activeBranch, setActiveBranch,
    billingLocked, setBillingLocked,
    trialSetupDue, canSeeMenu, login, refreshMe, logout, beaconLogout, clearSession,
    impersonating, startImpersonation, stopImpersonation,
  };
});
