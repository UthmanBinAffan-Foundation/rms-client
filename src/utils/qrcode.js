// ============================================================================
// Maliit na QR code generator (walang library). Byte mode, error correction M
// (~15% ng sira ay nababasa pa), version 1–6 (hanggang 106 na letra/numero;
// ang code ng produkto ay hanggang 40). Ginagamit sa label at sa preview ng form.
// ============================================================================

// Version → [kabuuang codewords, EC codewords kada block, bilang ng block] (level M)
const SPEC = { 1: [26, 10, 1], 2: [44, 16, 1], 3: [70, 26, 1], 4: [100, 18, 2], 5: [134, 24, 2], 6: [172, 16, 4] };
const ALIGN = { 2: 18, 3: 22, 4: 26, 5: 30, 6: 34 }; // gitna ng nag-iisang alignment pattern (v2–6)

// ---- Galois field GF(256), polynomial 0x11d ----
const EXP = new Array(512);
const LOG = new Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGenerator(n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}
function rsRemainder(data, n) {
  const gen = rsGenerator(n);
  const res = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const c = res[i];
    if (c) for (let j = 0; j < gen.length; j++) res[i + j] ^= mul(gen[j], c);
  }
  return res.slice(data.length);
}

const utf8 = (s) => [...new TextEncoder().encode(s)];

function codewords(bytes, version) {
  const [total, ecPer, blocks] = SPEC[version];
  const dataLen = total - ecPer * blocks;
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(0b0100, 4); // byte mode
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, dataLen * 8 - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataLen; pad ^= 0xec ^ 0x11) data.push(pad);
  // Hatiin sa pantay na block (pantay ang laki sa v1–6 level M), tapos i-interleave
  const per = dataLen / blocks;
  const dBlocks = [];
  for (let b = 0; b < blocks; b++) dBlocks.push(data.slice(b * per, (b + 1) * per));
  const eBlocks = dBlocks.map((d) => rsRemainder(d, ecPer));
  const out = [];
  for (let i = 0; i < per; i++) dBlocks.forEach((d) => out.push(d[i]));
  for (let i = 0; i < ecPer; i++) eBlocks.forEach((e) => out.push(e[i]));
  return out;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// Format bits: level M (00) + mask, BCH(15,5), XOR 0x5412
function formatBits(mask) {
  const d = (0b00 << 3) | mask;
  let r = d << 10;
  for (let i = 14; i >= 10; i--) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
  return ((d << 10) | r) ^ 0x5412;
}

function build(version, cw, mask) {
  const n = 17 + version * 4;
  const m = Array.from({ length: n }, () => new Array(n).fill(0));
  const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r, c, v) => { m[r][c] = v ? 1 : 0; fixed[r][c] = true; };

  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const rr = r0 + r, cc = c0 + c;
      if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
      const inRing = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6);
      const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      set(rr, cc, inRing || inCore);
    }
  };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  if (ALIGN[version]) {
    const a = ALIGN[version];
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(a + r, a + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  }
  // Format area (pansamantala) at dark module
  for (let i = 0; i < 9; i++) { if (!fixed[8][i]) set(8, i, 0); if (!fixed[i][8]) set(i, 8, 0); }
  for (let i = 0; i < 8; i++) { set(8, n - 1 - i, 0); set(n - 1 - i, 8, 0); }
  set(n - 8, 8, 1);

  // Data: zigzag mula sa kanang-ibaba, dalawang column kada hakbang
  const bits = cw.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >>> i) & 1));
  let k = 0;
  let up = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col = 5;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (fixed[r][c]) continue;
        const bit = k < bits.length ? bits[k++] : 0;
        m[r][c] = bit ^ (MASKS[mask](r, c) ? 1 : 0);
      }
    }
    up = !up;
  }

  // Totoong format bits
  const f = formatBits(mask);
  const fb = (i) => (f >>> i) & 1;
  for (let i = 0; i <= 5; i++) m[8][i] = fb(14 - i);
  m[8][7] = fb(8); m[8][8] = fb(7); m[7][8] = fb(6);
  for (let i = 9; i <= 14; i++) m[14 - i][8] = fb(14 - i);
  for (let i = 0; i <= 7; i++) m[n - 1 - i][8] = fb(14 - i);
  for (let i = 8; i <= 14; i++) m[8][n - 15 + i] = fb(14 - i);
  return m;
}

// Penalty ayon sa pamantayan (para piliin ang pinakamadaling basahing mask)
function penalty(m) {
  const n = m.length;
  let p = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b < n; b++) {
        const cur = pass ? m[b][a] : m[a][b];
        const prev = pass ? m[b - 1][a] : m[a][b - 1];
        if (cur === prev) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      if (run >= 5) p += run - 2;
      for (let b = 0; b + 10 < n; b++) {
        const seq = Array.from({ length: 11 }, (_, i) => (pass ? m[b + i][a] : m[a][b + i])).join("");
        if (seq === "10111010000" || seq === "00001011101") p += 40;
      }
    }
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    const v = m[r][c];
    if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3;
  }
  const dark = m.flat().filter(Boolean).length;
  p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return p;
}

// Matrix ng QR (1 = itim), o null kung masyadong mahaba
export function qrMatrix(text) {
  const bytes = utf8(String(text ?? ""));
  if (!bytes.length) return null;
  const version = [1, 2, 3, 4, 5, 6].find((v) => bytes.length <= SPEC[v][0] - SPEC[v][1] * SPEC[v][2] - 2);
  if (!version) return null;
  const cw = codewords(bytes, version);
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const m = build(version, cw, mask);
    const p = penalty(m);
    if (!best || p < best.p) best = { m, p };
  }
  return best.m;
}

// SVG ng QR (parisukat, may 4-module na puting palugit). { svg, text } o null.
export function qrSvg(text) {
  const m = qrMatrix(String(text ?? "").trim());
  if (!m) return null;
  const q = 4;
  const n = m.length + q * 2;
  let d = "";
  m.forEach((row, r) => row.forEach((v, c) => { if (v) d += `M${c + q} ${r + q}h1v1h-1z`; }));
  const s = String(text).trim();
  const esc = s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code ${esc}"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  return { svg, text: s };
}
