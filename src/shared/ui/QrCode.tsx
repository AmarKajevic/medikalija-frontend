import { useMemo } from "react";
import qrEnc from "pdfmake/src/qrEnc.js";

// QR kod kao SVG, istim enkoderom kao u PDF-u (pdfmake), sa belom marginom od 4 modula.
export default function QrCode({ value, size = 120, label, className = "" }: { value: string; size?: number; label: string; className?: string }) {
  const svg = useMemo(() => {
    if (!value) return null;
    try {
      const node = qrEnc.measure({ qr: value, fit: 1000, eccLevel: "M" });
      const rects = node._canvas.slice(1); // prvi je pozadina
      const mod = rects[0]?.w ?? 1;
      const n = Math.round(node._width / mod);
      return { n, cells: rects.map((r) => [Math.round(r.x / mod), Math.round(r.y / mod)] as const) };
    } catch {
      return null;
    }
  }, [value]);
  if (!svg) return null;
  const q = 4; // tiha zona
  const path = svg.cells.map(([x, y]) => `M${x + q} ${y + q}h1v1h-1z`).join("");
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${svg.n + 2 * q} ${svg.n + 2 * q}`} shapeRendering="crispEdges" className={`bg-white ${className}`}>
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
