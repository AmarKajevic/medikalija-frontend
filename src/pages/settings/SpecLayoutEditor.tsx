import { DragEvent, useId, useRef, useState } from "react";
import {
  LuAlignCenter,
  LuAlignLeft,
  LuAlignRight,
  LuArrowDown,
  LuArrowLeft,
  LuArrowRight,
  LuArrowUp,
  LuEyeOff,
  LuGripVertical,
  LuMinus,
  LuPlus,
  LuSquareDashed,
  LuTrash2,
  LuType,
} from "react-icons/lu";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Textarea } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import { defaultParts } from "@entities/spec-template/parts";
import SpecPartsEditor from "./SpecPartsEditor";
import {
  CUSTOM_META,
  MAX_CUSTOM,
  PLACEHOLDERS,
  SECTION_META,
  WIDTH_LABEL,
  isCustomKey,
  layoutRows,
  sectionLabel,
  type CustomKind,
  type SectionAlign,
  type SectionWidth,
  type SpecSection,
} from "@entities/spec-template/specTemplate";

// Raspored specifikacije kao umanjena stranica: delovi se slažu u redove po širini
// (cela, ⅔, ½, ⅓). Prevlačenje mišem ili strelice menjaju mesto (levo/desno/gore/dole);
// klik na deo otvara njegova podešavanja ispod stranice.

const SPAN: Record<SectionWidth, string> = { full: "col-span-6", twoThirds: "col-span-4", half: "col-span-3", third: "col-span-2" };
const WIDTH_SHORT: Record<SectionWidth, string> = { full: "1", twoThirds: "⅔", half: "½", third: "⅓" };
const WIDTHS: SectionWidth[] = ["full", "twoThirds", "half", "third"];
const ALIGN_ICON: Record<SectionAlign, typeof LuAlignLeft> = { left: LuAlignLeft, center: LuAlignCenter, right: LuAlignRight };
const ALIGN_LABEL: Record<SectionAlign, string> = { left: "Levo", center: "Na sredini", right: "Desno" };
const KIND_ICON: Record<CustomKind, typeof LuType> = { text: LuType, space: LuSquareDashed, line: LuMinus };

const newKey = () => `custom-${Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "") || "x"}` as const;

interface Props {
  sections: SpecSection[];
  accent: string;
  onChange: (sections: SpecSection[]) => void;
}

