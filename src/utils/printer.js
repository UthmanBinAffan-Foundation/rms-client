import { printElement } from "./print.js";
import { receiptEscPos, drawerEscPos } from "./escpos.js";

// ============================================================================
// Pag-print ng resibo: RawBT (Android + Bluetooth thermal printer) o browser print.
//   • Settings → Printer: method RAWBT at (opsyonal) cash drawer.
//   • Android lang ang gumagamit ng RawBT; ang PC/iPhone ay browser print pa rin.
//   • Puwedeng patayin ang RawBT sa isang device lang (hal. tablet na walang printer).
// Kapag hindi pa naka-install ang RawBT, bubuksan ng Android ang Play Store.
// ============================================================================
export const RAWBT_PACKAGE = "ru.a402d.rawbtprinter";
export const RAWBT_PLAY_URL = `https://play.google.com/store/apps/details?id=${RAWBT_PACKAGE}`;
const DEVICE_OFF_KEY = "print-rawbt-off"; // "1" = huwag gamitin ang RawBT sa device na ito

export const isAndroid = () => /Android/i.test(navigator.userAgent || "");
export const rawbtOffOnDevice = () => localStorage.getItem(DEVICE_OFF_KEY) === "1";
export const setRawbtOffOnDevice = (off) => (off ? localStorage.setItem(DEVICE_OFF_KEY, "1") : localStorage.removeItem(DEVICE_OFF_KEY));

const printing = (auth) => auth?.settings?.printing || {};
export const usesRawBT = (auth) => printing(auth).method === "RAWBT" && isAndroid() && !rawbtOffOnDevice();
export const drawerOn = (auth) => usesRawBT(auth) && !!printing(auth).cashDrawer;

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

// Buksan ang cash drawer (bagong benta na may cash lang; hindi sa reprint)
export function openDrawer(auth) {
  if (!drawerOn(auth)) return false;
  sendToRawBT(drawerEscPos(printing(auth).drawerPin || 2));
  return true;
}
