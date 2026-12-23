import { pesoC, fmtM } from "./qty.js";
import { PAYMENT_LABELS } from "./labels.js";

// ============================================================================
// ESC/POS para sa thermal printer (ipinapadala sa RawBT sa Android).
// Kapareho ng laman ng ReceiptPaper.vue, pero teksto: 32 letra (58mm) o 48 (80mm).
// ASCII lang ang ligtas sa karamihan ng printer, kaya inaalis ang tuldik (ñ → n)
// at ang ₱ (hindi kasama sa codepage).
// ============================================================================
const ESC = 0x1b;
const GS = 0x1d;

export const colsFor = (width) => (Number(width) === 80 ? 48 : 32);

// Ñ → N, é → e, “ ” → " … ; ang hindi kilala → ?
export const ascii = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/₱/g, "P")
    .replace(/[^\x20-\x7e\n]/g, "?");

// Hatiin ang mahabang teksto sa ilang linya (sa espasyo kung puwede)
export const wrap = (text, cols) => {
  const out = [];
  for (const para of ascii(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (!line) line = word;
      else if (line.length + 1 + word.length <= cols) line += ` ${word}`;
      else { out.push(line); line = word; }
      while (line.length > cols) { out.push(line.slice(0, cols)); line = line.slice(cols); }
    }
    out.push(line);
  }
  return out;
};

// Kaliwa at kanan sa iisang linya; kapag hindi kasya, ang kaliwa ay sariling linya
export const lr = (left, right, cols) => {
  const l = ascii(left);
  const r = ascii(right);
  if (l.length + 1 + r.length <= cols) return [l + " ".repeat(cols - l.length - r.length) + r];
  return [...wrap(l, cols), " ".repeat(Math.max(0, cols - r.length)) + r];
};

export class EscPos {
  constructor(cols = 32) { this.cols = cols; this.bytes = [ESC, 0x40]; } // ESC @ = init
  raw(...b) { this.bytes.push(...b); return this; }
  text(s) { for (const ch of ascii(s)) this.bytes.push(ch.charCodeAt(0)); return this; }
  line(s = "") { return this.text(s).raw(0x0a); }
  lines(arr) { arr.forEach((s) => this.line(s)); return this; }
  align(a) { return this.raw(ESC, 0x61, { left: 0, center: 1, right: 2 }[a] ?? 0); }
  bold(on) { return this.raw(ESC, 0x45, on ? 1 : 0); }
  big(on) { return this.raw(GS, 0x21, on ? 0x11 : 0x00); } // doble ang laki (lapad at taas)
  rule() { return this.line("-".repeat(this.cols)); }
  feed(n = 3) { return this.raw(ESC, 0x64, n); }
  cut() { return this.raw(GS, 0x56, 0x42, 0x00); } // partial cut (walang epekto kung walang cutter)
  // Buksan ang cash drawer: ESC p m t1 t2 — m=0 (pin 2) o 1 (pin 5); 100ms na pulse, 240ms na pagitan.
  // Mas mababa sa 128 ang lahat ng byte (gaya ng LPG app) para ligtas sa pagdaan sa RawBT.
  drawer(pin = 2) { return this.raw(ESC, 0x70, pin === 5 ? 1 : 0, 0x32, 0x78); }
  toBase64() {
    let bin = "";
    for (const b of this.bytes) bin += String.fromCharCode(b & 0xff);
    return btoa(bin);
  }
}

const money = (c) => pesoC(c).replace("₱", "").trim();
const when = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" });

