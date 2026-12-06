import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  LuAlignCenter,
  LuAlignLeft,
  LuAlignRight,
  LuCheck,
  LuEyeOff,
  LuFileText,
  LuHand,
  LuMinus,
  LuMousePointerClick,
  LuPlus,
  LuQrCode,
  LuRectangleHorizontal,
  LuRotateCcw,
  LuSquareDashed,
  LuType,
  LuUndo2,
} from "react-icons/lu";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { usePointerDrag } from "@shared/lib/usePointerDrag";
import { useFacility, type Facility } from "@entities/facility/facility";
import {
  DEFAULT_QR,
  DEFAULT_STYLE,
  MAX_CUSTOM,
  SECTION_META,
  SPEC_PRESETS,
  applyPreset,
  fillLine,
  isCustomKey,
  layoutRows,
  partsOf,
  type SectionAlign,
  type SpecPreset,
  type SpecQr,
  type SpecSection,
  type SpecStyle,
  type SpecTemplate,
  useResetSpecTemplate,
  useSaveSpecTemplate,
  useSpecTemplate,
} from "@entities/spec-template/specTemplate";
import { MAX_CUSTOM_PARTS, PART_CATALOG, canAddPart, newCustomPart, partDef, partLabel, type SpecPart } from "@entities/spec-template/parts";
import { hideBlock, ownRow, placeBlock, placePart, setShare, showBlock, type DropSide } from "@entities/spec-template/layoutOps";
import SpecDocumentView, { type EditTarget, type SpecEditApi } from "@features/specification/ui/SpecDocumentView";
import { isValidAccount, normalizeAccount } from "@features/specification/lib/ipsQr";
import { fillVarsOf, type SpecDocument } from "@features/specification/lib/specDocument";
import SpecEditDialog from "./SpecEditDialog";

// Podešavanja → Specifikacija. Napravljeno za jednostavno korišćenje:
//  1. izaberi gotov izgled (pravi umanjeni prikaz),
//  2. na samoj specifikaciji prevuci deo gde ti odgovara i klikni tekst da ga promeniš,
//  3. Sačuvaj. "Poništi" vraća poslednju izmenu.

const SWATCHES = [
  { value: "#2c712e", label: "Zelena" },
  { value: "#1d4ed8", label: "Plava" },
  { value: "#0f766e", label: "Tirkizna" },
  { value: "#1e3a5f", label: "Tamnoplava" },
  { value: "#b45309", label: "Narandžasta" },
  { value: "#9f1239", label: "Bordo" },
  { value: "#111827", label: "Crna" },
];

const FONT_SIZES: Array<[number, string]> = [
  [9, "Sitna"],
  [11, "Srednja"],
  [13, "Krupna"],
];

const STYLE_FIELDS: Array<{ key: Exclude<keyof SpecStyle, "stripe">; label: string; options: Array<[string, string]> }> = [
  { key: "header", label: "Zaglavlje ustanove", options: [["line", "Linija ispod"], ["band", "Traka u boji"], ["card", "Svetla kartica"], ["plain", "Bez ukrasa"]] },
  { key: "table", label: "Tabele", options: [["grid", "Sve linije"], ["lines", "Samo vodoravne linije"], ["soft", "Meke (bez uspravnih linija)"], ["striped", "Senčeni redovi"]] },
  { key: "total", label: "Iznos za uplatu", options: [["callout", "Veliki okvir"], ["highlight", "Istaknut red"], ["plain", "Običan red"]] },
  { key: "titles", label: "Naslovi delova", options: [["plain", "Obični"], ["caps", "VELIKA SLOVA"], ["underline", "Podvučeni"], ["bar", "Sa trakom levo"]] },
];

