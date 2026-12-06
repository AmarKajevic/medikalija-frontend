import qrEnc from "pdfmake/src/qrEnc.js";

// QR kod istim enkoderom kao u PDF-u (pdfmake): matrica polja i PNG slika za čuvanje.

/** Popunjena polja QR koda kao [x, y] i broj polja po strani (bez tihe zone) */
export function qrCells(value: string): { n: number; cells: Array<readonly [number, number]> } | null {
  if (!value) return null;
  try {
    const node = qrEnc.measure({ qr: value, fit: 1000, eccLevel: "M" });
    const rects = node._canvas.slice(1); // prvi je pozadina
    const mod = rects[0]?.w ?? 1;
    return { n: Math.round(node._width / mod), cells: rects.map((r) => [Math.round(r.x / mod), Math.round(r.y / mod)] as const) };
  } catch {
    return null;
  }
}

/** PNG (data URL) sa belom marginom od 4 polja i natpisom ispod (npr. "NBS IPS QR") */
export function qrPng(value: string, opts: { scale?: number; caption?: string } = {}): string | null {
  const qr = qrCells(value);
  if (!qr) return null;
  const scale = opts.scale ?? 12;
  const q = 4;
  const side = (qr.n + 2 * q) * scale;
  const captionH = opts.caption ? Math.round(scale * 3.5) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side + captionH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (const [x, y] of qr.cells) ctx.fillRect((x + q) * scale, (y + q) * scale, scale, scale);
  if (opts.caption) {
    ctx.font = `bold ${Math.round(scale * 1.8)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(opts.caption, side / 2, side + captionH * 0.45);
  }
  return canvas.toDataURL("image/png");
}
