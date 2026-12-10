import { FormEvent, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { LuCheck, LuCirclePause, LuPencil, LuPlus, LuTrash2, LuX } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { isManager, paths } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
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
  useDeleteSupplyOption,
  useSaveSupplyOption,
  useSupplyEntries,
  useSupplyOptions,
  type SupplyEntry,
  type SupplyKind,
  type SupplyOption,
  type SupplyProvider,
  type SupplyStatus,
} from "@features/supplies/model";
import StopSupplyDialog, { type StopTarget } from "@features/supplies/ui/StopSupplyDialog";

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

export default function SuppliesPage({ kind }: { kind: SupplyKind }) {
  const meta = SUPPLY_KIND[kind];
  return (
    <>
      <PageHeader
        title={meta.title}
        description={
          meta.recordOnly
            ? meta.description
            : `${meta.description} Od doma se naplaćuje u specifikaciji; mesečna usluga se sama upisuje svakog meseca dok je uprava ne obustavi. Od porodice, srodnika ili staratelja samo se beleži.`
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(340px,420px)_1fr]">
        <div className="space-y-6">
          {/* Opcije i cene na vrhu: prvo se definiše šta dom nudi, pa se unosi */}
          <OptionsCard kind={kind} />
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
      <CardHeader icon={<LuPlus />} title="Novi unos" />
      <CardBody>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Korisnik" htmlFor={`${id}-p`}>
            <SearchSelect id={`${id}-p`} value={f.patientId} onChange={(v) => set({ patientId: v })} options={patientOptions} placeholder="Kucajte ime ili prezime..." />
          </Field>
          <Field label={meta.recordOnly ? "Opcija" : "Paket"} htmlFor={`${id}-o`} hint={options.length === 0 ? "Prvo dodajte opciju u „Opcije i cene” iznad." : undefined}>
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

function OptionsCard({ kind }: { kind: SupplyKind }) {
  const id = useId();
  const { data: options = [], isLoading } = useSupplyOptions(kind, { all: true });
  const save = useSaveSupplyOption(kind);
  const remove = useDeleteSupplyOption(kind);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; price: string } | null>(null);
  const [deleting, setDeleting] = useState<SupplyOption | null>(null);

  const recordOnly = !!SUPPLY_KIND[kind].recordOnly;
  const parsePrice = (v: string) => Number(v.replace(/\./g, "").replace(",", "."));

  const add = (e: FormEvent) => {
    e.preventDefault();
    const p = recordOnly ? 0 : parsePrice(price);
    if (!name.trim()) return notify.error("Upišite naziv.");
    if (!recordOnly && (!(p >= 0) || price.trim() === "")) return notify.error("Upišite cenu (0 ako je besplatno).");
    save.mutate(
      { name: name.trim(), priceRSD: p },
      {
        onSuccess: () => {
          setName("");
          setPrice("");
          notify.success("Opcija je dodata.");
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <Card>
      <CardHeader
        title={recordOnly ? "Opcije" : "Opcije i cene"}
        description={recordOnly ? "Sami dodajte varijante (npr. jedna mesečno, dve nedeljno), pa ih birajte iz liste." : "Šta dom nudi. Cena se naplaćuje samo kad je od doma."}
      />
      <CardBody className="space-y-3">
        {isLoading ? null : options.length === 0 ? (
          <p className="text-sm text-gray-500">Još nema opcija. Dodajte prvu ispod.</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {options.map((o) =>
              editing?.id === o._id ? (
                <li key={o._id} className="flex flex-wrap items-center gap-2 py-2">
                  <Input aria-label="Naziv" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="min-w-[140px] flex-1" />
                  <Input aria-label="Cena (RSD)" inputMode="decimal" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} className="w-28" />
                  <Button
                    size="sm"
                    aria-label="Sačuvaj izmenu"
                    onClick={() =>
                      save.mutate({ id: o._id, name: editing.name.trim(), priceRSD: parsePrice(editing.price) }, { onSuccess: () => setEditing(null), onError: (err) => notify.error(err) })
                    }
                  >
                    <LuCheck className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Odustani" onClick={() => setEditing(null)}>
                    <LuX className="h-4 w-4" />
                  </Button>
                </li>
              ) : (
                <li key={o._id} className="flex items-center gap-2 py-2">
                  <span className={`min-w-0 flex-1 break-words text-sm ${o.active ? "text-gray-900 dark:text-white" : "text-gray-400 line-through"}`}>{o.name}</span>
                  {!recordOnly && <span className="text-sm tabular-nums text-gray-600 dark:text-gray-400">{formatRSD(o.priceRSD)}</span>}
                  <button type="button" aria-label={`Izmeni: ${o.name}`} onClick={() => setEditing({ id: o._id, name: o.name, price: String(o.priceRSD).replace(".", ",") })} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuPencil className="h-4 w-4" />
                  </button>
                  <button type="button" aria-label={`Obriši: ${o.name}`} onClick={() => setDeleting(o)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                </li>
              )
            )}
          </ul>
        )}
        <form onSubmit={add} className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
          <Field label="Nova opcija" htmlFor={`${id}-n`}>
            <Input id={`${id}-n`} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} placeholder={SUPPLY_KIND[kind].placeholder} />
          </Field>
          {!recordOnly && (
            <Field label="Cena (RSD)" htmlFor={`${id}-c`}>
              <Input id={`${id}-c`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" className="w-28" />
            </Field>
          )}
          <Button type="submit" variant="outline" startIcon={<LuPlus className="h-4 w-4" />} loading={save.isPending}>
            Dodaj
          </Button>
        </form>
      </CardBody>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting._id, {
            onSuccess: () => {
              setDeleting(null);
              notify.success("Opcija je obrisana.");
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={remove.isPending}
        title="Obrisati opciju?"
        description="Postojeći unosi i specifikacije zadržavaju naziv i cenu."
        confirmText="Obriši"
      />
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

  const canDelete = (e: SupplyEntry) =>
    manager || (typeof e.createdBy === "object" && String(e.createdBy._id) === String(user?._id) && e.status !== "accepted" && e.status !== "processing");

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
                {canDelete(e) && (
                  <button type="button" aria-label="Obriši unos" onClick={() => setDeleting(e)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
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
        title="Obrisati unos?"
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
