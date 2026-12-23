import { FormEvent, useEffect, useId, useState } from "react";
import Dialog from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Input } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { useSaveProfile } from "@features/social/dossier";

interface Props {
  patient: { _id: string; name: string; lastName: string; dossierNumber?: string } | null;
  onClose: () => void;
}

/** Brz upis broja dosijea iz liste korisnika: korisnik "U pripremi" time prelazi "Na smeštaju" */
export default function DossierNumberDialog({ patient, onClose }: Props) {
  const formId = useId();
  const save = useSaveProfile(patient?._id ?? "");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (patient) {
      setValue(patient.dossierNumber ?? "");
      setError(undefined);
    }
  }, [patient]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    const dossierNumber = value.trim();
    if (!dossierNumber) return setError("Upišite broj dosijea.");
    save.mutate(
      { profile: { dossierNumber } },
      {
        onSuccess: () => {
          notify.success(`Broj dosijea ${dossierNumber} je upisan za ${patient.name} ${patient.lastName}.`);
          onClose();
        },
        onError: (err) => notify.error(err, "Broj dosijea nije sačuvan."),
      }
    );
  };

  return (
    <Dialog
      open={!!patient}
      onClose={onClose}
      size="sm"
      title={patient?.dossierNumber ? "Izmena broja dosijea" : "Upis broja dosijea"}
      description={patient ? `${patient.name} ${patient.lastName}` : undefined}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Otkaži
          </Button>
          <Button size="sm" type="submit" form={formId} loading={save.isPending}>
            Sačuvaj
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate>
        <Field label="Broj dosijea" htmlFor={`${formId}-dossier`} error={error} hint="Sa brojem dosijea korisnik prelazi iz „U pripremi“ u „Na smeštaju“.">
          <Input id={`${formId}-dossier`} value={value} onChange={(e) => setValue(e.target.value)} placeholder="npr. SR-2026/087" autoFocus autoComplete="off" invalid={!!error} maxLength={40} />
        </Field>
      </form>
    </Dialog>
  );
}
