import { useEffect, useId, useState } from "react";
import Dialog from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Input, Select, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import { notify } from "@shared/lib/notify";
import { useSupplyOptions, useUpdatePhysioEntry, type SupplyEntry } from "../model";

/** Broj iz naziva "3 puta nedeljno" */
const weeklyOf = (name: string) => name.match(/^(\d+)\s+puta?\s+nedeljno$/)?.[1] ?? "";

// Izmena dodatne fizikalne terapije: koliko puta nedeljno ili varijanta, od kada i napomena.
// Samo evidencija — ne dira specifikaciju.
export default function PhysioEditDialog({ entry, onClose }: { entry: SupplyEntry | null; onClose: () => void }) {
  const id = useId();
  const { data: options = [] } = useSupplyOptions("physio", { enabled: !!entry });
  const update = useUpdatePhysioEntry();
  const [f, setF] = useState({ optionId: "", perWeek: "", date: "", note: "" });

  useEffect(() => {
    if (!entry) return;
    setF({ optionId: entry.option ?? "", perWeek: entry.option ? "" : weeklyOf(entry.name), date: entry.date.slice(0, 10), note: entry.note ?? "" });
  }, [entry]);

  const save = () => {
    if (!entry) return;
    const perWeek = Number(f.perWeek);
    if (!f.optionId && !(perWeek >= 1)) return notify.error("Upišite koliko puta nedeljno ili izaberite terapiju.");
    update.mutate(
      { entry, optionId: f.optionId, ...(f.optionId ? {} : { timesPerWeek: perWeek }), date: f.date, note: f.note },
      {
        onSuccess: (r) => {
          notify.success(r.message);
          onClose();
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  const patient = entry && typeof entry.patient === "object" ? `${entry.patient.name} ${entry.patient.lastName}`.trim() : "";
  return (
    <Dialog
      open={!!entry}
      onClose={onClose}
      title={`Izmena terapije${patient ? `: ${patient}` : ""}`}
      description="Samo evidencija — ne ide u specifikaciju."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Otkaži
          </Button>
          <Button size="sm" onClick={save} loading={update.isPending}>
            Sačuvaj izmene
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {options.length > 0 && (
          <Field label="Terapija" htmlFor={`${id}-o`} hint="Ili ostavite „Po broju puta nedeljno” i upišite broj.">
            <Select id={`${id}-o`} value={f.optionId} onChange={(e) => setF((c) => ({ ...c, optionId: e.target.value }))}>
              <option value="">Po broju puta nedeljno</option>
              {options.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {!f.optionId && (
          <Field label="Koliko puta nedeljno" htmlFor={`${id}-w`}>
            <Input id={`${id}-w`} inputMode="numeric" maxLength={2} value={f.perWeek} onChange={(e) => setF((c) => ({ ...c, perWeek: e.target.value.replace(/[^\d]/g, "") }))} trailing="puta nedeljno" />
          </Field>
        )}
        <Field label="Od datuma" htmlFor={`${id}-d`}>
          <DateInput id={`${id}-d`} value={f.date} onChange={(v) => setF((c) => ({ ...c, date: v }))} />
        </Field>
        <Field label="Napomena" htmlFor={`${id}-n`}>
          <Textarea id={`${id}-n`} rows={2} maxLength={500} value={f.note} onChange={(e) => setF((c) => ({ ...c, note: e.target.value }))} />
        </Field>
      </div>
    </Dialog>
  );
}
