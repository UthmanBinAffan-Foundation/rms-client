// I-print ang isang element lang (hal. resibo). Kinokopya sa nakatagong iframe para
// hindi masama ang buong page, at para tama ang lapad ng thermal paper.
//   widthMm: numero (thermal, hal. 58) o string ng @page size (hal. "A4 landscape")
export function printElement(el, widthMm = 58) {
  if (!el) return;
  if (/Android/i.test(navigator.userAgent || "")) return printInPage(el, widthMm);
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

// Android Chrome: hindi maaasahan ang print() mula sa iframe, kaya sa mismong page:
// kopya ng element sa #print-root, at itatago ang lahat ng iba habang nagpi-print.
// (Sa print dialog ng Android puwedeng piliin ang "Save as PDF".)
function printInPage(el, widthMm) {
  document.getElementById("print-root")?.remove();
  document.getElementById("print-root-style")?.remove();
  const root = document.createElement("div");
  root.id = "print-root";
  root.innerHTML = el.outerHTML;
  const style = document.createElement("style");
  style.id = "print-root-style";
  style.textContent = `
    #print-root { display: none; }
    @media print {
      @page { size: ${typeof widthMm === "number" ? `${widthMm}mm auto` : widthMm}; margin: ${typeof widthMm === "number" ? "0" : "12mm"}; }
      body > *:not(#print-root) { display: none !important; }
      #print-root { display: block !important; }
      #print-root .no-print { display: none !important; }
      html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
    }`;
  document.head.appendChild(style);
  document.body.appendChild(root);
  const cleanup = () => { root.remove(); style.remove(); window.removeEventListener("afterprint", cleanup); };
  window.addEventListener("afterprint", cleanup);
  setTimeout(() => { window.print(); setTimeout(cleanup, 60000); }, 50);
}
