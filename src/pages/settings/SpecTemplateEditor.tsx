import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LuEye, LuLayoutList, LuLayoutTemplate, LuPalette, LuQrCode, LuRotateCcw, LuType } from "react-icons/lu";
import { Card, CardBody, CardFooter, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select, Textarea } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { useFacility } from "@entities/facility/facility";
import {
  DEFAULT_STYLE,
  SPEC_PRESETS,
  applyPreset,
  layoutRows,
  type SpecPreset,
  type SpecStyle,
  type SpecTemplate,
  type SpecTemplateTexts,
  useResetSpecTemplate,
  useSaveSpecTemplate,
  useSpecTemplate,
} from "@entities/spec-template/specTemplate";
import SpecLayoutEditor from "./SpecLayoutEditor";
import type { SpecDocument } from "@features/specification/lib/specDocument";

// Boje naglaska: zelena ustanove i paleta koju razlikuju i daltonisti (Okabe–Ito)
const SWATCHES = [
  { value: "#2c712e", label: "Zelena" },
  { value: "#0072b2", label: "Plava" },
  { value: "#d55e00", label: "Narandžasta" },
  { value: "#cc79a7", label: "Ljubičasta" },
  { value: "#009e73", label: "Tirkizna" },
  { value: "#1f2937", label: "Tamnosiva" },
];

const STYLE_FIELDS: Array<{ key: keyof SpecStyle; label: string; options: Array<[string, string]> }> = [
  { key: "header", label: "Zaglavlje ustanove", options: [["line", "Linija ispod"], ["band", "Traka u boji"], ["plain", "Bez ukrasa"]] },
  { key: "table", label: "Tabele", options: [["grid", "Sve linije"], ["lines", "Samo vodoravne linije"], ["striped", "Senčeni redovi"]] },
  { key: "total", label: "Iznos za uplatu", options: [["plain", "Običan"], ["highlight", "Istaknut bojom"]] },
  { key: "titles", label: "Naslovi delova", options: [["plain", "Obični"], ["caps", "VELIKA SLOVA"], ["underline", "Podvučeni"]] },
];

const TEXT_FIELDS: Array<{ key: keyof SpecTemplateTexts; label: string; hint?: string; placeholder?: string; multiline?: boolean; max: number }> = [
  { key: "paymentInstructions", label: "Uputstvo za uplatu", hint: "Deo „Podaci za uplatu”, ispod tekućeg računa.", multiline: true, max: 600 },
  { key: "legalNote", label: "Pravna napomena", placeholder: "npr. Ustanova nije u sistemu PDV-a.", max: 400 },
  { key: "footer", label: "Podnožje svake strane", hint: "Prazno = „Uplata na račun: …” iz podataka ustanove.", max: 200 },
  { key: "signatureLeft", label: "Potpis levo", placeholder: "npr. Sastavio", max: 60 },
  { key: "signatureRight", label: "Potpis desno", placeholder: "npr. Odgovorno lice", max: 60 },
  { key: "responsiblePerson", label: "Ime odgovornog lica", hint: "Štampa se ispod desnog potpisa.", max: 120 },
  { key: "qrCaption", label: "Tekst uz QR kod", max: 160 },
];

// Primer za pregled: sve vrste stavki, smeštaj, dug, fizikalna i napomena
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

