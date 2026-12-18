// CSV export (bukas sa Excel / Google Sheets). May BOM para tama ang ₱ at ñ sa Excel.
const esc = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// I-save ang Blob bilang file
export function saveBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
// Text na mukhang formula (=, @, +abc, -abc) → may ' sa unahan, para hindi patakbuhin ng Excel
const safe = (v) => (typeof v === "string" && /^([=@\t\r]|[+-](?![\d.]))/.test(v) ? `'${v}` : v);
// Isang CSV na magkakasunod ang mga table (Data Backup)
export function downloadCsvTables(filename, titleLines, tables) {
  const lines = [...titleLines.map((x) => esc(safe(x))), ""];
  for (const t of tables) {
    lines.push(esc(`${t.title} (${t.rows.length})`), t.columns.map(esc).join(","));
    for (const r of t.rows) lines.push(r.map((v) => esc(safe(v))).join(","));
    lines.push("");
  }
  saveBlob(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), filename);
}
export function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))];
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  saveBlob(blob, filename);
}
