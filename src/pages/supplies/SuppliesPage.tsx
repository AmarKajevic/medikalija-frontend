import { FormEvent, useId, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { LuCirclePause, LuPencil, LuPlus, LuPrinter, LuTrash2 } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { isManager, paths } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import Tabs from "@shared/ui/tabs/Tabs";
import SearchSelect, { type SearchOption } from "@shared/ui/combobox/SearchSelect";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { formatRSD } from "@shared/lib/format";
import { usePatients } from "@features/patients/hooks/usePatients";
import {
  PROVIDERS,
  STATUS_LABEL,
  SUPPLY_KIND,
  providerLabel,
  recurringText,
  useCreateSupplyEntry,
  useDeleteSupplyEntry,
  useSupplyEntries,
  useSupplyOptions,
  type SupplyEntry,
  type SupplyKind,
  type SupplyProvider,
  type SupplyStatus,
} from "@features/supplies/model";
import SupplyOptionsCard from "@features/supplies/ui/SupplyOptionsCard";
import StopSupplyDialog, { type StopTarget } from "@features/supplies/ui/StopSupplyDialog";
import PhysioEditDialog from "@features/supplies/ui/PhysioEditDialog";
import { printHygienePackage } from "@features/supplies/hygienePackage";

// "Usluge perionice veša", "Higijenski paket" i "Dodatne fizikalne terapije" (admin i socijalni
// radnik): opcije sa cenom, unos za korisnika i od koga je. Od doma ide u specifikaciju (poslednja
// stavka); kad unese socijalni radnik, prvo odobrava uprava ("Za odobrenje"). Mesečna usluga se
// sama naplaćuje u svakom periodu dok je uprava ne obustavi.

const STATUS_COLOR: Record<SupplyStatus, "warning" | "success" | "error" | "light" | "info"> = {
  pending: "warning",
  processing: "info",
  accepted: "success",
  rejected: "error",
  logged: "light",
};

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

interface PatientRow {
  _id: string;
  name: string;
  lastName: string;
  dischargeDate?: string | null;
}

// Tri usluge su jedna stavka menija ("Dodatne usluge"), sa karticama; svaka kartica ima svoju adresu
const KIND_PATH: Record<SupplyKind, string> = { laundry: paths.laundry, hygiene: paths.hygiene, physio: paths.physioExtras };

export default function SuppliesPage({ kind }: { kind: SupplyKind }) {
  const meta = SUPPLY_KIND[kind];
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Dodatne usluge"
        description={
          meta.recordOnly
            ? meta.description
            : `${meta.description} Od doma se naplaćuje u specifikaciji; mesečna usluga se sama upisuje svakog meseca dok je uprava ne obustavi. Od porodice, srodnika ili staratelja samo se beleži.`
        }
      />
      <Tabs
        className="mb-6"
        value={kind}
        onChange={(k) => navigate(KIND_PATH[k])}
        items={(Object.keys(SUPPLY_KIND) as SupplyKind[]).map((k) => ({ value: k, label: SUPPLY_KIND[k].title }))}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(340px,420px)_1fr]">
        <div className="space-y-6">
          {/* Paketi sa cenom su u "Šabloni i cene"; ovde su samo varijante dodatne fizikalne (bez cene) */}
          {meta.recordOnly && <SupplyOptionsCard kind={kind} />}
          <NewEntryCard kind={kind} />
        </div>
        <div className="space-y-6">
          {!meta.recordOnly && <RunningCard kind={kind} />}
          <EntriesCard kind={kind} />
        </div>
      </div>
    </>
  );
}

// Paketi i cene perionice i higijenskog paketa: "Šabloni i cene" (administrator)
function NoPackagesHint({ kind }: { kind: SupplyKind }) {
  const { user } = useAuth();
  return user?.role === "admin" ? (
    <>
      Paketi i cene se dodaju u{" "}
      <Link to={paths.catalogSection(kind)} className="font-medium text-brand-600 underline dark:text-brand-400">
        Šabloni i cene
      </Link>
      .
    </>
  ) : (
    "Pakete i cene dodaje administrator u „Šabloni i cene”."
  );
}