export default function SpecTemplateEditor() {
  const formId = useId();
  const { data, isLoading, isError, refetch } = useSpecTemplate();
  const { facility } = useFacility();
  const save = useSaveSpecTemplate();
  const reset = useResetSpecTemplate();
  const [form, setForm] = useState<SpecTemplate | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [preset, setPreset] = useState<SpecPreset | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const dirty = useMemo(() => !!form && !!data && JSON.stringify(form) !== JSON.stringify(data), [form, data]);
  const preview = usePdfPreview(form, facility);

  if (isLoading) return <PageLoader />;
  if (isError) return <ErrorState message="Šablon specifikacije nije učitan." onRetry={() => refetch()} />;
  if (!form) return <PageLoader />;

  const update = (patch: Partial<SpecTemplate>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const style = { ...DEFAULT_STYLE, ...form.style };
  const setText = (key: keyof SpecTemplateTexts, value: string) => setForm((f) => (f ? { ...f, texts: { ...f.texts, [key]: value } } : f));

  const onSave = () =>
    save.mutate(form, {
      onSuccess: () => notify.success("Šablon specifikacije je sačuvan."),
      onError: (err) => notify.error(err),
    });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,44%)]">
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<LuLayoutTemplate />} title="Gotovi šabloni" description="Izaberite izgled kao polaznu tačku, pa ga doradite. Vaši tekstovi, naslovi i dodatna polja ostaju." />
          <CardBody>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
              {SPEC_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p)}
                  aria-label={`Šablon ${p.name}`}
                  className="group rounded-xl border border-gray-200 p-2 text-left transition hover:border-brand-500 hover:shadow-theme-sm dark:border-gray-700"
                >
                  <PresetThumb preset={p} />
                  <p className="mt-2 text-sm font-medium text-gray-900 dark:text-white">{p.name}</p>
                  <p className="line-clamp-2 text-xs text-gray-500 dark:text-gray-400">{p.description}</p>
                </button>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={<LuLayoutList />}
            title="Raspored specifikacije"
            description="Delovi se slažu u redove: dva dela po pola (ili tri po trećinu) staju jedan pored drugog. Prevucite deo ili ga kliknite pa koristite strelice. U naslovima i tekstu možete koristiti polja kao {period} i {korisnik}."
          />
          <CardBody>
            <SpecLayoutEditor sections={form.sections} accent={form.accentColor} onChange={(sections) => update({ sections })} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<LuPalette />} title="Izgled" description="Boja naglaska, veličina slova i stil zaglavlja, tabela i naslova." />
          <CardBody className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Boja naglaska</legend>
              <div className="flex flex-wrap items-center gap-2">
                {SWATCHES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    title={s.label}
                    aria-label={s.label}
                    aria-pressed={form.accentColor === s.value}
                    onClick={() => update({ accentColor: s.value })}
                    className={`h-9 w-9 rounded-full ring-offset-2 transition dark:ring-offset-gray-900 ${form.accentColor === s.value ? "ring-2 ring-gray-900 dark:ring-white" : "hover:scale-110"}`}
                    style={{ backgroundColor: s.value }}
                  />
                ))}
                <label className="ml-1 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) => update({ accentColor: e.target.value.toLowerCase() })}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-700 dark:bg-gray-900"
                    aria-label="Druga boja"
                  />
                  Druga boja
                </label>
              </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Veličina slova" htmlFor={`${formId}-fs`}>
                <Select id={`${formId}-fs`} value={form.fontSize} onChange={(e) => update({ fontSize: Number(e.target.value) })}>
                  {[8, 9, 10, 11, 12, 13, 14].map((n) => (
                    <option key={n} value={n}>
                      {n} pt{n === 11 ? " (podrazumevano)" : n <= 9 ? " (sitno)" : n >= 13 ? " (krupno)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              {STYLE_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`${formId}-st-${f.key}`}>
                  <Select id={`${formId}-st-${f.key}`} value={style[f.key]} onChange={(e) => update({ style: { ...style, [f.key]: e.target.value } as SpecStyle })}>
                    {f.options.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <Checkbox
              id={`${formId}-group`}
              checked={form.groupItems}
              onChange={(e) => update({ groupItems: e.target.checked })}
              label="Stavke po grupama"
              description="Stavke specifikacije se štampaju razvrstane sa naslovom grupe (analize, lekovi, potrošni materijal...)."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<LuType />} title="Tekstovi na računu" description="Podaci ustanove (naziv, adresa, PIB, MB, tekući račun) menjaju se na kartici Ustanova." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            {TEXT_FIELDS.map((f) => (
              <div key={f.key} className={f.multiline || f.key === "footer" || f.key === "legalNote" ? "sm:col-span-2" : ""}>
                <Field label={f.label} htmlFor={`${formId}-${f.key}`} hint={f.hint}>
                  {f.multiline ? (
                    <Textarea id={`${formId}-${f.key}`} rows={3} maxLength={f.max} value={form.texts[f.key]} placeholder={f.placeholder} onChange={(e) => setText(f.key, e.target.value)} />
                  ) : (
                    <Input id={`${formId}-${f.key}`} maxLength={f.max} value={form.texts[f.key]} placeholder={f.placeholder} onChange={(e) => setText(f.key, e.target.value)} />
                  )}
                </Field>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<LuQrCode />} title="QR kod i slanje mejlom" description="QR kod na specifikaciji i link u mejlu otvaraju specifikaciju na mreži, bez prijave. Link je tajan i ističe." />
          <CardBody>
            <Field label="Link važi (dana)" htmlFor={`${formId}-days`} hint="Od 1 do 365 dana. Linkovi jedne specifikacije mogu se poništiti iz dijaloga „Pošalji mejlom”.">
              <Input
                id={`${formId}-days`}
                type="number"
                min={1}
                max={365}
                value={form.shareDays}
                onChange={(e) => update({ shareDays: Math.max(1, Math.min(365, Math.round(Number(e.target.value) || 1))) })}
                className="max-w-[140px]"
              />
            </Field>
          </CardBody>
        </Card>
      </div>

      {/* Pregled uživo: PDF sa primerom podataka, osvežava se dok se menja šablon */}
      <div className="xl:sticky xl:top-20">
        <Card>
          <CardHeader icon={<LuEye />} title="Pregled" description="Primer specifikacije sa izmenama (još nesačuvanim)." />
          <CardBody className="p-0 sm:p-0">
            <div className="relative h-[70vh] min-h-[420px] bg-gray-100 dark:bg-gray-800">
              {preview.url ? (
                <iframe title="Pregled specifikacije" src={`${preview.url}#toolbar=0&navpanes=0&view=FitH`} className="h-full w-full" />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-gray-500">{preview.error ?? "Pravi se pregled…"}</div>
              )}
              {preview.busy && preview.url && <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs text-gray-600 shadow">Osvežavanje…</span>}
            </div>
          </CardBody>
          <CardFooter className="flex-wrap">
            <Button variant="ghost" size="sm" className="mr-auto" startIcon={<LuRotateCcw className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
              Vrati podrazumevano
            </Button>
            {dirty && <span className="text-xs text-warning-600 dark:text-warning-400">Nesačuvane izmene</span>}
            <Button onClick={onSave} loading={save.isPending} disabled={!dirty}>
              Sačuvaj šablon
            </Button>
          </CardFooter>
        </Card>
      </div>

      <ConfirmDialog
        open={!!preset}
        onClose={() => setPreset(null)}
        onConfirm={() => {
          if (preset) {
            setForm((f) => (f ? applyPreset(f, preset) : f));
            notify.success(`Primenjen šablon „${preset.name}”. Sačuvajte kad budete zadovoljni.`);
          }
          setPreset(null);
        }}
        title={preset ? `Primeniti šablon „${preset.name}”?` : ""}
        description="Menjaju se raspored, boja i stil. Tekstovi, naslovi i dodatna polja ostaju. Ništa se ne čuva dok ne kliknete „Sačuvaj šablon”."
        confirmText="Primeni"
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: (t) => {
              setForm(t);
              setConfirmReset(false);
              notify.success("Vraćen je podrazumevani šablon.");
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={reset.isPending}
        title="Vratiti podrazumevani šablon?"
        description="Raspored, naslovi, boja i tekstovi specifikacije vraćaju se na početne. Podaci ustanove ostaju."
        confirmText="Vrati podrazumevano"
      />
    </div>
  );
}

/** Umanjeni prikaz gotovog šablona: redovi delova u boji šablona */
function PresetThumb({ preset }: { preset: SpecPreset }) {
  const rows = layoutRows(preset.layout.map((l) => ({ ...l, width: l.width ?? "full" })));
  const span = { full: "col-span-6", twoThirds: "col-span-4", half: "col-span-3", third: "col-span-2" } as const;
  const big = new Set(["items", "totals", "lodging"]);
  return (
    <div aria-hidden className="aspect-[3/4] overflow-hidden rounded-md bg-white p-2 ring-1 ring-gray-200 dark:ring-gray-700">
      <div className="space-y-1">
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-6 gap-1">
            {row.map((b) => {
              const header = b.key === "header";
              const band = header && preset.style.header === "band";
              return (
                <div
                  key={b.key}
                  className={`${span[b.width]} rounded-sm ${big.has(b.key) ? "h-4" : b.key === "qr" ? "h-3.5" : "h-2.5"}`}
                  style={{
                    backgroundColor: band ? preset.accentColor : b.key === "totals" && preset.style.total === "highlight" ? `${preset.accentColor}55` : `${preset.accentColor}${header ? "33" : "1a"}`,
                    borderBottom: header && preset.style.header === "line" ? `2px solid ${preset.accentColor}` : undefined,
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** PDF pregled sa primerom podataka; pravi se 500 ms posle poslednje izmene */
function usePdfPreview(template: SpecTemplate | null, facility: SpecDocument["facility"]) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = template ? JSON.stringify(template) + (facility?.logo?.length ?? 0) + JSON.stringify({ ...facility, logo: "" }) : "";

  useEffect(() => {
    if (!template) return;
    let cancelled = false;
    let created: string | null = null;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const { generateSpecificationPDF } = await import("@features/specification/lib/generateSpecificationPDF");
        const next = await generateSpecificationPDF({
          ...SAMPLE,
          facility,
          template,
          mode: "preview",
          shareUrl: `${window.location.origin}/s/primer-linka-za-pregled`,
        });
        if (cancelled) {
          if (next) URL.revokeObjectURL(next);
          return;
        }
        created = next ?? null;
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return created;
        });
        setError(null);
      } catch {
        if (!cancelled) setError("Pregled nije napravljen.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Oslobađanje poslednjeg pregleda pri izlasku sa stranice
  const last = useRef<string | null>(null);
  last.current = url;
  useEffect(() => () => {
    if (last.current) URL.revokeObjectURL(last.current);
  }, []);

  return { url, busy, error };
}
