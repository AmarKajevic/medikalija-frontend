import { useMemo } from "react";
import { qrCells } from "@shared/lib/qrImage";

// QR kod kao SVG, istim enkoderom kao u PDF-u (pdfmake), sa belom marginom od 4 modula.
export default function QrCode({ value, size = 120, label, className = "" }: { value: string; size?: number; label: string; className?: string }) {
  const svg = useMemo(() => qrCells(value), [value]);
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
