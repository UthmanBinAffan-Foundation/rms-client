import { printElement, isAndroid } from "./print.js";
import { receiptEscPos, drawerEscPos } from "./escpos.js";

// ============================================================================
// Pag-print ng resibo: RawBT (Android + Bluetooth thermal printer) o browser print.
//   • Settings → Printer: method RAWBT.
//   • Android lang ang gumagamit ng RawBT; ang PC/iPhone ay browser print pa rin.
//   • Puwedeng patayin ang RawBT sa isang device lang (hal. tablet na walang printer).
// Kapag hindi pa naka-install ang RawBT, bubuksan ng Android ang Play Store.
// ============================================================================
export const RAWBT_PACKAGE = "ru.a402d.rawbtprinter";
export const RAWBT_PLAY_URL = `https://play.google.com/store/apps/details?id=${RAWBT_PACKAGE}`;
const DEVICE_OFF_KEY = "print-rawbt-off"; // "1" = huwag gamitin ang RawBT sa device na ito

export { isAndroid };
export const rawbtOffOnDevice = () => localStorage.getItem(DEVICE_OFF_KEY) === "1";
export const setRawbtOffOnDevice = (off) => (off ? localStorage.setItem(DEVICE_OFF_KEY, "1") : localStorage.removeItem(DEVICE_OFF_KEY));

const printing = (auth) => auth?.settings?.printing || {};
export const usesRawBT = (auth) => printing(auth).method === "RAWBT" && isAndroid() && !rawbtOffOnDevice();

// Ipadala ang ESC/POS sa RawBT. Ang "intent:" ay may fallback sa Play Store kung wala pa ang app.
export function sendToRawBT(escpos) {
  const url = `intent:base64,${escpos.toBase64()}#Intent;scheme=rawbt;package=${RAWBT_PACKAGE};S.browser_fallback_url=${encodeURIComponent(RAWBT_PLAY_URL)};end;`;
  window.location.href = url;
}

// May cash ba na tinanggap? (para sa drawer)
export const hasCash = (sale) => (sale?.payments || []).some((p) => p.method === "CASH" && (p.tenderedC || p.amountC) > 0);

// I-print ang resibo. el = ReceiptPaper element (para sa browser print).
// pdf: true → laging browser print (sa Android: "Save as PDF" sa print dialog), kahit RawBT ang setting.
export function printSaleReceipt(auth, { el, sale, receipt, reprint = false, pdf = false }) {
  if (!pdf && usesRawBT(auth)) return sendToRawBT(receiptEscPos(sale, receipt, { reprint }));
  printElement(el, receipt?.width || 58);
}

// ============================================================================
// Cash drawer na nakakabit sa printer (RJ11/RJ12). Settings → Printer → cashDrawer.
//   • RAWBT (Android): ESC/POS na utos, walang papel. Kusang ipinapadala sa bentang may cash.
//   • SYSTEM (USB): hindi kayang utusan ng browser ang printer, kaya nagpi-print ng maliit na slip;
//     ang PRINTER DRIVER ang nagbubukas ("Open cash drawer" sa printer settings). Button lang ito,
//     dahil bubukas din ang drawer kapag nag-print ng resibo.
// Ang paraan ay naka-save kada device. Walang sagot ang printer: hindi alam ng app kung bumukas talaga.
// ============================================================================
const DRAWER_MODE_KEY = "cash-drawer-mode";
export const DRAWER_MODES = { RAWBT: "RawBT (Android)", SYSTEM: "USB / System" };
export const rawbtAvailable = () => isAndroid() && !rawbtOffOnDevice();
export const hasDrawer = (auth) => !!printing(auth).cashDrawer;
// method: ang napili sa Settings na hindi pa naka-save (para sa test)
export function getDrawerMode(auth, method = printing(auth).method) {
  if (!rawbtAvailable()) return "SYSTEM";
  const saved = localStorage.getItem(DRAWER_MODE_KEY);
  if (DRAWER_MODES[saved]) return saved;
  return method === "RAWBT" ? "RAWBT" : "SYSTEM";
}
export const setDrawerMode = (m) => localStorage.setItem(DRAWER_MODE_KEY, m);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function printDrawerSlip(auth, reason) {
  const width = auth.activeBranch?.receiptWidth || 58;
  const when = new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
  const el = document.createElement("div");
  el.style.cssText = `width:${width - 6}mm;margin:0 auto;padding:2mm 0;font:10px/1.3 'Courier New',monospace;text-align:center;color:#000;overflow-wrap:anywhere`;
  el.innerHTML = ["** CASH DRAWER **", when, auth.username, reason].filter(Boolean).map((t) => `<div>${esc(t)}</div>`).join("");
  printElement(el, width);
}

// Pinindot ang button. pin at method: para sa test sa Settings na hindi pa naka-save.
export function openDrawer(auth, { reason = "", pin, method } = {}) {
  if (getDrawerMode(auth, method) === "RAWBT") sendToRawBT(drawerEscPos(pin || printing(auth).drawerPin || 2));
  else printDrawerSlip(auth, reason);
}

// Kusang pagbukas pagkatapos ng bagong benta na may cash (RawBT lang; hindi sa reprint).
// Bumabalik: "" (hindi gagawin) | "SENT" | "BLOCKED". Hinaharang ng Chrome ang pagbukas ng RawBT kapag
// lipas na ang pindot ng user (hal. mabagal ang internet) → ituturo sa user ang button.
export function autoOpenDrawer(auth) {
  if (!hasDrawer(auth) || getDrawerMode(auth) !== "RAWBT") return "";
  if (navigator.userActivation && !navigator.userActivation.isActive) return "BLOCKED";
  openDrawer(auth);
  return "SENT";
}
