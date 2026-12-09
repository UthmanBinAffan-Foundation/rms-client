import { registerSW } from "virtual:pwa-register";
import { ref } from "vue";

// ===== Update prompt: may bagong deploy → "May bagong bersyon" =====
export const needRefresh = ref(false);
let updateSW = null;
export const updateApp = () => (updateSW ? updateSW(true) : window.location.reload());
export const dismissUpdate = () => { needRefresh.value = false; };

updateSW = registerSW({
  onNeedRefresh() { needRefresh.value = true; },
  onRegisterError(e) { console.warn("[pwa] SW registration failed:", e?.message); },
});

// ===== Install (Add to Home Screen / Install app) =====
// Android, Windows/PC, at Chrome/Edge sa Mac: may native na prompt (beforeinstallprompt)
export const canInstall = ref(false);
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  canInstall.value = true;
});
window.addEventListener("appinstalled", () => {
  canInstall.value = false;
  manualInstall.value = null;
  deferredPrompt = null;
});

export function isStandalone() {
  try { return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; }
}
// Mano-mano ang install (walang beforeinstallprompt):
// "ios"        — iPhone/iPad (lahat ng browser doon ay WebKit)
// "mac-safari" — Safari sa Mac (Safari 17+: File → Add to Dock)
export function detectManualInstall(nav = navigator, standalone = isStandalone()) {
  if (standalone) return null;
  const ua = nav.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1); // iPadOS = "Mac" na may touch
  if (isIOS) return "ios";
  const isMac = /Macintosh/.test(ua);
  const isSafari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  return isMac && isSafari ? "mac-safari" : null;
}
export const iosBrowser = () => {
  const ua = navigator.userAgent || "";
  return /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS/.test(ua) ? "Edge" : "Safari";
};
export const manualInstall = ref(detectManualInstall());
export const installGuideOpen = ref(false);

// Ang Install button: native prompt kung meron; kung wala (iOS / Safari sa Mac) → gabay
export async function onInstallClick() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    canInstall.value = false;
    return;
  }
  if (manualInstall.value) installGuideOpen.value = true;
}
