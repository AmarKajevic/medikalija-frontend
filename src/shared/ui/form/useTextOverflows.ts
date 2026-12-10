import { RefObject, useLayoutEffect, useState } from "react";

/**
 * Da li tekst ne staje u polje (npr. izabran dug naziv leka u polju za pretragu).
 * Tada se pun naziv ispisuje ispod polja, da se ne vidi samo početak.
 */
export function useTextOverflows(ref: RefObject<HTMLElement | null>, text: string | undefined) {
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !text) {
      setOver(false);
      return;
    }
    const check = () => setOver(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [ref, text]);
  return over;
}