// Resibo ng benta. opts: { reprint, drawer: pin | null }
export function receiptEscPos(sale, receipt, opts = {}) {
  const cols = colsFor(receipt?.width);
  const p = new EscPos(cols);
  if (opts.drawer) p.drawer(opts.drawer);
  p.align("center").bold(true).lines(wrap(receipt?.businessName || "", cols)).bold(false);
  for (const s of [receipt?.branchName, receipt?.address, receipt?.contactNumber, receipt?.header]) if (s) p.lines(wrap(s, cols));
  p.align("left").rule();
  p.lines(lr(sale.saleNo, when(sale.soldAt), cols));
  p.lines(wrap(`Cashier: ${sale.cashierName || ""}`, cols));
  if (sale.offline && !sale._id) p.align("center").bold(true).lines(wrap("*** OFFLINE - pansamantalang no. ***", cols)).bold(false).align("left");
  if (sale.customerName) p.lines(wrap(`Customer: ${sale.customerName}`, cols));
  if (opts.reprint) p.align("center").bold(true).line("*** REPRINT ***").bold(false).align("left");
  if (sale.status === "VOIDED") p.align("center").bold(true).line("*** VOIDED ***").bold(false).align("left");
  p.rule();
  for (const l of sale.lines || []) {
    p.lines(wrap(l.nameSnapshot, cols));
    p.lines(lr(`  ${fmtM(l.qtyM)} ${l.unitCode} x ${money(l.priceC)}${l.wholesale ? " (W)" : ""}`, money(l.grossC), cols));
    if (l.discountC) p.lines(lr("  Less", `-${money(l.discountC)}`, cols));
  }
  p.rule();
  const disc = (sale.lineDiscountC || 0) + (sale.discountC || 0);
  if (disc) {
    p.lines(lr("Subtotal", money(sale.grossC), cols));
    p.lines(lr("Discount", `-${money(disc)}`, cols));
  }
  // TOTAL: malaki kung kasya (doble ang lapad → kalahati ng columns)
  const totalTxt = money(sale.totalC);
  if (5 + 1 + totalTxt.length <= cols / 2) p.bold(true).big(true).lines(lr("TOTAL", totalTxt, cols / 2)).big(false).bold(false);
  else p.bold(true).lines(lr("TOTAL", totalTxt, cols)).bold(false);
  for (const pay of sale.payments || []) {
    p.lines(lr(`${PAYMENT_LABELS[pay.method] || pay.method}${pay.reference ? ` #${pay.reference}` : ""}`, money(pay.tenderedC || pay.amountC), cols));
  }
  if (sale.changeC) p.bold(true).lines(lr("SUKLI", money(sale.changeC), cols)).bold(false);
  if (sale.creditC) {
    p.rule().align("center").line(`Utang: ${money(sale.creditC)}`).align("left").line().line("Pirma: ______________________".slice(0, cols));
  }
  if (sale.refunds?.length) {
    p.rule();
    for (const r of sale.refunds) p.lines(lr(`Refund ${r.refundNo}`, `-${money(r.amountC)}`, cols));
  }
  p.rule().align("center").line(`${(sale.lines || []).length} item(s)`);
  if (receipt?.footer) p.lines(wrap(receipt.footer, cols));
  p.lines(wrap("Hindi ito opisyal na resibo (not an official receipt).", cols));
  return p.align("left").feed(4).cut();
}

// Pansubok na print mula sa Settings
export function testEscPos({ width = 58, businessName = "", drawer = null } = {}) {
  const cols = colsFor(width);
  const p = new EscPos(cols);
  if (drawer) p.drawer(drawer);
  p.align("center").bold(true).lines(wrap(businessName || "RDT Retail", cols)).bold(false);
  p.line("PRINTER TEST").rule().align("left");
  p.lines(lr("Lapad", `${width}mm / ${cols} letra`, cols));
  p.line("0123456789".repeat(5).slice(0, cols));
  p.lines(lr("Kaliwa", "Kanan", cols));
  p.lines(wrap(`Petsa: ${when(new Date())}`, cols));
  p.rule().align("center").line("Kung malinaw ito, handa na!");
  return p.align("left").feed(4).cut();
}

// Drawer lang (walang papel)
export const drawerEscPos = (pin = 2) => new EscPos().drawer(pin);
