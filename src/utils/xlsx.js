// ============================================================================
// Maliit na Excel (.xlsx) reader at writer, walang library.
// Ang .xlsx ay ZIP ng mga XML file. Binabasa: ang UNANG sheet (shared strings,
// inline strings, numero, true/false). Isinusulat: isang sheet (para sa template).
// Ang lumang .xls (Excel 97–2003) ay hindi suportado: i-Save As muna bilang .xlsx.
// ============================================================================

const td = new TextDecoder();
const te = new TextEncoder();
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflateRaw(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ZIP → Map(pangalan → function na nagbabalik ng laman bilang text)
function readZip(buf) {
  const b = new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Hindi Excel (.xlsx) ang file. Kung luma (.xls), buksan sa Excel at i-Save As bilang .xlsx.");
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10);
    const size = u32(b, p + 20);
    const nameLen = u16(b, p + 28), extraLen = u16(b, p + 30), commentLen = u16(b, p + 32);
    const local = u32(b, p + 42);
    const name = td.decode(b.subarray(p + 46, p + 46 + nameLen));
    files.set(name, async () => {
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      const raw = b.subarray(start, start + size);
      if (method === 0) return td.decode(raw);
      if (method === 8) return td.decode(await inflateRaw(raw));
      throw new Error("Hindi suportadong compression sa Excel file.");
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const parseXml = (s) => new DOMParser().parseFromString(s, "application/xml");
const byTag = (node, tag) => [...node.getElementsByTagName("*")].filter((e) => e.localName === tag);
const textOf = (node) => byTag(node, "t").map((t) => t.textContent).join("");

// "C12" → 2 (index ng column)
function colIndex(ref) {
  const letters = String(ref || "").match(/^[A-Z]+/i)?.[0].toUpperCase() || "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
// Numero mula sa Excel (hal. 15.300000000000001 → "15.3"); malalaking buong numero (barcode) ay buo
const cleanNum = (v) => {
  const x = Number(v);
  if (!Number.isFinite(x)) return v;
  if (Number.isInteger(x)) return BigInt(Math.round(x)).toString();
  return String(Number(x.toPrecision(12)));
};

// Basahin ang unang sheet ng .xlsx → array ng row (array ng text)
export async function readXlsx(file) {
  const files = readZip(await file.arrayBuffer());
  const get = async (name) => (files.has(name) ? files.get(name)() : null);

  // Unang sheet ayon sa workbook (hindi laging sheet1.xml)
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wb = await get("xl/workbook.xml");
  const rels = await get("xl/_rels/workbook.xml.rels");
  if (wb && rels) {
    const first = byTag(parseXml(wb), "sheet")[0];
    const rid = first && [...first.attributes].find((a) => a.localName === "id")?.value;
    const rel = byTag(parseXml(rels), "Relationship").find((r) => r.getAttribute("Id") === rid);
    const target = rel?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const sheetXml = await get(sheetPath);
  if (!sheetXml) throw new Error("Walang sheet na mabasa sa Excel file.");

  const ssXml = await get("xl/sharedStrings.xml");
  const shared = ssXml ? byTag(parseXml(ssXml), "si").map(textOf) : [];

  const rows = [];
  for (const row of byTag(parseXml(sheetXml), "row")) {
    const r = Number(row.getAttribute("r")) - 1;
    const out = [];
    let next = 0;
    for (const c of byTag(row, "c")) {
      const ref = c.getAttribute("r");
      const ci = ref ? colIndex(ref) : next;
      next = ci + 1;
      const type = c.getAttribute("t");
      const v = byTag(c, "v")[0]?.textContent ?? "";
      let val;
      if (type === "s") val = shared[Number(v)] ?? "";
      else if (type === "inlineStr") val = textOf(c);
      else if (type === "b") val = v === "1" ? "TRUE" : "FALSE";
      else if (type === "str" || type === "e") val = v;
      else val = v === "" ? "" : cleanNum(v);
      out[ci] = val;
    }
    rows[Number.isFinite(r) && r >= 0 ? r : rows.length] = Array.from(out, (x) => x ?? "");
  }
  return Array.from(rows, (x) => x || []).filter((r) => r.some((c) => String(c).trim()));
}

// Rows → CSV text (para sa preview at sa parehong import)
export const rowsToCsv = (rows) =>
  rows.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n");

// ---------------------------------------------------------------- writer
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (d) => { let c = 0xffffffff; for (const x of d) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// ZIP na walang compression (maliit lang ang template)
function zip(entries) {
  const parts = [], central = [];
  let offset = 0;
  const le = (n, bytes) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 0xff);
  for (const { name, data } of entries) {
    const nm = te.encode(name), crc = crc32(data);
    const common = [...le(20, 2), ...le(0x0800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nm.length, 2), ...le(0, 2)];
    const local = new Uint8Array([...le(0x04034b50, 4), ...common, ...nm]);
    parts.push(local, data);
    central.push(new Uint8Array([...le(0x02014b50, 4), ...le(20, 2), ...common, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(offset, 4), ...nm]));
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array([...le(0x06054b50, 4), 0, 0, 0, 0, ...le(entries.length, 2), ...le(entries.length, 2), ...le(cdSize, 4), ...le(offset, 4), 0, 0]);
  return new Blob([...parts, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const escX = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const colName = (i) => { let s = ""; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

// Isang sheet: unang row = header (bold, naka-freeze). Ang text na mukhang numero pero
// may 0 sa unahan o mahaba (hal. barcode) ay text, para hindi masira sa Excel.
// textCols: mga column na naka-format bilang Text (hal. barcode: walang 4.8E+12, hindi nawawala ang 0 sa unahan)
export function writeXlsx(rows, { sheetName = "Products", widths = [], textCols = [] } = {}) {
  const cell = (v, r, c) => {
    const ref = `${colName(c)}${r + 1}`;
    const style = r === 0 ? ' s="1"' : textCols.includes(c) ? ' s="2"' : "";
    if (v === "" || v === null || v === undefined) return "";
    if (typeof v === "number" || (/^-?\d+(\.\d+)?$/.test(String(v)) && !/^0\d/.test(String(v)) && String(v).length < 12))
      return `<c r="${ref}"${style}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escX(v)}</t></is></c>`;
  };
  const sheetRows = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join("")}</row>`).join("");
  const nCols = Math.max(widths.length, ...textCols.map((c) => c + 1));
  const cols = nCols ? `<cols>${Array.from({ length: nCols }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${widths[i] || 10}" customWidth="1"${textCols.includes(i) ? ' style="2"' : ""}/>`).join("")}</cols>` : "";
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const rns = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ${ns} ${rns}><sheets><sheet name="${escX(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet ${ns}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  return zip(Object.entries(files).map(([name, s]) => ({ name, data: te.encode(s) })));
}