export default function SpecLayoutEditor({ sections, accent, onChange }: Props) {
  const panelId = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; side: "before" | "after" } | null>(null);
  const dragKey = useRef<string | null>(null);

  const enabled = sections.filter((s) => s.enabled);
  const rows = layoutRows(enabled);
  const disabled = sections.filter((s) => !s.enabled);
  const customCount = sections.filter((s) => isCustomKey(s.key)).length;
  const current = sections.find((s) => s.key === selected) ?? null;

  const patch = (key: string, p: Partial<SpecSection>) => onChange(sections.map((s) => (s.key === key ? { ...s, ...p } : s)));

  /** Pomera deo pre ili posle drugog dela (redosled određuje i levo/desno u redu) */
  const place = (key: string, target: string | null, side: "before" | "after") => {
    if (key === target) return;
    const item = sections.find((s) => s.key === key);
    if (!item) return;
    const list = sections.filter((s) => s.key !== key);
    let at = target === null ? list.length : list.findIndex((s) => s.key === target);
    if (at < 0) return;
    if (side === "after" && target !== null) at += 1;
    list.splice(at, 0, item);
    onChange(list);
  };

  const rowOf = (key: string) => rows.findIndex((r) => r.some((s) => s.key === key));
  const moves = (key: string) => {
    const i = enabled.findIndex((s) => s.key === key);
    const r = rowOf(key);
    return {
      left: i > 0 ? () => place(key, enabled[i - 1]!.key, "before") : undefined,
      right: i >= 0 && i < enabled.length - 1 ? () => place(key, enabled[i + 1]!.key, "after") : undefined,
      up: r > 0 ? () => place(key, rows[r - 1]![0]!.key, "before") : undefined,
      down: r >= 0 && r < rows.length - 1 ? () => place(key, rows[r + 1]![rows[r + 1]!.length - 1]!.key, "after") : undefined,
    };
  };

  const add = (kind: CustomKind) => {
    const key = newKey();
    const section: SpecSection = { key, enabled: true, kind, title: "", text: kind === "text" ? "" : undefined, width: kind === "line" ? "full" : "half", align: "left", boxed: false };
    onChange([...enabled, section, ...disabled]);
    setSelected(key);
  };

  // Prevlačenje: leva/desna polovina dela (gornja/donja za cele redove) određuje stranu
  const sideOf = (e: DragEvent<HTMLElement>, s: SpecSection): "before" | "after" => {
    const r = e.currentTarget.getBoundingClientRect();
    return s.width === "full" ? (e.clientY < r.top + r.height / 2 ? "before" : "after") : e.clientX < r.left + r.width / 2 ? "before" : "after";
  };
  const endDrag = () => {
    dragKey.current = null;
    setDrop(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-400">Dodaj polje:</span>
        {(Object.keys(CUSTOM_META) as CustomKind[]).map((kind) => {
          const Icon = KIND_ICON[kind];
          return (
            <Button key={kind} type="button" variant="outline" size="sm" disabled={customCount >= MAX_CUSTOM} startIcon={<Icon className="h-4 w-4" />} onClick={() => add(kind)} title={CUSTOM_META[kind].description}>
              {CUSTOM_META[kind].label}
            </Button>
          );
        })}
        {customCount >= MAX_CUSTOM && <span className="text-xs text-gray-500">Najviše {MAX_CUSTOM} dodatnih polja.</span>}
      </div>

      {/* Umanjena stranica A4 */}
      <div className="rounded-xl bg-gray-100 p-3 dark:bg-gray-800/60 sm:p-5">
        <div className="mx-auto max-w-xl rounded-md bg-white p-3 shadow-theme-sm ring-1 ring-gray-200 dark:bg-gray-900 dark:ring-gray-700 sm:p-4" role="list" aria-label="Delovi specifikacije redom">
          {rows.length === 0 && <p className="py-10 text-center text-sm text-gray-500">Stranica je prazna. Uključite deo ispod.</p>}
          <div className="space-y-1.5">
            {rows.map((row, r) => (
              <div key={r} className="grid grid-cols-6 gap-1.5">
                {row.map((s) => {
                  const label = sectionLabel(s);
                  const custom = isCustomKey(s.key);
                  const isSel = selected === s.key;
                  const marker = drop?.key === s.key ? drop.side : null;
                  const vertical = s.width === "full";
                  return (
                    <div
                      key={s.key}
                      role="listitem"
                      draggable
                      onDragStart={(e) => {
                        dragKey.current = s.key;
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", s.key);
                      }}
                      onDragOver={(e) => {
                        if (!dragKey.current || dragKey.current === s.key) return;
                        e.preventDefault();
                        const side = sideOf(e, s);
                        if (drop?.key !== s.key || drop.side !== side) setDrop({ key: s.key, side });
                      }}
                      onDragLeave={() => setDrop((d) => (d?.key === s.key ? null : d))}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragKey.current) place(dragKey.current, s.key, sideOf(e, s));
                        endDrag();
                      }}
                      onDragEnd={endDrag}
                      className={`relative ${SPAN[s.width]}`}
                    >
                      {marker && (
                        <span
                          aria-hidden
                          className={`pointer-events-none absolute z-10 rounded-full bg-brand-500 ${
                            vertical ? `inset-x-0 h-1 ${marker === "before" ? "-top-1" : "-bottom-1"}` : `inset-y-0 w-1 ${marker === "before" ? "-left-1" : "-right-1"}`
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(isSel ? null : s.key)}
                        aria-pressed={isSel}
                        aria-controls={panelId}
                        title={`${label} · ${WIDTH_LABEL[s.width]}`}
                        className={`flex h-full min-h-[44px] w-full cursor-grab items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition active:cursor-grabbing ${
                          isSel ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/30 dark:bg-brand-500/10" : custom ? "border-dashed border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-600 dark:bg-white/[0.03]" : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900"
                        }`}
                        style={!custom ? { borderLeftColor: accent, borderLeftWidth: 3 } : undefined}
                      >
                        <LuGripVertical className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-medium text-gray-800 dark:text-gray-200">{custom ? label : SECTION_META[s.key as keyof typeof SECTION_META].short}</span>
                        <span className="shrink-0 rounded bg-gray-100 px-1 text-[10px] tabular-nums text-gray-500 dark:bg-gray-800">{WIDTH_SHORT[s.width]}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {/* Na kraj stranice */}
          <div
            onDragOver={(e) => {
              if (!dragKey.current) return;
              e.preventDefault();
              if (drop?.key !== "__end") setDrop({ key: "__end", side: "after" });
            }}
            onDragLeave={() => setDrop((d) => (d?.key === "__end" ? null : d))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragKey.current) {
                const last = enabled[enabled.length - 1];
                place(dragKey.current, last ? last.key : null, "after");
              }
              endDrag();
            }}
            className={`mt-1.5 rounded-md border border-dashed py-1.5 text-center text-[11px] text-gray-400 ${drop?.key === "__end" ? "border-brand-500 text-brand-600" : "border-transparent"}`}
          >
            prevucite ovde za kraj stranice
          </div>
        </div>
      </div>

      {disabled.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Isključeni delovi (ne štampaju se)</p>
          <div className="flex flex-wrap gap-2">
            {disabled.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  onChange([...enabled, { ...s, enabled: true }, ...disabled.filter((d) => d.key !== s.key)]);
                  setSelected(s.key);
                }}
                aria-label={`Uključi: ${sectionLabel(s)}`}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-3 py-1 text-sm text-gray-600 hover:border-brand-500 hover:text-brand-600 dark:border-gray-600 dark:text-gray-400"
              >
                <LuPlus className="h-3.5 w-3.5" /> {sectionLabel(s)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div id={panelId}>
        {current ? (
          <SectionPanel key={current.key} section={current} moves={moves(current.key)} onPatch={(p) => patch(current.key, p)} onRemove={() => {
            if (isCustomKey(current.key)) onChange(sections.filter((s) => s.key !== current.key));
            else patch(current.key, { enabled: false });
            setSelected(null);
          }} />
        ) : (
          <p className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
            Kliknite deo na stranici da mu promenite širinu, mesto, poravnanje i naslov. Delove možete i prevući mišem.
          </p>
        )}
      </div>
    </div>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string; icon?: typeof LuType }>; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800">
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            aria-label={Icon ? o.label : undefined}
            title={o.label}
            onClick={() => onChange(o.value)}
            className={`flex min-h-[36px] items-center gap-1 rounded-md px-3 text-sm transition ${value === o.value ? "bg-white font-medium text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"}`}
          >
            {Icon ? <Icon className="h-4 w-4" /> : o.label}
          </button>
        );
      })}
    </div>
  );
}

function SectionPanel({
  section: s,
  moves,
  onPatch,
  onRemove,
}: {
  section: SpecSection;
  moves: Record<"left" | "right" | "up" | "down", (() => void) | undefined>;
  onPatch: (p: Partial<SpecSection>) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const custom = isCustomKey(s.key);
  const meta = custom ? null : SECTION_META[s.key as keyof typeof SECTION_META];
  const label = sectionLabel(s);
  const kind = s.kind ?? "text";
  const showAlign = custom ? kind === "text" : !!meta?.aligned || s.key === "qr";
  const showTitle = custom ? kind === "text" : !!meta?.titled;

  const insert = (token: string) => {
    const el = textRef.current;
    const text = s.text ?? "";
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    onPatch({ text: text.slice(0, at) + token + text.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const arrow = (fn: (() => void) | undefined, Icon: typeof LuArrowUp, text: string) => (
    <button
      type="button"
      onClick={fn}
      disabled={!fn}
      aria-label={`${text}: ${label}`}
      title={text}
      className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 disabled:opacity-30 dark:text-[#8CCBF2]"
    >
      <Icon className="h-4 w-4" />
    </button>
  );

  return (
    <section aria-label={`Podešavanja: ${label}`} className="space-y-4 rounded-xl border border-brand-200 bg-brand-50/40 p-4 dark:border-brand-500/30 dark:bg-brand-500/5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-gray-900 dark:text-white">{label}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">{custom ? CUSTOM_META[kind].description : meta?.description}</p>
        </div>
        <Button type="button" variant="ghost" size="sm" startIcon={custom ? <LuTrash2 className="h-4 w-4" /> : <LuEyeOff className="h-4 w-4" />} onClick={onRemove}>
          {custom ? "Ukloni polje" : "Isključi"}
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Mesto</p>
          <div className="grid grid-cols-[repeat(3,2.25rem)] grid-rows-2 gap-1">
            <span />
            {arrow(moves.up, LuArrowUp, "Pomeri gore")}
            <span />
            {arrow(moves.left, LuArrowLeft, "Pomeri levo")}
            {arrow(moves.down, LuArrowDown, "Pomeri dole")}
            {arrow(moves.right, LuArrowRight, "Pomeri desno")}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Širina</p>
          <Segmented label={`Širina: ${label}`} value={s.width} options={WIDTHS.map((w) => ({ value: w, label: WIDTH_LABEL[w] }))} onChange={(width) => onPatch({ width })} />
        </div>
        {showAlign && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Poravnanje</p>
            <Segmented
              label={`Poravnanje: ${label}`}
              value={s.align}
              options={(["left", "center", "right"] as SectionAlign[]).map((a) => ({ value: a, label: ALIGN_LABEL[a], icon: ALIGN_ICON[a] }))}
              onChange={(align) => onPatch({ align })}
            />
          </div>
        )}
      </div>

      {showTitle && (
        <Field label="Naslov" htmlFor={`${id}-title`} hint={custom ? undefined : "Prazno = bez naslova."}>
          <Input id={`${id}-title`} aria-label={`Naslov: ${label}`} value={s.title} maxLength={120} placeholder={meta?.titlePlaceholder ?? "bez naslova"} onChange={(e) => onPatch({ title: e.target.value })} />
        </Field>
      )}

      {!custom && (
        <SpecPartsEditor section={s.key} sectionLabel={label} parts={s.parts?.length ? s.parts : defaultParts(s.key)} onChange={(parts) => onPatch({ parts })} />
      )}

      {custom && kind === "text" && (
        <>
          <Field label="Tekst" htmlFor={`${id}-text`}>
            <Textarea ref={textRef} id={`${id}-text`} rows={4} maxLength={1000} value={s.text ?? ""} placeholder={"npr. Broj računa: {korisnik} / {period}\nRok plaćanja: 8 dana"} onChange={(e) => onPatch({ text: e.target.value })} />
          </Field>
          <div>
            <p className="mb-1.5 text-xs text-gray-500 dark:text-gray-400">Ubaci polje (popunjava se za svakog korisnika):</p>
            <div className="flex flex-wrap gap-1.5">
              {PLACEHOLDERS.map((p) => (
                <button
                  key={p.token}
                  type="button"
                  onClick={() => insert(p.token)}
                  title={p.label}
                  className="rounded-full bg-white px-2.5 py-1 font-mono text-xs text-gray-700 ring-1 ring-gray-200 hover:ring-brand-500 dark:bg-gray-900 dark:text-gray-300 dark:ring-gray-700"
                >
                  {p.token}
                </button>
              ))}
            </div>
          </div>
          <Checkbox id={`${id}-boxed`} checked={!!s.boxed} onChange={(e) => onPatch({ boxed: e.target.checked })} label="U okviru" description="Tekst u uokvirenom polju sa svetlom pozadinom boje naglaska." />
        </>
      )}
    </section>
  );
}
