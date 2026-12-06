// Premeštanje prevlačenjem na izgledu specifikacije (bez strelica i biranja širina):
// deo se spusti levo, desno, iznad ili ispod drugog dela, a širine u redu se slažu same
// (jedan deo = ceo red, dva = pola-pola, tri = po trećina).
import { isCustomKey, layoutRows, type SpecSection, type SectionWidth } from "./specTemplate";
import { partGroupOf, type SpecPart } from "./parts";

export type DropSide = "left" | "right" | "top" | "bottom";
export const MAX_IN_ROW = 3;

/** Širine u redu posle dodavanja ili uklanjanja dela */
function balance(row: SpecSection[]): SpecSection[] {
  if (row.length === 1) return [{ ...row[0]!, width: "full" }];
  if (row.length === 2) {
    const [a, b] = row as [SpecSection, SpecSection];
    // Već podešen odnos ⅔ + ⅓ ostaje
    const uneven = (a.width === "twoThirds" && b.width === "third") || (a.width === "third" && b.width === "twoThirds");
    return uneven ? row : [{ ...a, width: "half" }, { ...b, width: "half" }];
  }
  return row.map((s) => ({ ...s, width: "third" as SectionWidth }));
}

const rowsOf = (sections: SpecSection[]) => layoutRows(sections.filter((s) => s.enabled));
const flatten = (rows: SpecSection[][], all: SpecSection[]) => [...rows.flat(), ...all.filter((s) => !s.enabled)];

/** Redovi bez dela `key`; red iz kog je izašao se ponovo rasporedi */
function withoutKey(rows: SpecSection[][], key: string): SpecSection[][] {
  return rows.flatMap((r) => {
    if (!r.some((s) => s.key === key)) return [r];
    const rest = r.filter((s) => s.key !== key);
    return rest.length ? [balance(rest)] : [];
  });
}

/** Spušta deo `key` pored (levo/desno) ili iznad/ispod reda u kom je deo `target` */
export function placeBlock(sections: SpecSection[], key: string, target: string, side: DropSide): SpecSection[] {
  const moving = sections.find((s) => s.key === key);
  if (!moving || key === target) return sections;
  const rows = withoutKey(rowsOf(sections), key);
  const r = rows.findIndex((row) => row.some((s) => s.key === target));
  if (r < 0) return sections;
  const item = { ...moving, enabled: true };
  const row = rows[r]!;
  if ((side === "left" || side === "right") && row.length < MAX_IN_ROW) {
    const i = row.findIndex((s) => s.key === target) + (side === "right" ? 1 : 0);
    const next = [...row];
    next.splice(i, 0, item);
    rows[r] = balance(next);
  } else {
    // Iznad/ispod, ili red je pun: deo dobija svoj red
    rows.splice(side === "top" || side === "left" ? r : r + 1, 0, [{ ...item, width: "full" }]);
  }
  return flatten(rows, sections.filter((s) => s.key !== key));
}

/** Odnos širina u redu od dva dela: "wide" = ovaj deo ⅔, "narrow" = ⅓, "equal" = pola-pola */
export function setShare(sections: SpecSection[], key: string, share: "wide" | "equal" | "narrow"): SpecSection[] {
  const rows = rowsOf(sections);
  const row = rows.find((r) => r.some((s) => s.key === key));
  if (!row || row.length !== 2) return sections;
  const mine: SectionWidth = share === "wide" ? "twoThirds" : share === "narrow" ? "third" : "half";
  const other: SectionWidth = share === "wide" ? "third" : share === "narrow" ? "twoThirds" : "half";
  return sections.map((s) => (s.key === key ? { ...s, width: mine } : row.some((x) => x.key === s.key) ? { ...s, width: other } : s));
}

/** Deo u svoj red (cela širina), odmah ispod reda u kom je bio */
export function ownRow(sections: SpecSection[], key: string): SpecSection[] {
  const rows = rowsOf(sections);
  const row = rows.find((r) => r.some((s) => s.key === key));
  if (!row || row.length === 1) return sections;
  const last = row[row.length - 1]!.key === key ? row[0]! : row[row.length - 1]!;
  return placeBlock(sections, key, last.key, "bottom");
}

/** Sakriva deo (dodatno polje se briše); ostali u redu se rašire */
export function hideBlock(sections: SpecSection[], key: string): SpecSection[] {
  const rows = withoutKey(rowsOf(sections), key);
  const rest = sections.filter((s) => s.key !== key);
  const hidden = sections.find((s) => s.key === key);
  return [...flatten(rows, rest), ...(hidden && !isCustomKey(hidden.key) ? [{ ...hidden, enabled: false, width: "full" as SectionWidth }] : [])];
}

/** Vraća sakriven deo na kraj stranice, u svoj red */
export function showBlock(sections: SpecSection[], key: string): SpecSection[] {
  const s = sections.find((x) => x.key === key);
  if (!s) return sections;
  const rest = sections.filter((x) => x.key !== key);
  const rows = rowsOf(rest);
  return flatten([...rows, [{ ...s, enabled: true, width: "full" }]], rest);
}

/**
 * Elementi unutar dela. Redovi teksta: iznad/ispod = poseban red, levo/desno = u istom redu
 * (npr. "adresa · PIB"). Kolone, redovi tabele i potpisi: samo pre ili posle.
 */
export function placePart(section: string, parts: SpecPart[], key: string, target: string, side: DropSide): SpecPart[] {
  if (key === target) return parts;
  const moving = parts.find((p) => p.key === key);
  if (!moving) return parts;
  const group = partGroupOf(section, key);
  if (partGroupOf(section, target) !== group) return parts;

  if (group !== "line") {
    const slots = parts.map((p, i) => (partGroupOf(section, p.key) === group ? i : -1)).filter((i) => i >= 0);
    const list = slots.map((i) => parts[i]!).filter((p) => p.key !== key);
    const at = list.findIndex((p) => p.key === target) + (side === "right" || side === "bottom" ? 1 : 0);
    list.splice(at, 0, moving);
    const out = [...parts];
    slots.forEach((slot, i) => (out[slot] = list[i]!));
    return out;
  }

  // Redovi teksta kao lanci: prvi element reda + elementi "u istom redu"
  // Ako je premešten prvi element reda, sledeći postaje početak tog reda
  const chains: SpecPart[][] = [];
  let startNew = false;
  for (const p of parts) {
    if (p.key === key) {
      startNew = !p.inline;
      continue;
    }
    if (!p.inline || startNew || chains.length === 0) chains.push([{ ...p, inline: false }]);
    else chains[chains.length - 1]!.push(p);
    startNew = false;
  }
  const c = chains.findIndex((ch) => ch.some((p) => p.key === target));
  if (c < 0) return parts;
  const chain = chains[c]!;
  if (side === "top" || side === "bottom") chains.splice(side === "top" ? c : c + 1, 0, [moving]);
  else {
    const j = chain.findIndex((p) => p.key === target) + (side === "right" ? 1 : 0);
    chain.splice(j, 0, moving);
  }
  return chains.flatMap((ch) => ch.map((p, i) => ({ ...p, inline: i > 0 })));
}