function NewEntryCard({ kind }: { kind: SupplyKind }) {
  const id = useId();
  const { user } = useAuth();
  const manager = isManager(user?.role);
  const { data: options = [] } = useSupplyOptions(kind);
  const { data: patientsData } = usePatients();
  const create = useCreateSupplyEntry();
  const meta = SUPPLY_KIND[kind];
  const empty = { patientId: "", optionId: "", amount: "1", provider: (meta.recordOnly ? "home" : "") as SupplyProvider | "", providerName: "", date: todayKey(), note: "", recurring: true };
  const [f, setF] = useState(empty);
  const set = (p: Partial<typeof f>) => setF((cur) => ({ ...cur, ...p }));

  const patientOptions: SearchOption[] = useMemo(
    () =>
      ((patientsData?.patients ?? []) as PatientRow[])
        .filter((p) => !p.dischargeDate)
        .sort((a, b) => `${a.lastName} ${a.name}`.localeCompare(`${b.lastName} ${b.name}`, "sr"))
        .map((p) => ({ value: p._id, label: `${p.lastName} ${p.name}` })),
    [patientsData]
  );
  const option = options.find((o) => o._id === f.optionId);
  const amount = Number(f.amount.replace(",", "."));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.patientId) return notify.error("Izaberite korisnika.");
    if (!f.optionId) return notify.error(meta.recordOnly ? "Izaberite opciju." : "Izaberite paket.");
    if (!f.provider) return notify.error("Izaberite od koga je.");
    if (!(amount > 0)) return notify.error("Količina mora biti veća od nule.");
    create.mutate(
      {
        kind,
        patientId: f.patientId,
        optionId: f.optionId,
        amount,
        provider: f.provider,
        providerName: f.provider === "home" ? "" : f.providerName,
        date: f.date,
        note: f.note,
        recurring: !meta.recordOnly && f.provider === "home" && f.recurring,
      },
      {
        onSuccess: (r) => {
          notify.success(r.message);
          setF({ ...empty, patientId: f.patientId });
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <Card>
      <CardHeader
        icon={<LuPlus />}
        title="Novi unos"
        actions={
          kind === "hygiene" && (
            <Button size="xs" variant="outline" startIcon={<LuPrinter className="h-3.5 w-3.5" />} onClick={() => printHygienePackage(patientOptions.find((o) => o.value === f.patientId)?.label)}>
              Štampaj sadržaj paketa
            </Button>
          )
        }
      />
      <CardBody>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Korisnik" htmlFor={`${id}-p`}>
            <SearchSelect id={`${id}-p`} value={f.patientId} onChange={(v) => set({ patientId: v })} options={patientOptions} placeholder="Kucajte ime ili prezime..." />
          </Field>
          <Field label={meta.recordOnly ? "Opcija" : "Paket"} htmlFor={`${id}-o`} hint={options.length === 0 ? (meta.recordOnly ? "Prvo dodajte opciju u „Opcije” iznad." : <NoPackagesHint kind={kind} />) : undefined}>
            <Select id={`${id}-o`} value={f.optionId} onChange={(e) => set({ optionId: e.target.value })} disabled={options.length === 0}>
              <option value="">Izaberite...</option>
              {options.map((o) => (
                <option key={o._id} value={o._id}>
                  {meta.recordOnly ? o.name : `${o.name} — ${formatRSD(o.priceRSD)}`}
                </option>
              ))}
            </Select>
          </Field>

          {!meta.recordOnly && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Od koga je</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PROVIDERS.map((p) => (
                  <label
                    key={p.value}
                    className={`flex cursor-pointer flex-col rounded-lg border-2 px-3 py-2 text-sm transition ${f.provider === p.value ? "border-[#0072B2] bg-[#0072B2]/5" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"}`}
                  >
                    <input type="radio" name={`${id}-prov`} className="sr-only" checked={f.provider === p.value} onChange={() => set({ provider: p.value })} />
                    <span className="font-medium text-gray-900 dark:text-white">{p.label}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">{p.hint}</span>
                    {p.value === "home" && option && (
                      <span className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                        Cena: {formatRSD(option.priceRSD)}
                        {f.provider === "home" && f.recurring ? " mesečno" : ""}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {f.provider === "home" && !meta.recordOnly && (
            <Checkbox
              id={`${id}-r`}
              checked={f.recurring}
              onChange={(e) => set({ recurring: e.target.checked })}
              label="Naplaćuje se svakog meseca"
              description="Sama se upisuje u specifikaciju svakog perioda, dok je uprava ne obustavi. Isključite za jednokratnu uslugu."
            />
          )}
          {f.provider && f.provider !== "home" && (
            <Field label="Ko tačno" htmlFor={`${id}-pn`}>
              <Input id={`${id}-pn`} value={f.providerName} maxLength={120} onChange={(e) => set({ providerName: e.target.value })} placeholder="npr. ćerka Jovana, staratelj" />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Količina" htmlFor={`${id}-a`}>
              <Input id={`${id}-a`} inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
            <Field label={meta.recordOnly ? "Od datuma" : f.provider === "home" && f.recurring ? "Datum početka korišćenja" : "Datum"} htmlFor={`${id}-d`}>
              <DateInput id={`${id}-d`} value={f.date} onChange={(v) => set({ date: v })} />
            </Field>
          </div>
          <Field label="Napomena" htmlFor={`${id}-n`}>
            <Textarea id={`${id}-n`} rows={2} maxLength={500} value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>

          {f.provider === "home" && !meta.recordOnly && option && amount > 0 && (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-white/5 dark:text-gray-300">
              Naplata: <strong>{formatRSD(option.priceRSD * amount)}</strong>
              {f.recurring ? " svakog meseca" : ""} —{" "}
              {manager ? "ide odmah u specifikaciju (poslednja stavka)." : "ide upravi na odobrenje, pa u specifikaciju."}
            </p>
          )}
          <Button type="submit" className="w-full" loading={create.isPending}>
            Sačuvaj
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

// Mesečne usluge koje traju: uprava ovde bira dan kada je korisnik prestao (Obustavi)
function RunningCard({ kind }: { kind: SupplyKind }) {
  const { user } = useAuth();
  const manager = isManager(user?.role);
  const { data: running = [], isLoading } = useSupplyEntries({ kind, running: true });
  const [stopping, setStopping] = useState<StopTarget | null>(null);

  return (
    <Card>
      <CardHeader
        icon={<LuCirclePause />}
        title={`Mesečne usluge u toku${running.length ? ` (${running.length})` : ""}`}
        description={
          manager
            ? "Naplaćuju se same svakog meseca. Kad korisnik prestane, kliknite Obustavi i izaberite datum."
            : "Naplaćuju se same svakog meseca. Kad korisnik prestane, uprava ih obustavlja."
        }
      />
      <CardBody className="p-0 sm:p-0">
        {isLoading ? null : running.length === 0 ? (
          <p className="px-5 py-4 text-sm text-gray-500">
            Nema mesečnih usluga u toku. Usluga unesena „od doma” sa uključenim „Naplaćuje se svakog meseca” pojavljuje se ovde, sa dugmetom Obustavi.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {running.map((e) => (
              <li key={e._id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {typeof e.patient === "object" ? (
                      <Link to={paths.patient(e.patient._id)} className="hover:underline">
                        {e.patient.name} {e.patient.lastName}
                      </Link>
                    ) : (
                      "Korisnik"
                    )}
                  </p>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    {e.name} · <span className="tabular-nums">{formatRSD(e.unitPriceRSD * e.amount)}</span> · {recurringText(e)}
                  </p>
                </div>
                {manager && (
                  <Button
                    variant="danger"
                    startIcon={<LuCirclePause className="h-4 w-4" />}
                    onClick={() => setStopping({ _id: e._id, patientId: typeof e.patient === "string" ? e.patient : e.patient._id, name: e.name, date: e.date })}
                  >
                    Obustavi
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      <StopSupplyDialog target={stopping} onClose={() => setStopping(null)} />
    </Card>
  );
}

function EntriesCard({ kind }: { kind: SupplyKind }) {
  const { user } = useAuth();
  const manager = isManager(user?.role);
  const { data: entries = [], isLoading } = useSupplyEntries({ kind });
  const remove = useDeleteSupplyEntry();
  const [deleting, setDeleting] = useState<SupplyEntry | null>(null);
  const [editing, setEditing] = useState<SupplyEntry | null>(null);
  const physio = kind === "physio";

  // Dodatna fizikalna je samo evidencija: menja je i briše svako ko vodi dodatne usluge
  const canDelete = (e: SupplyEntry) =>
    manager || e.kind === "physio" || (typeof e.createdBy === "object" && String(e.createdBy._id) === String(user?._id) && e.status !== "accepted" && e.status !== "processing");

  return (
    <Card>
      <CardHeader title="Poslednji unosi" description="Za korisnike doma, najnoviji prvi." />
      <CardBody className="p-0 sm:p-0">
        {isLoading ? null : entries.length === 0 ? (
          <EmptyState compact title="Još nema unosa" description="Novi unos dodajte levo." />
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {entries.map((e) => (
              <li key={e._id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {typeof e.patient === "object" ? (
                      <Link to={paths.patient(e.patient._id)} className="hover:underline">
                        {e.patient.name} {e.patient.lastName}
                      </Link>
                    ) : (
                      "Korisnik"
                    )}
                    <span className="font-normal text-gray-500"> · {formatDay(e.date)}</span>
                  </p>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    {e.name}
                    {e.amount !== 1 && ` × ${String(e.amount).replace(".", ",")}`}
                    {!SUPPLY_KIND[kind].recordOnly && (
                      <>
                        {" "}
                        · {providerLabel(e.provider)}
                        {e.providerName && ` (${e.providerName})`}
                        {e.provider === "home" && <span className="tabular-nums text-gray-500"> · {formatRSD(e.unitPriceRSD * e.amount)}</span>}
                      </>
                    )}
                  </p>
                  {e.recurring && <p className="text-xs font-medium text-gray-600 dark:text-gray-400">{recurringText(e)}</p>}
                  {e.note && <p className="text-xs text-gray-500">{e.note}</p>}
                  {e.status === "rejected" && e.rejectReason && <p className="text-xs text-error-600">Odbijeno: {e.rejectReason}</p>}
                </div>
                <Badge size="sm" color={e.recurring && e.endDate ? "light" : STATUS_COLOR[e.status]}>
                  {e.recurring && e.status === "accepted" ? (e.endDate ? "Obustavljeno" : "U toku") : STATUS_LABEL[e.status]}
                </Badge>
                {kind === "hygiene" && (
                  <button
                    type="button"
                    aria-label="Štampaj sadržaj paketa"
                    title="Štampaj sadržaj paketa"
                    onClick={() => printHygienePackage(typeof e.patient === "object" ? `${e.patient.name} ${e.patient.lastName}` : undefined, e.date)}
                    className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
                  >
                    <LuPrinter className="h-4 w-4" />
                  </button>
                )}
                {physio && (
                  <button type="button" aria-label="Izmeni terapiju" title="Izmeni" onClick={() => setEditing(e)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuPencil className="h-4 w-4" />
                  </button>
                )}
                {canDelete(e) && (
                  <button type="button" aria-label={physio ? "Obriši terapiju" : "Obriši unos"} onClick={() => setDeleting(e)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      <PhysioEditDialog entry={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting, {
            onSuccess: (r) => {
              setDeleting(null);
              notify.success(r.message);
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={remove.isPending}
        title={physio ? "Obrisati terapiju?" : "Obrisati unos?"}
        description={
          deleting?.status !== "accepted"
            ? "Unos se briše."
            : deleting.recurring
              ? "Mesečna usluga se briše iz svih perioda specifikacije. Ako je korisnik samo prestao da je koristi, koristite Obustavi."
              : "Unos je u specifikaciji — biće uklonjen i iz nje."
        }
        confirmText="Obriši"
      />
    </Card>
  );
}
