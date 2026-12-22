// ============================================================================
// Offline na kuwenta ng presyo — KAPAREHO ng priceCart sa backend
// (retail-api/src/services/posService.js). Kapag binago ang isa, baguhin din ito.
// Integer centavos (…C) at milli-units (…M) lang.
// ============================================================================

const divRound = (num, den) => {
  const sign = Math.sign(num) * Math.sign(den) || 1;
  const a = Math.abs(num), b = Math.abs(den);
  return sign * Math.floor((a * 2 + b) / (2 * b));
};
const lineTotalC = (priceC, qtyM) => divRound(priceC * qtyM, 1000);
const parseScaled = (value, scale) => {
  if (value === null || value === undefined || value === "") return null;
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!m || (m[2] || "").length > scale) return null;
  return Number(m[1]) * 10 ** scale + Number(((m[2] || "") + "0".repeat(scale)).slice(0, scale) || 0);
};
const allocate = (total, weights) => {
  const W = weights.reduce((a, b) => a + b, 0);
  const out = weights.map(() => 0);
  if (!total || !W) return out;
  const exact = weights.map((w) => (total * w) / W);
  for (let i = 0; i < out.length; i++) out[i] = Math.floor(exact[i]);
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rem > 0; k = (k + 1) % order.length, rem--) out[order[k][1]]++;
  return out;
};
const fail = (message) => { throw Object.assign(new Error(message), { offline: true }); };

// body: { lines: [{ product, unit, qty, discount, price }], discount }  (price = pinalitang presyo, optional)
// getProduct(id) → produkto mula sa lokal na catalog
export const priceCartLocal = (body, getProduct, pricing, isAdmin) => {
  const raw = body?.lines || [];
  if (!raw.length) fail("Walang laman ang cart.");
  const lines = raw.map((l, i) => {
    const p = getProduct(l.product);
    if (!p) fail(`Wala sa offline na listahan ang produkto sa linya ${i + 1}.`);
    const unit = p.units.find((u) => u.code === (l.unit || p.baseUnit.code));
    if (!unit) fail(`Hindi ibinebenta ang ${p.name} kada ${l.unit}.`);
    const enteredM = parseScaled(l.qty, 3);
    if (!enteredM || enteredM < 1) fail(`Invalid na dami ng ${p.name}.`);
    const prod = enteredM * unit.factorM;
    if (prod % 1000 !== 0 || (!p.allowFraction && (prod / 1000) % 1000 !== 0)) fail(`Hindi pwedeng may fraction ang ${p.baseUnit.label} ng ${p.name}.`);
    const wholesale = !!pricing?.wholesalePricing && unit.wholesalePriceC > 0 && unit.wholesaleMinQtyM > 0 && enteredM >= unit.wholesaleMinQtyM;
    const defaultPriceC = wholesale ? unit.wholesalePriceC : unit.priceC;
    const hasPrice = l.price !== undefined && l.price !== null && l.price !== "";
    const wantedC = hasPrice ? parseScaled(l.price, 2) : defaultPriceC;
    if (hasPrice && !(wantedC >= 1)) fail(`Invalid na halaga ng presyo ng ${p.name}.`);
    const priceC = wantedC;
    const customPrice = priceC !== defaultPriceC;
    const grossC = lineTotalC(priceC, enteredM);
    const discountC = parseScaled(l.discount, 2) || 0;
    if (discountC > grossC) fail(`Lampas sa halaga ang discount ng ${p.name}.`);
    return {
      product: p._id, nameSnapshot: p.name, sku: p.sku || "", baseUnit: p.baseUnit.code,
      unitCode: unit.code, unitLabel: unit.label, factorM: unit.factorM, qtyM: enteredM, baseQtyM: prod / 1000,
      origPriceC: unit.priceC, defaultPriceC, priceC, wholesale: wholesale && !customPrice, customPrice, grossC, discountC, lineTotalC: grossC - discountC,
    };
  });
  const grossC = lines.reduce((a, l) => a + l.grossC, 0);
  const lineDiscountC = lines.reduce((a, l) => a + l.discountC, 0);
  const subtotalC = grossC - lineDiscountC;
  const discountC = parseScaled(body.discount, 2) || 0;
  if (discountC > subtotalC) fail("Lampas sa halaga ang discount.");
  const shares = allocate(discountC, lines.map((l) => l.lineTotalC));
  lines.forEach((l, i) => { l.txnDiscountC = shares[i]; l.netTotalC = l.lineTotalC - shares[i]; });
  const totalDiscountC = lineDiscountC + discountC;
  const maxDiscountC = Math.floor((grossC * Math.round((pricing?.cashierMaxDiscountPct || 0) * 100)) / 10000);
  const needsApproval = totalDiscountC > 0 && !isAdmin && totalDiscountC > maxDiscountC;
  return { lines, grossC, lineDiscountC, subtotalC, discountC, totalC: subtotalC - discountC, totalDiscountC, maxDiscountC, needsApproval, offline: true };
};
