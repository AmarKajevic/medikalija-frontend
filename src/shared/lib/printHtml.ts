// Štampa malog dokumenta (npr. spisak) bez otvaranja novog prozora: skriveni iframe sa HTML-om,
// pa standardni prozor za štampu pregledača.
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const escapeHtml = escape;

export function printHtml(title: string, bodyHtml: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(`<!doctype html><html lang="sr"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24mm 18mm;font-size:12pt}
    h1{font-size:18pt;margin:0 0 4mm} .meta{margin:0 0 6mm;color:#333}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #999;padding:2.5mm 3mm;text-align:left}
    th{background:#f2f2f2} td.qty{width:30mm} td.ok{width:18mm}
    .sign{margin-top:16mm;display:flex;justify-content:space-between;gap:12mm} .sign span{flex:1;border-top:1px solid #333;padding-top:2mm;font-size:10pt}
  </style></head><body>${bodyHtml}</body></html>`);
  doc.close();
  const win = frame.contentWindow!;
  const cleanup = () => setTimeout(() => frame.remove(), 500);
  win.addEventListener("afterprint", cleanup);
  setTimeout(() => {
    win.focus();
    win.print();
    // Neki pregledači ne javljaju "afterprint"
    setTimeout(() => frame.isConnected && frame.remove(), 60_000);
  }, 50);
}
