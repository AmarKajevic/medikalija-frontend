import { useId, useRef } from "react";
import { LuAlignCenter, LuAlignLeft, LuAlignRight, LuEyeOff, LuTrash2 } from "react-icons/lu";
import Dialog from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import { Checkbox, Input, Textarea } from "@shared/ui/form/controls";
import { PLACEHOLDERS, SECTION_META, isCustomKey, partsOf, type SectionAlign, type SpecSection, type SpecTemplate } from "@entities/spec-template/specTemplate";
import { partDef, partGroupOf, partLabel, type PartColor, type PartSize, type SpecPart } from "@entities/spec-template/parts";
import type { EditTarget } from "@features/specification/ui/SpecDocumentView";

// Izmena jednog teksta na specifikaciji: veliko polje, podaci koji se ubacuju opisani rečima,
// velika dugmad za veličinu i boju. Izmene se vide odmah; "Gotovo" zatvara prozor.

const SIZES: Array<[PartSize, string, string]> = [
  ["small", "Sitno", "text-sm"],
  ["normal", "Srednje", "text-base"],
  ["large", "Krupno", "text-xl"],
];

interface Props {
  target: EditTarget | null;
  template: SpecTemplate;
  accent: string;
  onClose: () => void;
  onSection: (key: string, patch: Partial<SpecSection>) => void;
  onPart: (section: string, part: string, patch: Partial<SpecPart> | null) => void;
  onRemoveBlock: (key: string) => void;
  /** Tekst kako izgleda na specifikaciji (polja popunjena primerom) */
  preview: (text: string) => string;
}

