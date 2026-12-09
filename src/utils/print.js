// I-print ang isang element lang (hal. resibo). Kinokopya sa nakatagong iframe para
// hindi masama ang buong page, at para tama ang lapad ng thermal paper.
//   widthMm: numero (thermal, hal. 58) o string ng @page size (hal. "A4 landscape")
export function printElement(el, widthMm = 58) {
  if (!el) return;
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const styles = [...document.querySelectorAll("style, link[rel=stylesheet]")].map((n) => n.outerHTML).join("");
  const doc = iframe.contentDocument;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head>${styles}<style>
    @page { size: ${typeof widthMm === "number" ? `${widthMm}mm auto` : widthMm}; margin: ${typeof widthMm === "number" ? "0" : "12mm"}; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .no-print { display: none !important; }
  </style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  const go = () => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 1000);
  };
  if (doc.readyState === "complete") setTimeout(go, 100);
  else iframe.onload = go;
}
