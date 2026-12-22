import { useEffect, useRef, useState } from "react";
import { focusField, type ProfileTab } from "./fieldTargets";

/**
 * Skok na polje u unosu korisnika: prebaci karticu, sačekaj da se iscrta, pa skroluj, fokusiraj i
 * istakni polje. `ref` ide na formu (koren u kom se traži polje).
 */
export function useFieldJump(setTab: (tab: ProfileTab) => void) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState<{ key: string; tab: ProfileTab; at: number } | null>(null);

  useEffect(() => {
    if (!pending) return;
    // Dva okvira: prvi iscrtava novu karticu, drugi ima raspored za skrol
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        focusField(ref.current, pending.key, pending.tab);
        setPending(null);
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [pending]);

  const jump = (tab: ProfileTab, key?: string) => {
    setTab(tab);
    if (key) setPending({ key, tab, at: Date.now() });
  };
  return { ref, jump };
}
