// "Prepiši iz prethodne": ponovna procena, novi plan i pregled plana rade se svake godine, a tekst je
// većinom isti. Nov dokument se popunjava tekstom poslednjeg zaključenog dokumenta iste vrste, pa radnik
// ispravi samo ono što se promenilo. Čiste funkcije (bez Reacta).
import { DOC_TYPES, type DocType, type DocumentInput, type SocialDocument } from "@features/social/dossier";

/** Vrste koje se ponavljaju (prijemna procena i anamneza se rade jednom) */
const REPEATED: DocType[] = ["assessment", "support_scale", "plan", "plan_review"];

/** Poslednji zaključen dokument iste vrste (ne računajući dokument koji se upravo uređuje) */
export function previousDocument(docs: SocialDocument[], type: DocType, excludeId?: string): SocialDocument | null {
  if (!REPEATED.includes(type)) return null;
  return (
    docs
      .filter((d) => d.type === type && d.status === "final" && d._id !== excludeId)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  );
}

const blank = (v: string | undefined) => !v || !v.trim();

/**
 * Prepisuje delove prethodnog dokumenta u nov: samo u prazna polja i polja sa uobičajenim tekstom
 * (ono što je radnik već upisao ostaje). Datum i rok sledeće provere se ne prepisuju — računaju se iznova.
 */
export function carryOver(current: DocumentInput, prev: SocialDocument, type: DocType, defaults: Record<string, string> = {}): DocumentInput {
  const meta = DOC_TYPES[type];
  const sections = { ...current.sections };
  for (const { key } of meta.sections) {
    const from = prev.sections?.[key];
    if (blank(from)) continue;
    if (blank(sections[key]) || sections[key] === defaults[key]) sections[key] = from!;
  }
  const hasScale = Object.values(current.scale ?? {}).some((v) => v?.now != null || v?.expected != null);
  return {
    ...current,
    sections,
    participants: blank(current.participants) ? prev.participants : current.participants,
    // Skala podrške: polazi se od prošlih ocena (menja se samo ono što se promenilo)
    scale: meta.scale && !hasScale ? Object.fromEntries(Object.entries(prev.scale ?? {}).map(([k, v]) => [k, { now: v?.now ?? null, expected: v?.expected ?? null }])) : current.scale,
  };
}
