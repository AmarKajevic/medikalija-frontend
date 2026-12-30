import { useEffect, useId, useState } from "react";
import { LuPencil, LuPrinter, LuTrash2 } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import Field from "@shared/ui/form/Field";
import { Textarea } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { todayIso } from "@shared/lib/dateText";
import { formatDay } from "@shared/lib/calendarDay";
import { SUPPLY_KIND, useCreateSupplyEntry, useDeleteSupplyEntry, usePatientFacts, useSupplyOptions, type FactEntry, type SupplyEntry, type SupplyKind } from "../model";
import PhysioEditDialog from "./PhysioEditDialog";
import { printHygienePackage } from "../hygienePackage";
import ServiceFields from "./ServiceFields";
import { emptyService, serviceChosen, serviceError, serviceToEntry, type ServiceDraft } from "../serviceDraft";

export interface AddServiceTarget {
  kind: SupplyKind;
  patientId: string;
  patientName: string;
}

// Dodavanje usluge postojećem korisniku (sa kartona): paket i datum početka korišćenja, odnosno
// koliko puta nedeljno za dodatnu fizikalnu terapiju.
export default function AddServiceDialog({ target, onClose }: { target: AddServiceTarget | null; onClose: () => void }) {
  const id = useId();
  const create = useCreateSupplyEntry();
  const [d, setD] = useState<ServiceDraft>(() => emptyService(todayIso()));
  const kind = target?.kind ?? "laundry";
  // Ako korisnik već ima ovu uslugu, ista se nudi unapred izabrana (paket, od koga je, mesečna naplata)
  const facts = usePatientFacts(target?.patientId ?? "");
  const options = useSupplyOptions(kind, { enabled: !!target && kind !== "physio" });
  const last = kind === "physio" ? undefined : facts.data?.[kind]?.find((e) => e.option && e.status !== "rejected");
  // Dodatna fizikalna: terapije koje korisnik već ima menjaju se ili brišu odmah ovde
  const current = kind === "physio" ? (facts.data?.physio ?? []) : [];
  const remove = useDeleteSupplyEntry();
  const [editing, setEditing] = useState<SupplyEntry | null>(null);
  const [deleting, setDeleting] = useState<SupplyEntry | null>(null);
  const asEntry = (e: FactEntry): SupplyEntry =>
    ({ ...e, note: e.note ?? "", patient: { _id: target!.patientId, name: target!.patientName, lastName: "" }, rejectReason: "", chargedPrice: 0, createdBy: "" }) as SupplyEntry;
  const lastOption = last?.option && options.data?.some((o) => o._id === last.option) ? last.option : "";
  useEffect(() => {
    if (!target) return;
    const base = emptyService(todayIso());
    setD(
      lastOption && last
        ? { ...base, optionId: lastOption, provider: last.provider, providerName: last.providerName ?? "", recurring: last.provider === "home" ? !!last.recurring : base.recurring }
        : base
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ponovo samo kad se prozor otvori ili stignu podaci
  }, [target, lastOption]);

  const submit = () => {
    if (!target) return;
    if (!serviceChosen(kind, d)) return notify.error(kind === "physio" ? "Upišite koliko puta nedeljno." : "Izaberite paket.");
    const err = serviceError(kind, d);
    if (err) return notify.error(err);
    create.mutate(serviceToEntry(kind, target.patientId, d), {
      onSuccess: (r) => {
        notify.success(r.message);
        onClose();
      },
      onError: (e) => notify.error(e),
    });
  };

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title={target ? `${SUPPLY_KIND[kind].title}: ${target.patientName}` : ""}
      description={kind === "physio" ? "Samo evidencija — ne ide u specifikaciju." : "Od doma se naplaćuje u specifikaciji (unos socijalnog radnika odobrava uprava)."}
      footer={
        <>
          {kind === "hygiene" && target && (
            <Button variant="outline" size="sm" className="mr-auto" startIcon={<LuPrinter className="h-4 w-4" />} onClick={() => printHygienePackage(target.patientName)}>
              Štampaj sadržaj paketa
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose}>
            Otkaži
          </Button>
          <Button size="sm" onClick={submit} loading={create.isPending}>
            Sačuvaj
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {current.length > 0 && (
          <section aria-label="Trenutne terapije" className="rounded-lg border border-gray-200 dark:border-gray-800">
            <p className="border-b border-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
              Trenutne terapije — izmenite postojeću ili dodajte novu ispod
            </p>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {current.map((e) => (
                <li key={e._id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-gray-900 dark:text-white">{e.name}</span>
                    <span className="text-gray-500"> · od {formatDay(e.date)}</span>
                    {e.note && <span className="block truncate text-xs text-gray-500">{e.note}</span>}
                  </span>
                  <Button size="xs" variant="outline" startIcon={<LuPencil className="h-3.5 w-3.5" />} onClick={() => setEditing(asEntry(e))} aria-label={`Izmeni terapiju: ${e.name}`}>
                    Izmeni
                  </Button>
                  <button type="button" aria-label={`Obriši terapiju: ${e.name}`} onClick={() => setDeleting(asEntry(e))} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <ServiceFields kind={kind} value={d} onChange={(p) => setD((cur) => ({ ...cur, ...p }))} />
        <Field label="Napomena" htmlFor={`${id}-n`}>
          <Textarea id={`${id}-n`} rows={2} maxLength={500} value={d.note} onChange={(e) => setD((cur) => ({ ...cur, note: e.target.value }))} />
        </Field>
      </div>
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
        title="Obrisati terapiju?"
        description={deleting ? `„${deleting.name}” se briše iz evidencije.` : ""}
        confirmText="Obriši"
      />
    </Dialog>
  );
}
