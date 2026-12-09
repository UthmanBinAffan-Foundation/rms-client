// ============================================================================
// Display ng dami at pera. Ang backend ay integer: …M = milli-units, …C = centavos,
// …MC = milli-centavos. Dito lang kino-convert para ipakita.
// ============================================================================

const num3 = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 3 });
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 });

export const fmtM = (m) => num3.format((m || 0) / 1000);
export const pesoC = (c) => peso.format((c || 0) / 100);
// Cost kada base unit (milli-centavos) → piso
export const pesoMC = (mc) => peso.format((mc || 0) / 100000);
// Para sa input field (string na walang comma)
export const inputC = (c) => ((c || 0) / 100).toFixed(2).replace(/\.00$/, "");
export const inputM = (m) => String((m || 0) / 1000);

// Base qty → "2 sako + 10.5 kg". Ginagamit ang pinakamalaking unit na buo ang laman.
//   units: [{ code, label, factorM }] (galing sa product)
export const breakdown = (qtyM, product) => {
  const base = product?.baseUnit?.code || "";
  const q = qtyM || 0;
  if (!product?.units?.length) return `${fmtM(q)} ${base}`;
  const big = [...product.units].filter((u) => u.factorM > 1000).sort((a, b) => b.factorM - a.factorM)[0];
  if (!big || Math.abs(q) < big.factorM) return `${fmtM(q)} ${base}`;
  const sign = q < 0 ? "-" : "";
  const abs = Math.abs(q);
  const whole = Math.floor(abs / big.factorM);
  const rest = abs - whole * big.factorM;
  return `${sign}${whole} ${big.code}${rest ? ` + ${fmtM(rest)} ${base}` : ""}`;
};

// Breakdown lang kapag may silbi (≥ 1 malaking unit); kung hindi, ""
export const breakdownHint = (qtyM, product) => {
  const b = breakdown(qtyM, product);
  return b === `${fmtM(qtyM)} ${product?.baseUnit?.code || ""}` ? "" : b;
};

// Mga karaniwang unit para sa mabilis na pagpili
export const UNIT_PRESETS = [
  { code: "kg", label: "Kilo", fraction: true },
  { code: "g", label: "Gramo", fraction: true },
  { code: "l", label: "Litro", fraction: true },
  { code: "pc", label: "Piraso", fraction: false },
  { code: "pack", label: "Pack", fraction: false },
  { code: "bote", label: "Bote", fraction: false },
  { code: "lata", label: "Lata", fraction: false },
  { code: "sachet", label: "Sachet", fraction: false },
  { code: "m", label: "Metro", fraction: true },
];

export const BIG_UNIT_PRESETS = [
  { code: "sako", label: "Sako", factor: 50 },
  { code: "case", label: "Case", factor: 24 },
  { code: "box", label: "Box", factor: 12 },
  { code: "tali", label: "Tali", factor: 10 },
  { code: "dozen", label: "Dosena", factor: 12 },
  { code: "ream", label: "Ream", factor: 500 },
];

export const MOVEMENT_LABELS = {
  OPENING: "Opening stock", RECEIPT: "Received", SALE: "Benta", CUSTOMER_RETURN: "Return ng customer",
  SUPPLIER_RETURN: "Return sa supplier", ADJUSTMENT: "Adjustment", TRANSFER_OUT: "Transfer palabas",
  TRANSFER_IN: "Transfer papasok", COUNT_VARIANCE: "Stock count", VOID: "Void",
};

export const ADJUST_REASONS = {
  DAMAGED: "Sira / nabasa", EXPIRED: "Expired", LOST: "Nawala", FOUND: "Nakita / sobra",
  CORRECTION: "Pagtatama", OWN_USE: "Ginamit sa tindahan / bahay", OTHER: "Iba pa",
};

// Idempotency-Key para sa checkout (isang key kada subok na benta)
export const newKey = () =>
  (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