export default function SpecEditDialog({ target, template, accent, onClose, onSection, onPart, onRemoveBlock, preview }: Props) {
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const section = target ? template.sections.find((s) => s.key === target.section) : undefined;
  if (!target || !section) return null;

  const sectionName = isCustomKey(section.key) ? "Dodatni tekst" : SECTION_META[section.key as keyof typeof SECTION_META].label;
  const part = target.kind === "part" ? partsOf(template, section).find((p) => p.key === target.part) : undefined;
  const def = part ? partDef(section.key, part.key) : undefined;
  const group = part ? partGroupOf(section.key, part.key) : undefined;

  /** Ubacuje podatak (npr. {korisnik}) na mesto kursora */
  const insertInto = (value: string, set: (v: string) => void) => (token: string) => {
    const el = textRef.current;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    set(value.slice(0, at) + token + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const Chips = ({ onInsert }: { onInsert: (token: string) => void }) => (
    <div>
      <p className="mb-1.5 text-sm text-gray-600 dark:text-gray-400">Ubaci podatak (popunjava se sam za svakog korisnika):</p>
      <div className="flex flex-wrap gap-1.5">
        {PLACEHOLDERS.map((p) => (
          <button
            key={p.token}
            type="button"
            onClick={() => onInsert(p.token)}
            className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:border-[#0072B2] hover:text-[#005A8C] dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
          >
            {p.label.charAt(0).toUpperCase() + p.label.slice(1)}
          </button>
        ))}
      </div>
    </div>
  );

  /** Kako će tekst izgledati: polja kao {korisnik} su popunjena primerom */
  const Preview = ({ text }: { text: string }) =>
    /\{\w+\}/.test(text) ? (
      <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-white/5 dark:text-gray-300">
        <span className="text-gray-500">Na specifikaciji: </span>
        <span className="whitespace-pre-line font-medium">{preview(text) || "(ne štampa se — podatak nije upisan)"}</span>
      </p>
    ) : null;

  const Toggle = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-[44px] rounded-lg border px-4 text-sm font-medium transition ${on ? "border-[#0072B2] bg-[#0072B2]/10 text-[#005A8C] dark:text-[#8CCBF2]" : "border-gray-200 text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:text-gray-300"}`}
    >
      {children}
    </button>
  );

  let title = "";
  let body: React.ReactNode = null;
  let remove: React.ReactNode = null;

  if (target.kind === "title") {
    title = `Naslov: ${sectionName}`;
    body = (
      <>
        <Input ref={textRef} id={`${id}-t`} aria-label="Naslov" value={section.title} maxLength={120} onChange={(e) => onSection(section.key, { title: e.target.value })} className="text-lg" autoFocus />
        <Preview text={section.title} />
        <p className="text-sm text-gray-500">Ostavite prazno ako ne želite naslov.</p>
        <Chips onInsert={insertInto(section.title, (v) => onSection(section.key, { title: v }))} />
      </>
    );
  } else if (target.kind === "custom") {
    title = "Dodatni tekst";
    const text = section.text ?? "";
    body = (
      <>
        <div>
          <label htmlFor={`${id}-ct`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Naslov (nije obavezno)</label>
          <Input id={`${id}-ct`} value={section.title} maxLength={120} onChange={(e) => onSection(section.key, { title: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${id}-cx`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Tekst</label>
          <Textarea ref={textRef} id={`${id}-cx`} rows={4} maxLength={1000} value={text} onChange={(e) => onSection(section.key, { text: e.target.value })} className="text-base" autoFocus />
        </div>
        <Preview text={text} />
        <Chips onInsert={insertInto(text, (v) => onSection(section.key, { text: v }))} />
        <div className="flex flex-wrap items-center gap-2">
          {(["left", "center", "right"] as SectionAlign[]).map((a) => {
            const Icon = { left: LuAlignLeft, center: LuAlignCenter, right: LuAlignRight }[a];
            return (
              <Toggle key={a} on={section.align === a} onClick={() => onSection(section.key, { align: a })}>
                <span className="flex items-center gap-1.5">
                  <Icon className="h-4 w-4" /> {{ left: "Levo", center: "Na sredini", right: "Desno" }[a]}
                </span>
              </Toggle>
            );
          })}
        </div>
        <Checkbox id={`${id}-box`} checked={!!section.boxed} onChange={(e) => onSection(section.key, { boxed: e.target.checked })} label="U okviru" description="Tekst u uokvirenom polju sa svetlom pozadinom." />
      </>
    );
    remove = (
      <Button variant="ghost" size="sm" className="mr-auto" startIcon={<LuTrash2 className="h-4 w-4" />} onClick={() => (onRemoveBlock(section.key), onClose())}>
        Obriši tekst
      </Button>
    );
  } else if (part) {
    const label = partLabel(section.key, part);
    title = `${label} · ${sectionName}`;
    const set = (p: Partial<SpecPart>) => onPart(section.key, part.key, p);
    const styled = group === "line" || group === "signature";
    body = (
      <>
        {!def?.noText && (
          <>
            {group === "line" || group === "signature" || !def ? (
              <Textarea
                ref={textRef}
                id={`${id}-p`}
                aria-label="Tekst"
                rows={group === "signature" ? 3 : 2}
                maxLength={500}
                value={part.text}
                placeholder={def?.autoWhenEmpty ? "prazno = automatski naziv" : ""}
                onChange={(e) => set({ text: e.target.value })}
                className="text-lg"
                autoFocus
              />
            ) : (
              <Input ref={textRef} id={`${id}-p`} aria-label="Tekst" maxLength={500} value={part.text} placeholder={def?.autoWhenEmpty ? "prazno = automatski naziv" : ""} onChange={(e) => set({ text: e.target.value })} className="text-lg" autoFocus />
            )}
            <Preview text={part.text} />
            {group === "signature" && <p className="text-sm text-gray-500">Prvi red se štampa ispod linije za potpis, a sledeći redovi ispod njega (npr. ime i prezime).</p>}
            {group === "line" && <p className="text-sm text-gray-500">Ako podatak nije upisan (npr. PIB), ovaj red se ne štampa.</p>}
            <Chips onInsert={insertInto(part.text, (v) => set({ text: v }))} />
          </>
        )}
        {(styled || def?.noText) && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Veličina</p>
            <div className="flex flex-wrap gap-2">
              {SIZES.map(([v, l, cls]) => (
                <Toggle key={v} on={part.size === v} onClick={() => set({ size: v })}>
                  <span className={cls}>{l}</span>
                </Toggle>
              ))}
            </div>
          </div>
        )}
        {styled && !def?.noText && (
          <div className="flex flex-wrap gap-2">
            <Toggle on={part.bold} onClick={() => set({ bold: !part.bold })}>
              <b>Podebljano</b>
            </Toggle>
            <Toggle on={part.italic} onClick={() => set({ italic: !part.italic })}>
              <i>Iskošeno</i>
            </Toggle>
            {([
              ["default", "Crna", "#111827"],
              ["accent", "U boji", accent],
              ["muted", "Siva", "#6b7280"],
            ] as Array<[PartColor, string, string]>).map(([v, l, c]) => (
              <Toggle key={v} on={part.color === v} onClick={() => set({ color: v })}>
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded-full" style={{ background: c }} /> {l}
                </span>
              </Toggle>
            ))}
          </div>
        )}
        {group === "row" && (
          <div className="flex gap-2">
            <Toggle on={part.bold} onClick={() => set({ bold: !part.bold })}>
              <b>Podebljan red</b>
            </Toggle>
          </div>
        )}
      </>
    );
    remove = def?.required ? null : (
      <Button
        variant="ghost"
        size="sm"
        className="mr-auto"
        startIcon={def ? <LuEyeOff className="h-4 w-4" /> : <LuTrash2 className="h-4 w-4" />}
        onClick={() => {
          onPart(section.key, part.key, def ? { enabled: false } : null);
          onClose();
        }}
      >
        {def ? "Sakrij" : "Obriši"}
      </Button>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <>
          {remove}
          <Button onClick={onClose}>Gotovo</Button>
        </>
      }
    >
      <div className="space-y-4">{body}</div>
    </Dialog>
  );
}
