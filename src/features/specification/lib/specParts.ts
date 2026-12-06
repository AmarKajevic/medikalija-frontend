// Elementi delova šablona pretvoreni u ono što se štampa: redovi teksta (sa logom i QR kodom
// na svom mestu), kolone i redovi tabela. Isto za PDF i za pregled na mreži.
import { fillLine, fillTitle, type FillVars } from "@entities/spec-template/specTemplate";
import { partDef, partGroupOf, partLabel, type PartColor, type PartSize, type SpecPart } from "@entities/spec-template/parts";
import type { MoneyRow } from "./specDocument";

export interface LineRun {
  key: string;
  text: string;
  size: PartSize;
  bold: boolean;
  italic: boolean;
  color: PartColor;
  /** Samo u uređivaču: polje nije upisano, prikazuje se bledo da bi moglo da se klikne */
  empty?: boolean;
}

/** "code" = QR kod za pregled na mreži, "pay" = QR kod za plaćanje (NBS IPS QR) */
export type ResolvedLine = { kind: "text"; runs: LineRun[] } | { kind: "logo" | "code" | "pay"; size: PartSize; key: string };

/**
 * Redovi teksta redom; element "u istom redu" se nadovezuje na prethodni (i kad je prethodni
 * prazan ostaje u svom lancu, pa npr. mesto bez adrese ne prelazi u red podnaslova).
 */
export function resolveLines(section: string, parts: SpecPart[], vars: FillVars, opts: { showEmpty?: boolean } = {}): ResolvedLine[] {
  const lines: ResolvedLine[] = [];
  let chain: { kind: "text"; runs: LineRun[] } | null = null;
  for (const p of parts) {
    if (partGroupOf(section, p.key) !== "line") continue;
    // Sakriven element koji počinje red završava i prethodni red
    if (!p.enabled) {
      if (!p.inline) chain = null;
      continue;
    }
    const def = partDef(section, p.key);
    if (def?.noText) {
      lines.push({ kind: p.key === "code" ? "code" : p.key === "pay" ? "pay" : "logo", size: p.size, key: p.key });
      chain = null;
      continue;
    }
    let text = fillLine(p.text, vars);
    if (!p.inline) chain = null;
    const empty = !text;
    if (empty) {
      if (!opts.showEmpty) continue;
      text = `${partLabel(section, p)} (nije upisano)`;
    }
    const run: LineRun = { key: p.key, text, size: p.size, bold: p.bold, italic: p.italic, color: p.color, ...(empty ? { empty } : {}) };
    if (chain) chain.runs.push(run);
    else {
      chain = { kind: "text", runs: [run] };
      lines.push(chain);
    }
  }
  return lines;
}

export interface ResolvedColumn {
  key: string;
  label: string;
}

/** Vidljive kolone tabele redom (reč "ili" između valuta nije kolona) */
export function resolveColumns(section: string, parts: SpecPart[], vars: FillVars): ResolvedColumn[] {
  return parts
    .filter((p) => (p.enabled || partDef(section, p.key)?.required) && partGroupOf(section, p.key) === "column" && p.key !== "or")
    .map((p) => ({ key: p.key, label: fillTitle(p.text, vars).trim() }));
}

/** Reč između valuta u zaglavlju ("RSD ili EUR"), prazno = bez nje */
export function orWord(parts: SpecPart[]): string {
  const p = parts.find((x) => x.key === "or");
  return p?.enabled ? p.text.trim() : "";
}

/** Redovi obračuna redom iz šablona, sa nazivima iz šablona; isključeni se ne štampaju */
export function resolveRows(section: string, parts: SpecPart[], rows: MoneyRow[], vars: FillVars): MoneyRow[] {
  const byKey = new Map(rows.map((r) => [r.key ?? r.label, r]));
  const out: MoneyRow[] = [];
  for (const p of parts) {
    if (partGroupOf(section, p.key) !== "row") continue;
    const row = byKey.get(p.key);
    byKey.delete(p.key);
    if (!row || !(p.enabled || partDef(section, p.key)?.required)) continue;
    const label = p.text.trim() ? fillTitle(p.text, vars).trim() : row.label;
    out.push({ ...row, label, bold: p.bold });
  }
  // Redovi kojih nema u šablonu (ne bi trebalo da ih bude) idu na kraj, da se iznos ne izgubi
  return [...out, ...byKey.values()];
}

/** Red "ukupno" u tabeli stavki */
export function itemsTotalPart(parts: SpecPart[]): SpecPart | undefined {
  const p = parts.find((x) => x.key === "total");
  return p?.enabled ? p : undefined;
}
