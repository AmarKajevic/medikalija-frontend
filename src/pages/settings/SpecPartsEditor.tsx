import { useId, useRef, useState } from "react";
import { LuArrowDown, LuArrowUp, LuBold, LuChevronDown, LuItalic, LuPlus, LuTrash2 } from "react-icons/lu";
import { Checkbox, Input, Select, Textarea } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import { PLACEHOLDERS } from "@entities/spec-template/specTemplate";
import {
  GROUP_LABEL,
  MAX_CUSTOM_PARTS,
  PART_CATALOG,
  newCustomPart,
  partDef,
  partGroupOf,
  partLabel,
  type PartGroup,
  type PartSize,
  type SpecPart,
} from "@entities/spec-template/parts";

// Elementi jednog dela (zaglavlje: logo, naziv, adresa...; tabele: kolone i redovi; potpisi):
// redosled, prikaz, tekst sa poljima za zamenu, veličina, podebljano/kurziv, boja i "u istom redu".

const SIZE_LABEL: Record<PartSize, string> = { small: "Sitno", normal: "Obično", large: "Krupno" };
const GROUP_ORDER: PartGroup[] = ["line", "column", "row", "signature"];

interface Props {
  section: string;
  sectionLabel: string;
  parts: SpecPart[];
  onChange: (parts: SpecPart[]) => void;
}

