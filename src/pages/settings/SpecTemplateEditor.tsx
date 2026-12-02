import { DragEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { LuArrowDown, LuArrowUp, LuEye, LuGripVertical, LuLayoutList, LuPalette, LuQrCode, LuRotateCcw, LuType } from "react-icons/lu";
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
  SECTION_META,
  type SpecTemplate,
  type SpecTemplateTexts,
  useResetSpecTemplate,
  useSaveSpecTemplate,
  useSpecTemplate,
} from "@entities/spec-template/specTemplate";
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

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const dirty = useMemo(() => !!form && !!data && JSON.stringify(form) !== JSON.stringify(data), [form, data]);
  const preview = usePdfPreview(form, facility);

  if (isLoading) return <PageLoader />;
  if (isError) return <ErrorState message="Šablon specifikacije nije učitan." onRetry={() => refetch()} />;
  if (!form) return <PageLoader />;

  const update = (patch: Partial<SpecTemplate>) => setForm((f) => (f ? { ...f, ...patch } : f));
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
          <CardHeader
            icon={<LuLayoutList />}
            title="Raspored specifikacije"
            description="Prevucite delove (ili koristite strelice) da odredite šta ide prvo. Isključen deo se ne štampa. U naslovima možete koristiti {period}, {sledeciPeriod} i {korisnik}."
          />
          <CardBody>
            <SectionList template={form} onChange={(sections) => update({ sections })} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<LuPalette />} title="Izgled" description="Boja naglaska (naslovi, zaglavlja tabela, linija ispod zaglavlja) i veličina slova." />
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
              <Field label="Zaglavlje ustanove" htmlFor={`${formId}-align`}>
                <Select id={`${formId}-align`} value={form.headerAlign} onChange={(e) => update({ headerAlign: e.target.value as SpecTemplate["headerAlign"] })}>
                  <option value="left">Levo</option>
                  <option value="center">Na sredini</option>
                </Select>
              </Field>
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

/** Lista delova: prevlačenje mišem, strelice (tastatura), uključi/isključi i naslov */
function SectionList({ template, onChange }: { template: SpecTemplate; onChange: (sections: SpecTemplate["sections"]) => void }) {
  const listId = useId();
  const dragFrom = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const sections = template.sections;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return;
    const next = [...sections];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };
  const patch = (i: number, p: Partial<SpecTemplate["sections"][number]>) => onChange(sections.map((s, j) => (j === i ? { ...s, ...p } : s)));

  const onDragStart = (i: number) => (e: DragEvent) => {
    dragFrom.current = i;
    setDragging(i);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(i));
  };
  // Pomeranje uživo dok se prevlači: red zauzima mesto ispod kursora
  const onDragOver = (i: number) => (e: DragEvent) => {
    e.preventDefault();
    const from = dragFrom.current;
    if (from === null || from === i) return;
    move(from, i);
    dragFrom.current = i;
    setDragging(i);
  };
  const onDragEnd = () => {
    dragFrom.current = null;
    setDragging(null);
  };

  return (
    <ol className="space-y-2" aria-label="Delovi specifikacije redom">
      {sections.map((s, i) => {
        const meta = SECTION_META[s.key];
        return (
          <li
            key={s.key}
            draggable
            onDragStart={onDragStart(i)}
            onDragOver={onDragOver(i)}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={onDragEnd}
            className={`rounded-xl border p-3 transition ${
              dragging === i ? "border-brand-500 bg-brand-50 opacity-70 dark:bg-brand-500/10" : s.enabled ? "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900" : "border-dashed border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-white/[0.02]"
            }`}
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 cursor-grab text-gray-400 active:cursor-grabbing" title="Prevucite da promenite redosled" aria-hidden>
                <LuGripVertical className="h-5 w-5" />
              </span>
              <span className="mt-0.5 w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-gray-400">{i + 1}.</span>
              <div className="min-w-0 flex-1">
                <Checkbox
                  id={`${listId}-${s.key}`}
                  checked={s.enabled}
                  onChange={(e) => patch(i, { enabled: e.target.checked })}
                  label={<span className="font-medium">{meta.label}</span>}
                  description={meta.description}
                />
                {meta.titled && s.enabled && (
                  <Input
                    aria-label={`Naslov: ${meta.label}`}
                    value={s.title}
                    maxLength={120}
                    placeholder={meta.titlePlaceholder ?? "bez naslova"}
                    onChange={(e) => patch(i, { title: e.target.value })}
                    className="mt-2"
                  />
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => move(i, i - 1)}
                  disabled={i === 0}
                  aria-label={`Pomeri gore: ${meta.label}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 disabled:opacity-30 dark:text-[#8CCBF2]"
                >
                  <LuArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === sections.length - 1}
                  aria-label={`Pomeri dole: ${meta.label}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 disabled:opacity-30 dark:text-[#8CCBF2]"
                >
                  <LuArrowDown className="h-4 w-4" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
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