// Primer za prikaz: sve vrste stavki, smeštaj, dug, fizikalna i napomena
const SAMPLE: Omit<SpecDocument, "facility" | "template"> = {
  patientName: "Milica Jovanović",
  startDate: "2026-10-01T00:00:00Z",
  endDate: "2026-10-30T00:00:00Z",
  items: [
    { formattedName: "Lab. analize - KKS + CRP", priceList: "420+750", amount: 1, price: 1170, group: "Analize" },
    { formattedName: "Andol 100 mg", amount: 30, price: 450, group: "Lekovi — tablete, kapsule" },
    { formattedName: "Pantoprazol 40 mg", amount: 28, price: 980, group: "Lekovi — tablete, kapsule" },
    { formattedName: "Fraxiparine 0,4 ml", amount: 10, price: 3200, group: "Lekovi — ampule" },
    { formattedName: "Pelene za odrasle L", amount: 90, price: 5400, group: "Potrošni materijal" },
    { formattedName: "Fiziološki rastvor", amount: 0.5, amountText: "500 ml", price: 120, group: "Potrošni materijal" },
    { formattedName: "Individualna fizikalna terapija", amount: 4, price: 4000, physio: true, group: "Fizikalna terapija" },
  ],
  debtEUR: 10,
  debtRSD: 1170,
  lodgingEUR: 900,
  lodgingRSD: 105300,
  includeDebt: true,
  includeLodging: true,
  specEUR: 132.05,
  specTotalRSD: 15320,
  totalRSD: 121790,
  totalEUR: 1042.05,
  nextPeriodLabel: "31.10.2026. — 29.11.2026.",
  note: "Molimo da donesete nove pelene do kraja meseca.",
};
const SAMPLE_LINK = "https://medikalija.rs/s/primer-linka";

const sectionName = (s: SpecSection) =>
  isCustomKey(s.key) ? (s.kind === "line" ? "Linija" : s.kind === "space" ? "Prazan prostor" : "Dodatni tekst") : SECTION_META[s.key as keyof typeof SECTION_META].label;

