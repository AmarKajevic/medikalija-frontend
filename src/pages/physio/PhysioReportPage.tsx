import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { LuDownload, LuEye, LuLock, LuPenLine, LuSave, LuTrash2 } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { paths } from "@app/paths";
import { Breadcrumbs } from "@shared/ui/page/PageHeader";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import Field from "@shared/ui/form/Field";
import { Input, Select, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import SearchSelect, { SearchOption } from "@shared/ui/combobox/SearchSelect";
import Avatar from "@shared/ui/avatar/Avatar";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { useFacility } from "@entities/facility/facility";
import { usePatients } from "@features/patients/hooks/usePatients";
import { combine, dateKey, timeKey } from "@features/calendar/model";
import ReportPreviewDialog from "@features/medical-reports/ui/ReportPreviewDialog";
import {
  emptyPhysioInput,
  MOBILITY,
  mobilityLabel,
  PHYSIO_REPORT_TYPES,
  PhysioReport,
  PhysioReportInput,
  physioInputFrom,
  physioReportTitle,
  physioSigner,
  useDeletePhysioReport,
  usePhysioReport,
  useSavePhysioReport,
  useSignPhysioReport,
} from "@features/physio-reports/model";

const TEXT_FIELDS: Array<{ key: keyof PhysioReportInput; label: string; hint?: string; rows: number }> = [
  { key: "diagnosis", label: "1. Dijagnoza / razlog terapije", hint: "Uputna dijagnoza lekara ili razlog upućivanja.", rows: 2 },
  { key: "anamnesis", label: "2. Anamneza", hint: "Tegobe, tok, šta navodi korisnik ili osoblje.", rows: 3 },
  { key: "findings", label: "3. Funkcionalni status", hint: "Obim pokreta, mišićna snaga, ravnoteža, hod, transfer.", rows: 4 },
  { key: "goals", label: "4. Ciljevi terapije", rows: 2 },
  { key: "therapy", label: "5. Sprovedena terapija", hint: "Procedure, broj tretmana i učestalost.", rows: 4 },
  { key: "progress", label: "6. Tok i rezultat", rows: 3 },
  { key: "recommendation", label: "7. Preporuka", hint: "Nastavak terapije, vežbe, pomagala, nega.", rows: 3 },
];

// Izveštaj fizioterapeuta: nov ili postojeći. Nacrt menja autor (fizioterapeut ili admin) i čuva ga
// dugmetom; potpis ga zaključava. Pre štampe uvek pregled PDF-a sa logom ustanove.
export default function PhysioReportPage() {
  const { reportId = "new" } = useParams<{ reportId: string }>();
  const isNew = reportId === "new";
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { facility } = useFacility();
  const id = useId();
  const existing = usePhysioReport(isNew ? "" : reportId);
  const save = useSavePhysioReport();
  const sign = useSignPhysioReport();
  const remove = useDeletePhysioReport();
  const { data: patientsData } = usePatients();
  const [input, setInput] = useState<PhysioReportInput | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState<"sign" | "delete" | null>(null);
  const [preview, setPreview] = useState<{ url: string; report: PhysioReport } | null>(null);
  const [exporting, setExporting] = useState<"preview" | "download" | "print" | null>(null);
  const loadedFor = useRef<string | null>(null);

  const writer = user?.role === "physiotherapist" || user?.role === "admin";
  useEffect(() => {
    if (isNew && !input) setInput(emptyPhysioInput(params.get("patient") ?? "", user?.role === "physiotherapist" ? `${user.name} ${user.lastName}` : ""));
  }, [isNew, input, params, user]);
  useEffect(() => {
    if (isNew || !existing.data || loadedFor.current === reportId) return;
    loadedFor.current = reportId;
    setInput(physioInputFrom(existing.data));
  }, [isNew, existing.data, reportId]);

  const patientOptions: SearchOption[] = useMemo(
    () =>
      ((patientsData?.patients ?? []) as Array<{ _id: string; name: string; lastName: string; dischargeDate?: string | null }>)
        .filter((p) => !p.dischargeDate || p._id === input?.patientId)
        .sort((a, b) => `${a.lastName} ${a.name}`.localeCompare(`${b.lastName} ${b.name}`, "sr"))
        .map((p) => ({ value: p._id, label: `${p.lastName} ${p.name}`, icon: <Avatar name={p.name} lastName={p.lastName} size="xs" /> })),
    [patientsData, input?.patientId]
  );

  if (!isNew && existing.isLoading) return <PageLoader label="Učitavanje izveštaja..." />;
  if (!isNew && existing.isError) return <ErrorState message="Izveštaj nije učitan ili nemate pristup." onRetry={() => existing.refetch()} />;
  if (!input) return <PageLoader />;

  const report = isNew ? undefined : existing.data;
  const mine = isNew || (report && String(report.author._id) === String(user?._id));
  const editable = writer && mine && (!report || report.status === "draft");
  const set = (patch: Partial<PhysioReportInput>) => {
    setInput((cur) => (cur ? { ...cur, ...patch } : cur));
    setDirty(true);
  };
  const visit = new Date(input.visitDate);
  const patientName = report ? `${report.patient.name} ${report.patient.lastName}` : patientOptions.find((p) => p.value === input.patientId)?.label;

  const persist = async (): Promise<PhysioReport | null> => {
    if (!input.patientId) {
      notify.error("Izaberite korisnika.");
      return null;
    }
    try {
      const saved = await save.mutateAsync({ id: isNew ? undefined : reportId, input });
      setDirty(false);
      if (isNew) {
        loadedFor.current = saved._id;
        navigate(paths.physioReport(saved._id), { replace: true });
      }
      return saved;
    } catch (err) {
      notify.error(err, "Izveštaj nije sačuvan.");
      return null;
    }
  };

  const pdf = async (mode: "preview" | "download" | "print", source?: PhysioReport) => {
    if (exporting) return;
    setExporting(mode);
    try {
      const current = source ?? (dirty && editable ? await persist() : null) ?? report;
      if (!current) return notify.error("Prvo sačuvajte izveštaj.");
      const { generatePhysioReportPDF } = await import("@features/physio-reports/lib/physioReportPdf");
      const url = await generatePhysioReportPDF(current, facility, mode);
      if (mode === "preview" && url) {
        if (preview) URL.revokeObjectURL(preview.url);
        setPreview({ url, report: current });
      }
    } catch (err) {
      notify.error(err, "PDF nije napravljen.");
    } finally {
      setExporting(null);
    }
  };

  const doSign = async () => {
    const saved = dirty || isNew ? await persist() : report;
    if (!saved) return setConfirm(null);
    sign.mutate(saved._id, {
      onSuccess: () => notify.success("Izveštaj je potpisan."),
      onError: (err) => notify.error(err),
      onSettled: () => setConfirm(null),
    });
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Fizikalna terapija", to: paths.physioReports },
          ...(input.patientId && patientName ? [{ label: patientName, to: paths.patient(input.patientId) }] : []),
          { label: isNew ? "Nov izveštaj" : physioReportTitle(input.type) },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">{isNew ? "Nov izveštaj fizioterapeuta" : physioReportTitle(input.type)}</h1>
            {report?.status === "signed" ? <Badge color="success">Potpisan</Badge> : <Badge color="warning">Nacrt</Badge>}
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {patientName ?? "Izaberite korisnika"} · {visit.toLocaleDateString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric" })}
            {editable && dirty && <span className="ml-2 text-warning-600">· Nesačuvane izmene</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isNew && (
            <>
              <Button variant="outline" size="sm" startIcon={<LuEye className="h-4 w-4" />} loading={exporting === "preview"} onClick={() => void pdf("preview")}>
                Pregled i štampa
              </Button>
              <Button variant="outline" size="sm" startIcon={<LuDownload className="h-4 w-4" />} loading={exporting === "download"} onClick={() => void pdf("download")}>
                PDF
              </Button>
            </>
          )}
          {editable && !isNew && (
            <Button variant="ghost" size="sm" className="text-error-600 hover:bg-error-50" startIcon={<LuTrash2 className="h-4 w-4" />} onClick={() => setConfirm("delete")}>
              Obriši nacrt
            </Button>
          )}
          {editable && (
            <>
              <Button variant="outline" size="sm" startIcon={<LuSave className="h-4 w-4" />} loading={save.isPending} disabled={!dirty && !isNew} onClick={() => void persist().then((r) => r && notify.success("Nacrt je sačuvan."))}>
                Sačuvaj nacrt
              </Button>
              <Button size="sm" startIcon={<LuPenLine className="h-4 w-4" />} disabled={!input.patientId} onClick={() => setConfirm("sign")}>
                Potpiši
              </Button>
            </>
          )}
        </div>
      </div>

      {!editable && report ? (
        <Card>
          <CardBody className="space-y-5">
            {report.status === "signed" && (
              <p className="flex items-center gap-2 rounded-lg bg-gray-50 px-4 py-2.5 text-sm text-gray-600 dark:bg-white/[0.03] dark:text-gray-400">
                <LuLock className="h-4 w-4 shrink-0" />
                Potpisao/la {physioSigner(report)} {report.signedAt ? new Date(report.signedAt).toLocaleString("sr-Latn-RS", { dateStyle: "short", timeStyle: "short" }) : ""}. Izveštaj je zaključan.
              </p>
            )}
            {(report.mobility || report.pain !== null) && (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {report.mobility && (
                  <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/[0.03]">
                    <dt className="text-xs text-gray-500 dark:text-gray-400">Pokretljivost</dt>
                    <dd className="text-sm font-semibold text-gray-900 dark:text-white">{mobilityLabel(report.mobility)}</dd>
                  </div>
                )}
                {report.pain !== null && (
                  <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/[0.03]">
                    <dt className="text-xs text-gray-500 dark:text-gray-400">Bol (0–10)</dt>
                    <dd className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">{report.pain}</dd>
                  </div>
                )}
              </dl>
            )}
            {TEXT_FIELDS.map((f) =>
              report[f.key as keyof PhysioReport] ? (
                <section key={f.key}>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">{f.label.replace(/^\d\.\s*/, "")}</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-gray-800 dark:text-gray-200">{String(report[f.key as keyof PhysioReport])}</p>
                </section>
              ) : null
            )}
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">Fizioterapeut</h3>
              <p className="text-sm text-gray-800 dark:text-gray-200">{physioSigner(report)}</p>
            </section>
          </CardBody>
        </Card>
      ) : !editable ? (
        <ErrorState message="Izveštaj piše fizioterapeut." />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Osnovno" />
            <CardBody className="grid gap-4 md:grid-cols-3">
              <Field label="Korisnik" htmlFor={`${id}-patient`} className="md:col-span-1">
                <SearchSelect id={`${id}-patient`} value={input.patientId ?? ""} disabled={!isNew} onChange={(v) => set({ patientId: v })} options={patientOptions} placeholder="Kucajte ime ili prezime..." />
              </Field>
              <Field label="Vrsta izveštaja" htmlFor={`${id}-type`}>
                <Select id={`${id}-type`} value={input.type} onChange={(e) => set({ type: e.target.value as PhysioReportInput["type"] })}>
                  {PHYSIO_REPORT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.short}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Datum" htmlFor={`${id}-date`}>
                <DateInput id={`${id}-date`} value={dateKey(visit)} max={dateKey(new Date())} fromYear={2020} onChange={(d) => d && set({ visitDate: combine(d, timeKey(visit)).toISOString() })} />
              </Field>
              <Field label="Pokretljivost" htmlFor={`${id}-mob`}>
                <Select id={`${id}-mob`} value={input.mobility} onChange={(e) => set({ mobility: e.target.value as PhysioReportInput["mobility"] })}>
                  <option value="">Nije procenjeno</option>
                  {MOBILITY.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Bol (0–10)" htmlFor={`${id}-pain`} hint="Vizuelno-analogna skala.">
                <Input id={`${id}-pain`} inputMode="numeric" value={input.pain} onChange={(e) => set({ pain: e.target.value.replace(/[^\d]/g, "").slice(0, 2) })} placeholder="npr. 5" />
              </Field>
              <Field label="Fizioterapeut" htmlFor={`${id}-ther`} hint={user?.role === "admin" ? "Upišite fizioterapeuta u čije ime unosite izveštaj." : undefined}>
                <Input id={`${id}-ther`} value={input.therapistName} onChange={(e) => set({ therapistName: e.target.value })} maxLength={120} />
              </Field>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Izveštaj" description="Redosled kao na štampi." />
            <CardBody className="space-y-4">
              {TEXT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`${id}-${f.key}`} hint={f.hint}>
                  <Textarea id={`${id}-${f.key}`} rows={f.rows} value={String(input[f.key] ?? "")} onChange={(e) => set({ [f.key]: e.target.value } as Partial<PhysioReportInput>)} />
                </Field>
              ))}
            </CardBody>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirm === "sign"}
        onClose={() => setConfirm(null)}
        onConfirm={() => void doSign()}
        loading={sign.isPending || save.isPending}
        variant="primary"
        title="Potpisati izveštaj?"
        description="Posle potpisa izveštaj se ne može menjati, a vide ga uprava, doktor i sestre."
        confirmText="Potpiši"
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        loading={remove.isPending}
        title="Obrisati nacrt?"
        description="Nacrt će biti trajno obrisan."
        confirmText="Obriši"
        onConfirm={() =>
          remove.mutate(reportId, {
            onSuccess: () => {
              notify.success("Nacrt je obrisan.");
              navigate(input.patientId ? paths.patient(input.patientId) : paths.physioReports, { replace: true });
            },
            onError: (err) => notify.error(err),
          })
        }
      />
      <ReportPreviewDialog
        title="Pregled izveštaja fizioterapeuta"
        url={preview?.url ?? null}
        draft={preview?.report.status !== "signed"}
        busy={exporting}
        onClose={() => {
          if (preview) URL.revokeObjectURL(preview.url);
          setPreview(null);
        }}
        onPrint={() => preview && void pdf("print", preview.report)}
        onDownload={() => preview && void pdf("download", preview.report)}
      />
    </div>
  );
}
