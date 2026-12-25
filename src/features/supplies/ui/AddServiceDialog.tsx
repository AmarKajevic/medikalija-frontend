import { useEffect, useId, useState } from "react";
import Button from "@shared/ui/button/Button";
import Dialog from "@shared/ui/dialog/Dialog";
import Field from "@shared/ui/form/Field";
import { Textarea } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { todayIso } from "@shared/lib/dateText";
import { SUPPLY_KIND, useCreateSupplyEntry, usePatientFacts, useSupplyOptions, type SupplyKind } from "../model";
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
        <ServiceFields kind={kind} value={d} onChange={(p) => setD((cur) => ({ ...cur, ...p }))} />
        <Field label="Napomena" htmlFor={`${id}-n`}>
          <Textarea id={`${id}-n`} rows={2} maxLength={500} value={d.note} onChange={(e) => setD((cur) => ({ ...cur, note: e.target.value }))} />
        </Field>
      </div>
    </Dialog>
  );
}
