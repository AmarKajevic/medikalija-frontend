import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Pun tekst u oblačiću, ali SAMO kad je tekst stvarno skraćen (…): kratki nazivi ne dobijaju
// suvišan oblačić. Radi na prelazak mišem i na fokus tastaturom, posle kratkog zadržavanja
// (kao u Linear-u, Notion-u, GitHub-u), iznad teksta, a ispod ako gore nema mesta.
// Oblačić se crta u <body>, pa ga ne seče kartica ili dijalog sa overflow-hidden.

const SHOW_DELAY = 350;
const GAP = 8;
const EDGE = 8;

type Position = { left: number; top: number; above: boolean };

const isOverflowing = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;

/**
 * Za bilo koji element (i `<input>`): vraća ref, događaje za element i oblačić za prikaz.
 * `text` = pun tekst; oblačić se pokazuje samo kad element ne može da ga prikaže ceo.
 */
export function useOverflowTooltip<T extends HTMLElement>(text: string | undefined) {
  const ref = useRef<T>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const [pos, setPos] = useState<Position | null>(null);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPos(null);
  }, []);

  const show = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el || !text || !isOverflowing(el)) return;
      const r = el.getBoundingClientRect();
      // Prvo iznad; ako nema mesta (vrh ekrana), ispod
      const above = r.top > 64;
      setPos({ left: r.left + r.width / 2, top: above ? r.top - GAP : r.bottom + GAP, above });
    }, SHOW_DELAY);
  }, [text]);

  // Oblačić ne sme da izađe van ekrana levo ili desno
  useEffect(() => {
    const tip = tipRef.current;
    if (!pos || !tip) return;
    const w = tip.offsetWidth;
    const left = Math.min(Math.max(pos.left - w / 2, EDGE), window.innerWidth - w - EDGE);
    tip.style.left = `${left}px`;
  }, [pos]);

  // Pomeranje stranice ili Escape sklanja oblačić (ne ostaje da lebdi na pogrešnom mestu)
  useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", onKey);
    };
  }, [pos, hide]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handlers = {
    onMouseEnter: show,
    onMouseLeave: hide,
    onFocus: show,
    onBlur: hide,
    "aria-describedby": pos ? id : undefined,
  };

  const tooltip =
    pos && text
      ? createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            style={{ position: "fixed", top: pos.top, left: pos.left, transform: pos.above ? "translateY(-100%)" : undefined }}
            className="pointer-events-none z-[100000] max-w-sm whitespace-normal break-words rounded-lg bg-gray-900 px-3 py-2 text-sm leading-snug text-white shadow-theme-lg dark:bg-gray-100 dark:text-gray-900"
          >
            {text}
          </div>,
          document.body
        )
      : null;

  return { ref, handlers, tooltip };
}
