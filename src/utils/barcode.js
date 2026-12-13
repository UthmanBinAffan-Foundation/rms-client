// ============================================================================
// Pag-drawing ng barcode bilang SVG (walang library, walang download).
//   EAN-13: 13 numero na tama ang check digit (barcode ng pabrika at ang
//           kusang "20…" ng app). Ang 12 numero (UPC-A) ay ginagawang EAN-13.
//   Code 128: lahat ng iba (letra, gitling, ibang haba).
// ============================================================================

// ---- EAN-13 ----
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((c) => [...c].map((b) => (b === "1" ? "0" : "1")).join(""));
const G = R.map((c) => [...c].reverse().join(""));
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
export const EAN = { L, G, R, PARITY };

export const ean13Check = (d12) => String((10 - ([...d12].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

export function asEan13(code) {
  const s = String(code || "").trim();
  const c = /^\d{12}$/.test(s) ? `0${s}` : s; // UPC-A → EAN-13
  return /^\d{13}$/.test(c) && ean13Check(c.slice(0, 12)) === c[12] ? c : null;
}

// "1" = itim, "0" = puti; 95 na module
export function ean13Bits(code) {
  const d = [...code].map(Number);
  let bits = "101";
  for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === "L" ? L : G)[d[i]];
  bits += "01010";
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  return `${bits}101`;
}

// ---- Code 128 (set B: ASCII 32–126) ----
export const C128 = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];
const START_B = 104;
const STOP = 106;

export const code128Ok = (s) => /^[\x20-\x7e]{1,40}$/.test(s);

export function code128Bits(text) {
  const vals = [START_B, ...[...text].map((ch) => ch.charCodeAt(0) - 32)];
  const check = vals.reduce((s, v, i) => s + v * (i || 1), 0) % 103;
  let bits = "";
  for (const v of [...vals, check, STOP]) {
    [...C128[v]].forEach((w, i) => { bits += (i % 2 ? "0" : "1").repeat(Number(w)); });
  }
  return bits;
}

// ---- SVG ----
// Ibinabalik ang { svg, text, kind } o null kung hindi kayang i-encode.
// Ang laki ay nakatakda sa CSS (width:100%), kaya lumalapad o kumikitid ayon sa label.
export function barcodeSvg(code, { height = 50 } = {}) {
  const ean = asEan13(code);
  const s = String(code || "").trim();
  let bits;
  let kind;
  if (ean) { bits = ean13Bits(ean); kind = "EAN13"; }
  else if (code128Ok(s)) { bits = code128Bits(s); kind = "CODE128"; }
  else return null;
  const quiet = 10; // puting palugit sa gilid para mabasa ng scanner
  const w = bits.length + quiet * 2;
  let rects = "";
  for (let i = 0; i < bits.length;) {
    if (bits[i] === "1") {
      let j = i;
      while (bits[j] === "1") j++;
      rects += `<rect x="${i + quiet}" y="0" width="${j - i}" height="${height}"/>`;
      i = j;
    } else i++;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000" role="img" aria-label="Barcode ${s}">${rects}</svg>`;
  return { svg, text: ean || s, kind };
}
