import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

// Prevlačenje mišem i prstom (Pointer Events), bez biblioteke:
// - mišem: drag počinje kad se pomeri ~6 px (običan klik ostaje klik);
// - prstom: drži prst ~0,35 s pa prevuci (kratak potez i dalje skroluje stranu);
// - cilj je element sa istim `data-drag-scope`; strana (levo/desno/gore/dole) je najbliža ivica
//   od onih koje cilj dozvoljava (`data-drop-sides`, npr. "tblr").

export type Side = "left" | "right" | "top" | "bottom";
export interface DragState {
  scope: string;
  key: string;
  label: string;
  x: number;
  y: number;
  target: { key: string; side: Side } | null;
}

const SIDE_OF: Record<string, Side> = { l: "left", r: "right", t: "top", b: "bottom" };

function findTarget(x: number, y: number, scope: string, self: string): DragState["target"] {
  for (const el of document.elementsFromPoint(x, y)) {
    const node = (el as HTMLElement).closest?.(`[data-drag-scope="${scope.replace(/"/g, "")}"]`) as HTMLElement | null;
    if (!node) continue;
    const key = node.dataset.dragKey!;
    if (key === self) return null;
    const sides = (node.dataset.dropSides ?? "").split("").map((c) => SIDE_OF[c]).filter(Boolean) as Side[];
    if (!sides.length) continue;
    const r = node.getBoundingClientRect();
    const dist: Record<Side, number> = { left: x - r.left, right: r.right - x, top: y - r.top, bottom: r.bottom - y };
    const side = sides.reduce((a, b) => (dist[b] < dist[a] ? b : a));
    return { key, side };
  }
  return null;
}

export function usePointerDrag(onDrop: (scope: string, key: string, target: { key: string; side: Side }) => void) {
  const [state, setState] = useState<DragState | null>(null);
  const live = useRef<DragState | null>(null);
  const pending = useRef<{ scope: string; key: string; label: string; x: number; y: number; timer?: number; touch: boolean } | null>(null);
  const suppressClick = useRef(false);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;

  const update = (s: DragState | null) => {
    live.current = s;
    setState(s);
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = pending.current;
      if (!live.current && p) {
        const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if (p.touch) {
          // Prst se pomerio pre zadržavanja: to je skrolovanje
          if (moved > 10) {
            window.clearTimeout(p.timer);
            pending.current = null;
          }
          return;
        }
        if (moved < 6) return;
        update({ scope: p.scope, key: p.key, label: p.label, x: e.clientX, y: e.clientY, target: null });
      }
      const s = live.current;
      if (!s) return;
      update({ ...s, x: e.clientX, y: e.clientY, target: findTarget(e.clientX, e.clientY, s.scope, s.key) });
    };
    // Automatsko skrolovanje dok se deo drži uz gornju ili donju ivicu (i kad miš miruje)
    const scroller = window.setInterval(() => {
      const s = live.current;
      if (!s) return;
      const edge = 80;
      const dy = s.y < edge ? -Math.ceil((edge - s.y) / 5) : s.y > window.innerHeight - edge ? Math.ceil((s.y - (window.innerHeight - edge)) / 5) : 0;
      if (!dy) return;
      window.scrollBy(0, dy);
      update({ ...s, target: findTarget(s.x, s.y, s.scope, s.key) });
    }, 30);
    const up = () => {
      const p = pending.current;
      if (p?.timer) window.clearTimeout(p.timer);
      pending.current = null;
      const s = live.current;
      if (!s) return;
      update(null);
      suppressClick.current = true;
      window.setTimeout(() => (suppressClick.current = false), 0);
      if (s.target) dropRef.current(s.scope, s.key, s.target);
    };
    const cancelKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && live.current) update(null);
    };
    // Dok se prevlači prstom, strana se ne skroluje
    const touchMove = (e: TouchEvent) => {
      if (live.current) e.preventDefault();
    };
    // Klik koji završava prevlačenje ne sme da otvori izmenu
    const click = (e: MouseEvent) => {
      if (suppressClick.current) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick.current = false;
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", cancelKey);
    window.addEventListener("touchmove", touchMove, { passive: false });
    window.addEventListener("click", click, true);
    return () => {
      window.clearInterval(scroller);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", cancelKey);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("click", click, true);
    };
  }, []);

  /** Svojstva za element koji se prevlači i na koji se spušta */
  const bind = useCallback(
    (scope: string, key: string, sides: string, label = "") => ({
      "data-drag-scope": scope,
      "data-drag-key": key,
      "data-drop-sides": sides,
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        // Unutrašnji element (npr. red u zaglavlju) ima prednost nad delom oko njega
        e.stopPropagation();
        const touch = e.pointerType === "touch";
        const p = { scope, key, label, x: e.clientX, y: e.clientY, touch, timer: undefined as number | undefined };
        if (touch) {
          p.timer = window.setTimeout(() => {
            if (pending.current === p) {
              navigator.vibrate?.(30);
              update({ scope, key, label, x: p.x, y: p.y, target: null });
            }
          }, 350);
        }
        pending.current = p;
      },
    }),
    []
  );

  const dropSide = useCallback((scope: string, key: string) => (state && state.scope === scope && state.target?.key === key ? state.target.side : null), [state]);
  const isDragging = useCallback((scope: string, key: string) => !!state && state.scope === scope && state.key === key, [state]);

  return { state, bind, dropSide, isDragging };
}
