import { useEffect, useState } from "react";
import Button from "@shared/ui/button/Button";
import Dialog from "@shared/ui/dialog/Dialog";
import Field from "@shared/ui/form/Field";
import DateInput from "@shared/ui/form/DateInput";
import { notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { useStopSupplyEntry } from "@features/supplies/model";

export interface StopTarget {
  _id: string;
  patientId: string;
  name: string;
  /** Početak usluge (YYYY-MM-DD ili ISO) */
  date: string;
}

const dayKey = (v: string | Date) => {
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Obustava mesečne usluge: uprava bira dan kada je korisnik prestao (može i unazad, jer se
// program ne otvara svaki dan). Iz perioda koji počinju posle tog dana naplata se briše.
export default function StopSupplyDialog({
  target,
  onClose,
}: {
  target: StopTarget | null;
  onClose: () => void;
}) {
  const stop = useStopSupplyEntry();
  const [endDate, setEndDate] = useState("");
  useEffect(() => {
    if (target) setEndDate(dayKey(new Date()));
  }, [target]);
  const min = target ? dayKey(target.date) : undefined;

  const submit = () => {
    if (!target) return;
    if (!endDate) return notify.error("Izaberite datum.");
    stop.mutate(
      { id: target._id, patientId: target.patientId, endDate },
      {
        onSuccess: (r) => {
          notify.success(r.message);
          onClose();
        },
        onError: (err) => notify.error(err),
      },
    );
  };

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title="Obustaviti uslugu?"
      description={
        target
          ? `${target.name} — naplaćuje se od ${formatDay(target.date)}`
          : undefined
      }
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Odustani
          </Button>
          <Button variant="danger" onClick={submit} loading={stop.isPending}>
            Obustavi
          </Button>
        </>
      }
    >
      <Field
        label="Kada je korisnik prestao da koristi uslugu"
        htmlFor="supply-stop-date"
        hint="Može i raniji datum. Ako je usluga već upisana u specifikaciju perioda koji počinje posle ovog datuma, biće obrisana iz nje."
      >
        <DateInput
          id="supply-stop-date"
          value={endDate}
          min={min}
          onChange={setEndDate}
        />
      </Field>
    </Dialog>
  );
}