export default function SpecTemplateEditor() {
  const { data, isLoading, isError, refetch } = useSpecTemplate();
  const { facility } = useFacility();
  const save = useSaveSpecTemplate();
  const reset = useResetSpecTemplate();
  const [form, setForm] = useState<SpecTemplate | null>(null);
  const history = useRef<Array<{ t: SpecTemplate; tag: string }>>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [preset, setPreset] = useState<SpecPreset | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  useEffect(() => {
    if (data) {
      setForm(data);
      history.current = [];
      setCanUndo(false);
    }
  }, [data]);

  const dirty = useMemo(() => !!form && !!data && JSON.stringify(form) !== JSON.stringify(data), [form, data]);

  /** Izmena sa pamćenjem za "Poništi"; uzastopne izmene istog teksta (isti `tag`) se pamte kao jedna */
  const change = useCallback((fn: (t: SpecTemplate) => SpecTemplate, tag = "") => {
    setForm((f) => {
      if (!f) return f;
      const last = history.current[history.current.length - 1];
      if (!tag || last?.tag !== tag) history.current = [...history.current.slice(-40), { t: f, tag }];
      return fn(f);
    });
    setCanUndo(true);
  }, []);
  const undo = () => {
    const prev = history.current.pop();
    if (prev) setForm(prev.t);
    setCanUndo(history.current.length > 0);
    setEditing(null);
  };

  const setSections = (fn: (s: SpecSection[]) => SpecSection[], tag = "") => change((t) => ({ ...t, sections: fn(t.sections) }), tag);
  const patchSection = (key: string, p: Partial<SpecSection>, tag = "") => setSections((list) => list.map((s) => (s.key === key ? { ...s, ...p } : s)), tag);
  const setParts = (key: string, fn: (parts: SpecPart[]) => SpecPart[], tag = "") =>
    change((t) => ({ ...t, sections: t.sections.map((s) => (s.key === key ? { ...s, parts: fn(partsOf(t, s)) } : s)) }), tag);

  const drag = usePointerDrag((scope, key, target) => {
    if (scope === "block") {
      setSections((list) => placeBlock(list, key, target.key, target.side));
      setSelected(key);
      return;
    }
    const section = scope.slice("part:".length);
    // Logo i QR kod su uvek u svom redu
    const side: DropSide = partDef(section, key)?.noText && (target.side === "left" || target.side === "right") ? (target.side === "left" ? "top" : "bottom") : target.side;
    setParts(section, (parts) => placePart(section, parts, key, target.key, side));
  });

  if (isLoading) return <PageLoader />;
  if (isError) return <ErrorState message="Šablon specifikacije nije učitan." onRetry={() => refetch()} />;
  if (!form) return <PageLoader />;

  const style = { ...DEFAULT_STYLE, ...form.style };
  const qr = { ...DEFAULT_QR, ...form.qr };
  const setStyle = (p: Partial<SpecStyle>) => change((t) => ({ ...t, style: { ...style, ...p } }));
  const setQr = (p: Partial<SpecQr>, tag = "") => change((t) => ({ ...t, qr: { ...qr, ...p } }), tag);
  const customCount = form.sections.filter((s) => isCustomKey(s.key)).length;

  // Tastatura (bez miša): Enter bira deo, Alt + strelica ga premešta
  const onBlockKey = (e: KeyboardEvent<HTMLElement>, key: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected((k) => (k === key ? null : key));
      return;
    }
    if (!e.altKey) return;
    const rows = layoutRows(form.sections.filter((s) => s.enabled));
    const r = rows.findIndex((row) => row.some((s) => s.key === key));
    const row = rows[r]!;
    const i = row.findIndex((s) => s.key === key);
    const move: Record<string, [string | undefined, DropSide]> = {
      ArrowUp: [rows[r - 1]?.[0]?.key, "top"],
      ArrowDown: [rows[r + 1]?.[0]?.key, "bottom"],
      ArrowLeft: [row[i - 1]?.key, "left"],
      ArrowRight: [row[i + 1]?.key, "right"],
    };
    const [target, side] = move[e.key] ?? [undefined, "top"];
    if (!target) return;
    e.preventDefault();
    setSections((list) => placeBlock(list, key, target, side));
  };

  const editApi: SpecEditApi = {
    selected,
    select: setSelected,
    edit: (target) => {
      setEditing(target);
      setSelected(target.section);
    },
    bind: (scope, key, sides) => {
      const s = scope === "block" ? form.sections.find((x) => x.key === key) : undefined;
      return {
        ...drag.bind(scope, key, sides),
        ...(s ? { tabIndex: 0, "aria-label": `${sectionName(s)}. Kliknite da izaberete, prevucite da premestite.`, onKeyDown: (e: KeyboardEvent<HTMLElement>) => onBlockKey(e, s.key) } : {}),
      };
    },
    dropSide: drag.dropSide,
    isDragging: drag.isDragging,
    toolbar: (s) => <BlockToolbar s={s} />,
  };

  const addBlock = (kind: "text" | "line" | "space") => {
    const key = `custom-${Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "") || "x"}` as const;
    const s: SpecSection = { key, enabled: true, kind, title: "", text: kind === "text" ? "" : undefined, width: "full", align: "left", boxed: false };
    setSections((list) => [...list.filter((x) => x.enabled), s, ...list.filter((x) => !x.enabled)]);
    setSelected(key);
    if (kind === "text") setEditing({ kind: "custom", section: key });
  };

  const hidden = form.sections.filter((s) => !s.enabled);
  const hiddenParts = form.sections
    .filter((s) => s.enabled && !isCustomKey(s.key))
    .flatMap((s) => partsOf(form, s).filter((p) => !p.enabled).map((p) => ({ s, p })))
    .filter(({ s, p }) => !(s.key === "qr" && ((qr.mode === "link" && ["pay", "payCaption"].includes(p.key)) || (qr.mode === "payment" && ["code", "caption", "url"].includes(p.key)))));

  const onSave = () =>
    save.mutate(form, {
      onSuccess: () => {
        notify.success("Šablon specifikacije je sačuvan.");
        history.current = [];
        setCanUndo(false);
      },
      onError: (err) => notify.error(err),
    });

  /** Alatke izabranog dela: odnos širine u redu, ceo red, poravnanje, dodavanje reda, sakrivanje */
  function BlockToolbar({ s }: { s: SpecSection }) {
    const rows = layoutRows(form!.sections.filter((x) => x.enabled));
    const row = rows.find((r) => r.some((x) => x.key === s.key)) ?? [];
    const aligned = isCustomKey(s.key) ? s.kind === "text" : !!SECTION_META[s.key as keyof typeof SECTION_META].aligned || s.key === "qr";
    const cat = PART_CATALOG[s.key];
    const btn = "inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40 dark:text-gray-200 dark:hover:bg-white/10";
    const on = "bg-[#0072B2]/10 text-[#005A8C] dark:text-[#8CCBF2]";
    const act = (fn: () => void) => (e: React.MouseEvent) => {
      e.stopPropagation();
      fn();
    };
    return (
      <div
        role="toolbar"
        aria-label={`Alatke: ${sectionName(s)}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-full left-0 z-40 mb-2 flex w-max max-w-[600px] cursor-default flex-wrap items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 font-sans shadow-lg dark:border-gray-700 dark:bg-gray-900"
        style={{ fontSize: 14, lineHeight: 1.2 }}
      >
        <span className="px-2 font-semibold text-gray-900 dark:text-white">{sectionName(s)}</span>
        {row.length === 2 && (
          <>
            <button type="button" className={`${btn} ${s.width === "twoThirds" ? on : ""}`} onClick={act(() => setSections((l) => setShare(l, s.key, "wide")))}>
              Šire
            </button>
            <button type="button" className={`${btn} ${s.width === "half" ? on : ""}`} onClick={act(() => setSections((l) => setShare(l, s.key, "equal")))}>
              Jednako
            </button>
            <button type="button" className={`${btn} ${s.width === "third" ? on : ""}`} onClick={act(() => setSections((l) => setShare(l, s.key, "narrow")))}>
              Uže
            </button>
          </>
        )}
        {row.length > 1 && (
          <button type="button" className={btn} onClick={act(() => setSections((l) => ownRow(l, s.key)))} title="Deo dobija ceo red, ispod ovog reda">
            <LuRectangleHorizontal className="h-4 w-4" /> Ceo red
          </button>
        )}
        {aligned &&
          (["left", "center", "right"] as SectionAlign[]).map((a) => {
            const Icon = { left: LuAlignLeft, center: LuAlignCenter, right: LuAlignRight }[a];
            const label = { left: "Levo", center: "Na sredini", right: "Desno" }[a];
            return (
              <button key={a} type="button" aria-label={label} aria-pressed={s.align === a} title={label} className={`${btn} ${s.align === a ? on : ""}`} onClick={act(() => patchSection(s.key, { align: a }))}>
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        {cat?.custom && canAddPart(s.key) && (
          <button
            type="button"
            className={btn}
            disabled={partsOf(form!, s).filter((p) => !partDef(s.key, p.key)).length >= MAX_CUSTOM_PARTS}
            onClick={act(() => {
              const p = newCustomPart(s.key);
              setParts(s.key, (parts) => [...parts, p]);
              setEditing({ kind: "part", section: s.key, part: p.key });
            })}
          >
            <LuPlus className="h-4 w-4" /> {cat.customLabel}
          </button>
        )}
        <button
          type="button"
          className={btn}
          onClick={act(() => {
            setSections((l) => hideBlock(l, s.key));
            setSelected(null);
          })}
        >
          <LuEyeOff className="h-4 w-4" /> {isCustomKey(s.key) ? "Obriši" : "Sakrij"}
        </button>
      </div>
    );
  }

  const account = normalizeAccount(facility.bankAccount);
  const accountProblem =
    qr.mode === "link"
      ? ""
      : !account
        ? "Za QR kod za plaćanje upišite tekući račun ustanove na kartici „Ustanova”."
        : !isValidAccount(account)
          ? "Tekući račun ustanove nije ispravan (kontrolni broj se ne slaže) — proverite ga na kartici „Ustanova”."
          : "";

  return (
    <div className="space-y-6">
      {/* 1. Gotovi izgledi */}
      <Card>
        <CardHeader icon={<LuFileText />} title="1. Izaberite izgled" description="Kliknite izgled koji vam se dopada. Posle ga možete doraditi na specifikaciji ispod." />
        <CardBody>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-6">
            {SPEC_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setPreset(p)} aria-label={`Izgled ${p.name}`} className="group rounded-xl border-2 border-gray-200 p-2 text-left transition hover:border-[#0072B2] hover:shadow-theme-md dark:border-gray-700">
                <PresetThumb preset={p} base={data ?? form} facility={facility} />
                <p className="mt-2 font-semibold text-gray-900 dark:text-white">{p.name}</p>
                <p className="line-clamp-3 text-xs text-gray-500 dark:text-gray-400">{p.description}</p>
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* 2. Specifikacija koja se uređuje */}
        <div className="min-w-0 space-y-3">
          <Card>
            <CardHeader icon={<LuHand />} title="2. Uredite specifikaciju" description="Ovako izgleda specifikacija (primer podataka)." />
            <CardBody className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <Hint icon={<LuHand className="h-5 w-5" />} text="Uhvatite deo mišem i prevucite ga levo, desno, iznad ili ispod drugog dela. Plava linija pokazuje gde će pasti." />
                <Hint icon={<LuMousePointerClick className="h-5 w-5" />} text="Kliknite tekst (naziv, naslov, red tabele) da ga promenite ili sakrijete. I redove unutar dela možete prevući." />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">Dodaj:</span>
                <Button size="sm" variant="outline" startIcon={<LuType className="h-4 w-4" />} disabled={customCount >= MAX_CUSTOM} onClick={() => addBlock("text")}>
                  Tekst
                </Button>
                <Button size="sm" variant="outline" startIcon={<LuMinus className="h-4 w-4" />} disabled={customCount >= MAX_CUSTOM} onClick={() => addBlock("line")}>
                  Liniju
                </Button>
                <Button size="sm" variant="outline" startIcon={<LuSquareDashed className="h-4 w-4" />} disabled={customCount >= MAX_CUSTOM} onClick={() => addBlock("space")}>
                  Prazan prostor
                </Button>
              </div>
            </CardBody>
          </Card>

          <div className="overflow-x-auto rounded-2xl bg-gray-200/70 p-3 dark:bg-gray-800 sm:p-6" onClick={() => setSelected(null)}>
            <div className={`mx-auto w-full min-w-[640px] max-w-[820px] select-none pt-14 ${drag.state ? "cursor-grabbing" : ""}`} role="region" aria-label="Specifikacija za uređivanje">
              <div className="shadow-xl">
                <SpecDocumentView doc={{ ...SAMPLE, facility, template: form }} template={form} facility={facility} linkUrl={SAMPLE_LINK} edit={editApi} />
              </div>
            </div>
          </div>

          {(hidden.length > 0 || hiddenParts.length > 0) && (
            <Card>
              <CardBody>
                <p className="mb-2 font-medium text-gray-800 dark:text-gray-200">Sakriveno — kliknite da vratite na specifikaciju:</p>
                <div className="flex flex-wrap gap-2">
                  {hidden.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => {
                        setSections((l) => showBlock(l, s.key));
                        setSelected(s.key);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-dashed border-gray-300 px-4 text-sm text-gray-700 hover:border-[#0072B2] hover:text-[#005A8C] dark:border-gray-600 dark:text-gray-300"
                    >
                      <LuPlus className="h-4 w-4" /> {sectionName(s)}
                    </button>
                  ))}
                  {hiddenParts.map(({ s, p }) => (
                    <button
                      key={`${s.key}-${p.key}`}
                      type="button"
                      onClick={() => setParts(s.key, (parts) => parts.map((x) => (x.key === p.key ? { ...x, enabled: true } : x)))}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-dashed border-gray-300 px-4 text-sm text-gray-700 hover:border-[#0072B2] hover:text-[#005A8C] dark:border-gray-600 dark:text-gray-300"
                    >
                      <LuPlus className="h-4 w-4" /> {partLabel(s.key, p)} <span className="text-gray-400">· {sectionName(s)}</span>
                    </button>
                  ))}
                </div>
              </CardBody>
            </Card>
          )}
        </div>

        {/* 3. Boja, slova, QR kod */}
        <div className="space-y-6 xl:sticky xl:top-20">
          <Card>
            <CardHeader title="Boja i slova" />
            <CardBody className="space-y-5">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Boja">
                {SWATCHES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    title={s.label}
                    aria-label={s.label}
                    aria-pressed={form.accentColor === s.value}
                    onClick={() => change((t) => ({ ...t, accentColor: s.value }))}
                    className={`flex h-10 w-10 items-center justify-center rounded-full ring-offset-2 transition dark:ring-offset-gray-900 ${form.accentColor === s.value ? "ring-2 ring-gray-900 dark:ring-white" : "hover:scale-110"}`}
                    style={{ backgroundColor: s.value }}
                  >
                    {form.accentColor === s.value && <LuCheck className="h-5 w-5 text-white" />}
                  </button>
                ))}
                <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 px-3 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400">
                  <input type="color" value={form.accentColor} onChange={(e) => change((t) => ({ ...t, accentColor: e.target.value.toLowerCase() }), "color")} className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" aria-label="Druga boja" />
                  Druga
                </label>
              </div>
              <div role="group" aria-label="Veličina slova">
                <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Veličina slova</p>
                <div className="grid grid-cols-3 gap-2">
                  {FONT_SIZES.map(([n, l]) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={form.fontSize === n}
                      onClick={() => change((t) => ({ ...t, fontSize: n }))}
                      className={`min-h-[48px] rounded-lg border-2 font-medium transition ${form.fontSize === n ? "border-[#0072B2] bg-[#0072B2]/10 text-[#005A8C] dark:text-[#8CCBF2]" : "border-gray-200 text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:text-gray-300"}`}
                      style={{ fontSize: n + 4 }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={<LuQrCode />} title="QR kod" description="Kod koji se štampa na specifikaciji." />
            <CardBody className="space-y-4">
              <div role="radiogroup" aria-label="Šta radi QR kod" className="space-y-2">
                {(
                  [
                    ["payment", "Za plaćanje", "Porodica skenira kod u aplikaciji svoje banke i nalog za uplatu se sam popuni (NBS IPS QR)."],
                    ["link", "Za pregled na mreži", "Kod otvara specifikaciju na telefonu."],
                    ["both", "Oba koda", "Jedan za plaćanje i jedan za pregled."],
                  ] as Array<[SpecQr["mode"], string, string]>
                ).map(([v, l, d]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={qr.mode === v}
                    onClick={() => {
                      setQr({ mode: v });
                      // Stari naslov "Pregled na mreži" ne odgovara kodu za plaćanje
                      if (v === "payment") setSections((l) => l.map((x) => (x.key === "qr" && x.title.trim() === "Pregled na mreži" ? { ...x, title: "" } : x)));
                    }}
                    className={`block w-full rounded-xl border-2 p-3 text-left transition ${qr.mode === v ? "border-[#0072B2] bg-[#0072B2]/5" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"}`}
                  >
                    <span className="flex items-center gap-2 font-medium text-gray-900 dark:text-white">
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${qr.mode === v ? "border-[#0072B2]" : "border-gray-300"}`}>
                        {qr.mode === v && <span className="h-2.5 w-2.5 rounded-full bg-[#0072B2]" />}
                      </span>
                      {l}
                    </span>
                    <span className="mt-0.5 block pl-7 text-sm text-gray-500 dark:text-gray-400">{d}</span>
                  </button>
                ))}
              </div>
              {qr.mode !== "link" && (
                <>
                  {accountProblem && (
                    <p className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">{accountProblem}</p>
                  )}
                  <Field label="Svrha plaćanja" htmlFor="qr-purpose" hint="Najviše 35 znakova posle popunjavanja. Može {korisnik} i {period}.">
                    <Input id="qr-purpose" maxLength={120} value={qr.purpose} onChange={(e) => setQr({ purpose: e.target.value.replace(/\|/g, "") }, "purpose")} />
                  </Field>
                  <Field label="Šifra plaćanja" htmlFor="qr-code" hint="Tri cifre, npr. 221 (promet robe i usluga — finalna potrošnja). Proverite sa knjigovođom.">
                    <Input id="qr-code" inputMode="numeric" maxLength={3} value={qr.paymentCode} onChange={(e) => setQr({ paymentCode: e.target.value.replace(/\D/g, "").slice(0, 3) }, "code")} className="max-w-[100px]" />
                  </Field>
                </>
              )}
            </CardBody>
          </Card>

          <details className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
            <summary className="cursor-pointer px-5 py-4 font-medium text-gray-800 dark:text-gray-200">
              Više podešavanja <span className="text-sm font-normal text-gray-500">(stil, podnožje, link)</span>
            </summary>
            <div className="space-y-4 border-t border-gray-100 px-5 py-4 dark:border-gray-800">
              {STYLE_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`st-${f.key}`}>
                  <Select id={`st-${f.key}`} value={style[f.key]} onChange={(e) => setStyle({ [f.key]: e.target.value } as Partial<SpecStyle>)}>
                    {f.options.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
              <Checkbox id="st-stripe" checked={style.stripe} onChange={(e) => setStyle({ stripe: e.target.checked })} label="Traka u boji na vrhu strane" />
              <Checkbox id="st-group" checked={form.groupItems} onChange={(e) => change((t) => ({ ...t, groupItems: e.target.checked }))} label="Stavke po grupama" description="Lekovi, potrošni materijal, analize... svaka grupa sa naslovom." />
              <Field label="Podnožje svake strane" htmlFor="st-footer" hint="Prazno = „Uplata na račun: …” iz podataka ustanove.">
                <Input id="st-footer" maxLength={200} value={form.texts.footer} onChange={(e) => change((t) => ({ ...t, texts: { ...t.texts, footer: e.target.value } }), "footer")} />
              </Field>
              <Field label="Link za pregled važi (dana)" htmlFor="st-days" hint="Od 1 do 365 dana.">
                <Input
                  id="st-days"
                  type="number"
                  min={1}
                  max={365}
                  value={form.shareDays}
                  onChange={(e) => change((t) => ({ ...t, shareDays: Math.max(1, Math.min(365, Math.round(Number(e.target.value) || 1))) }), "days")}
                  className="max-w-[120px]"
                />
              </Field>
            </div>
          </details>
        </div>
      </div>

      {/* Uvek vidljiva dugmad */}
      <div className="sticky bottom-0 z-30 -mx-4 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" startIcon={<LuUndo2 className="h-4 w-4" />} disabled={!canUndo} onClick={undo}>
            Poništi
          </Button>
          <Button variant="ghost" startIcon={<LuRotateCcw className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
            Početni izgled
          </Button>
          <Button variant="ghost" startIcon={<LuFileText className="h-4 w-4" />} onClick={() => setPdfOpen(true)}>
            Pogledaj PDF
          </Button>
          <span className="ml-auto text-sm text-gray-500">{dirty ? <span className="font-medium text-warning-600 dark:text-warning-400">Izmene nisu sačuvane</span> : "Sve je sačuvano"}</span>
          <Button onClick={onSave} loading={save.isPending} disabled={!dirty}>
            Sačuvaj
          </Button>
        </div>
      </div>

      {/* Natpis uz deo koji se prevlači */}
      {drag.state && (
        <div className="pointer-events-none fixed z-50 rounded-lg bg-[#0072B2] px-3 py-1.5 text-sm font-medium text-white shadow-lg" style={{ left: drag.state.x + 14, top: drag.state.y + 14 }}>
          {drag.state.target ? `Pusti ovde: ${{ left: "levo", right: "desno", top: "iznad", bottom: "ispod" }[drag.state.target.side]}` : "Prevucite na novo mesto"}
        </div>
      )}

      <SpecEditDialog
        target={editing}
        template={form}
        accent={form.accentColor}
        onClose={() => setEditing(null)}
        onSection={(key, p) => patchSection(key, p, `edit:${key}:${Object.keys(p).join()}`)}
        onPart={(section, part, p) =>
          setParts(section, (parts) => (p === null ? parts.filter((x) => x.key !== part) : parts.map((x) => (x.key === part ? { ...x, ...p } : x))), p && "text" in p ? `edit:${section}:${part}` : "")
        }
        onRemoveBlock={(key) => setSections((l) => hideBlock(l, key))}
        preview={(text) => fillLine(text, { ...fillVarsOf({ ...SAMPLE, facility }, "01.10.2026. – 30.10.2026.", facility, SAMPLE_LINK), link: SAMPLE_LINK })}
      />

      <ConfirmDialog
        open={!!preset}
        onClose={() => setPreset(null)}
        onConfirm={() => {
          if (preset) {
            change((t) => applyPreset(t, preset));
            notify.success(`Izabran izgled „${preset.name}”. Kliknite „Sačuvaj” kad budete zadovoljni.`);
          }
          setPreset(null);
        }}
        title={preset ? `Izabrati izgled „${preset.name}”?` : ""}
        description="Menjaju se raspored, boja i stil. Vaši tekstovi ostaju. Ako se predomislite, kliknite „Poništi”."
        confirmText="Izaberi"
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: (t) => {
              setForm(t);
              history.current = [];
              setCanUndo(false);
              setConfirmReset(false);
              notify.success("Vraćen je početni izgled specifikacije.");
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={reset.isPending}
        title="Vratiti početni izgled?"
        description="Raspored, tekstovi, boja i QR kod specifikacije vraćaju se na početne i odmah se čuvaju. Podaci ustanove ostaju."
        confirmText="Vrati početni"
      />

      <PdfDialog open={pdfOpen} onClose={() => setPdfOpen(false)} template={form} facility={facility} />
    </div>
  );
}

function Hint({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <p className="flex gap-3 rounded-xl bg-[#0072B2]/5 p-3 text-sm text-gray-700 dark:text-gray-300">
      <span className="mt-0.5 shrink-0 text-[#0072B2]">{icon}</span>
      {text}
    </p>
  );
}

/** Pravi umanjeni prikaz gotovog izgleda (sa podacima vaše ustanove); ne crta se ponovo pri svakoj izmeni */
const PresetThumb = memo(function PresetThumb({ preset, base, facility }: { preset: SpecPreset; base: SpecTemplate; facility: Facility }) {
  const t = useMemo(() => applyPreset(base, preset), [base, preset]);
  return (
    <div aria-hidden className="pointer-events-none relative h-[230px] overflow-hidden rounded-md bg-white ring-1 ring-gray-200 dark:ring-gray-700">
      <div className="absolute left-0 top-0 w-[820px] origin-top-left" style={{ transform: "scale(0.22)" }}>
        <SpecDocumentView doc={{ ...SAMPLE, facility, template: t }} template={t} facility={facility} linkUrl={SAMPLE_LINK} />
      </div>
    </div>
  );
});

/** PDF kakav će se štampati (sa primerom podataka) */
function PdfDialog({ open, onClose, template, facility }: { open: boolean; onClose: () => void; template: SpecTemplate; facility: Facility }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let made: string | undefined;
    setUrl(null);
    setError(null);
    void (async () => {
      try {
        const { generateSpecificationPDF } = await import("@features/specification/lib/generateSpecificationPDF");
        made = await generateSpecificationPDF({ ...SAMPLE, facility, template, mode: "preview", shareUrl: SAMPLE_LINK });
        if (!cancelled) setUrl(made ?? null);
      } catch {
        if (!cancelled) setError("PDF nije napravljen.");
      }
    })();
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [open, template, facility]);
  return (
    <Dialog open={open} onClose={onClose} title="PDF specifikacije" description="Primer podataka. Ovako se štampa i šalje mejlom." size="xl">
      <div className="h-[75vh] bg-gray-100 dark:bg-gray-800">
        {url ? <iframe title="Pregled specifikacije" src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="h-full w-full" /> : <div className="flex h-full items-center justify-center text-sm text-gray-500">{error ?? "Pravi se PDF…"}</div>}
      </div>
    </Dialog>
  );
}