export default function SpecPartsEditor({ section, sectionLabel, parts, onChange }: Props) {
  const cat = PART_CATALOG[section];
  const [open, setOpen] = useState<string | null>(null);
  if (!cat) return null;

  const groups = GROUP_ORDER.filter((g) => parts.some((p) => partGroupOf(section, p.key) === g) || cat.custom === g);
  const customCount = parts.filter((p) => !partDef(section, p.key)).length;
  const patch = (key: string, p: Partial<SpecPart>) => onChange(parts.map((x) => (x.key === key ? { ...x, ...p } : x)));

  // Pomeranje unutar iste grupe (kolone među kolonama, redovi među redovima)
  const move = (key: string, dir: -1 | 1) => {
    const group = partGroupOf(section, key);
    const idx = parts.map((p, i) => [p, i] as const).filter(([p]) => partGroupOf(section, p.key) === group).map(([, i]) => i);
    const at = idx.indexOf(parts.findIndex((p) => p.key === key));
    const to = idx[at + dir];
    if (to === undefined) return;
    const next = [...parts];
    [next[idx[at]!], next[to]] = [next[to]!, next[idx[at]!]!];
    onChange(next);
  };

  const add = () => {
    const p = newCustomPart(section);
    onChange([...parts, p]);
    setOpen(p.key);
  };

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const list = parts.filter((p) => partGroupOf(section, p.key) === g);
        return (
          <div key={g}>
            <p className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">{GROUP_LABEL[g]}</p>
            <ol className="space-y-1.5" aria-label={`${GROUP_LABEL[g]}: ${sectionLabel}`}>
              {list.map((p, i) => (
                <PartRow
                  key={p.key}
                  section={section}
                  part={p}
                  first={i === 0}
                  last={i === list.length - 1}
                  open={open === p.key}
                  onToggle={() => setOpen((o) => (o === p.key ? null : p.key))}
                  onMove={(dir) => move(p.key, dir)}
                  onPatch={(x) => patch(p.key, x)}
                  onRemove={() => onChange(parts.filter((x) => x.key !== p.key))}
                />
              ))}
            </ol>
            {cat.custom === g && (
              <Button type="button" variant="outline" size="sm" className="mt-2" disabled={customCount >= MAX_CUSTOM_PARTS} startIcon={<LuPlus className="h-4 w-4" />} onClick={add}>
                Dodaj: {cat.customLabel}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PartRow({
  section,
  part: p,
  first,
  last,
  open,
  onToggle,
  onMove,
  onPatch,
  onRemove,
}: {
  section: string;
  part: SpecPart;
  first: boolean;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  onMove: (dir: -1 | 1) => void;
  onPatch: (p: Partial<SpecPart>) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const def = partDef(section, p.key);
  const group = partGroupOf(section, p.key);
  const label = partLabel(section, p);
  const custom = !def;
  const multiline = group === "signature" || custom || p.key === "instructions" || p.key === "legal" || p.key === "caption";
  const styled = group === "line" || group === "signature";
  const preview = def?.noText ? "" : p.text || (def?.autoWhenEmpty ? "(automatski)" : "(prazno)");

  const insert = (token: string) => {
    const el = textRef.current;
    const at = el?.selectionStart ?? p.text.length;
    const end = el?.selectionEnd ?? p.text.length;
    onPatch({ text: p.text.slice(0, at) + token + p.text.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const iconBtn = "flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-white/5";

  return (
    <li className={`rounded-lg border bg-white dark:bg-gray-900 ${p.enabled ? "border-gray-200 dark:border-gray-700" : "border-dashed border-gray-300 opacity-70 dark:border-gray-600"}`}>
      <div className="flex items-center gap-1 px-2 py-1.5">
        <input
          type="checkbox"
          checked={p.enabled}
          disabled={def?.required}
          onChange={(e) => onPatch({ enabled: e.target.checked })}
          aria-label={`Prikaži: ${label}`}
          className="h-4 w-4 shrink-0 rounded border-gray-300 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
        />
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-body`} className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left">
          <span className="shrink-0 text-sm font-medium text-gray-800 dark:text-gray-200">{label}</span>
          {p.inline && <span className="shrink-0 rounded bg-gray-100 px-1 text-[10px] text-gray-500 dark:bg-gray-800">u istom redu</span>}
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-500">{preview.split("\n")[0]}</span>
          <LuChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <button type="button" className={iconBtn} disabled={first} onClick={() => onMove(-1)} aria-label={`Element gore: ${label}`} title="Gore (levo u tabeli)">
          <LuArrowUp className="h-4 w-4" />
        </button>
        <button type="button" className={iconBtn} disabled={last} onClick={() => onMove(1)} aria-label={`Element dole: ${label}`} title="Dole (desno u tabeli)">
          <LuArrowDown className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div id={`${id}-body`} className="space-y-3 border-t border-gray-100 p-3 dark:border-gray-800">
          {!def?.noText && (
            <div>
              <label htmlFor={`${id}-text`} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Tekst{group === "signature" ? " (prvi red ispod linije, ostali redovi ispod njega — npr. ime)" : ""}
              </label>
              {multiline ? (
                <Textarea ref={textRef} id={`${id}-text`} rows={group === "signature" ? 2 : 3} maxLength={500} value={p.text} onChange={(e) => onPatch({ text: e.target.value })} placeholder={def?.autoWhenEmpty ? "prazno = automatski naziv" : ""} />
              ) : (
                <Input ref={textRef} id={`${id}-text`} maxLength={500} value={p.text} onChange={(e) => onPatch({ text: e.target.value })} placeholder={def?.autoWhenEmpty ? "prazno = automatski naziv" : def?.text} />
              )}
              <div className="mt-1.5 flex flex-wrap gap-1">
                {PLACEHOLDERS.map((x) => (
                  <button key={x.token} type="button" onClick={() => insert(x.token)} title={x.label} className="rounded-full bg-gray-50 px-2 py-0.5 font-mono text-[11px] text-gray-600 ring-1 ring-gray-200 hover:ring-brand-500 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700">
                    {x.token}
                  </button>
                ))}
              </div>
              {group === "line" && <p className="mt-1 text-xs text-gray-500">Red se ne štampa ako je neko polje u njemu prazno (npr. „PIB {"{pib}"}” bez upisanog PIB-a).</p>}
            </div>
          )}

          {(styled || def?.noText) && (
            <div className="flex flex-wrap items-center gap-2">
              <Select aria-label={`Veličina: ${label}`} value={p.size} onChange={(e) => onPatch({ size: e.target.value as PartSize })} className="w-auto">
                {(Object.keys(SIZE_LABEL) as PartSize[]).map((s) => (
                  <option key={s} value={s}>
                    {SIZE_LABEL[s]}
                  </option>
                ))}
              </Select>
              {styled && !def?.noText && (
                <>
                  <button type="button" aria-pressed={p.bold} onClick={() => onPatch({ bold: !p.bold })} aria-label={`Podebljano: ${label}`} className={`flex h-10 w-10 items-center justify-center rounded-lg border ${p.bold ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10" : "border-gray-200 text-gray-600 dark:border-gray-700"}`}>
                    <LuBold className="h-4 w-4" />
                  </button>
                  <button type="button" aria-pressed={p.italic} onClick={() => onPatch({ italic: !p.italic })} aria-label={`Kurziv: ${label}`} className={`flex h-10 w-10 items-center justify-center rounded-lg border ${p.italic ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10" : "border-gray-200 text-gray-600 dark:border-gray-700"}`}>
                    <LuItalic className="h-4 w-4" />
                  </button>
                  <Select aria-label={`Boja: ${label}`} value={p.color} onChange={(e) => onPatch({ color: e.target.value as SpecPart["color"] })} className="w-auto">
                    <option value="default">Crna</option>
                    <option value="accent">Boja naglaska</option>
                    <option value="muted">Siva</option>
                  </Select>
                </>
              )}
            </div>
          )}
          {group === "line" && !def?.noText && !first && (
            <Checkbox id={`${id}-inline`} checked={p.inline} onChange={(e) => onPatch({ inline: e.target.checked })} label="U istom redu sa prethodnim" description="Nastavlja prethodni red, odvojeno tačkom (npr. adresa · PIB · telefon)." />
          )}
          {group === "row" && (
            <Checkbox id={`${id}-bold`} checked={p.bold} onChange={(e) => onPatch({ bold: e.target.checked })} label="Podebljan red" />
          )}
          {custom && (
            <Button type="button" variant="ghost" size="sm" startIcon={<LuTrash2 className="h-4 w-4" />} onClick={onRemove}>
              Ukloni element
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
