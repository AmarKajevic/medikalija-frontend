import { FormEvent, useEffect, useId, useState } from "react";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Tabs from "@shared/ui/tabs/Tabs";
import { notify } from "@shared/lib/notify";
import {
  basicsOf,
  changedFields,
  DossierPatient,
  jmbgCheck,
  PatientBasics,
  profileToInput,
  SocialProfile,
  SocialProfileInput,
  useSaveProfile,
  useSocialStaff,
} from "@features/social/dossier";
import ResidentFormFields, { FieldGroup, FormMode } from "./ResidentFormFields";
import AdmissionChecklist from "./AdmissionChecklist";
import { useFieldJump } from "@features/social/forms/useFieldJump";
import { useUpdateDischargeDate } from "@features/patients/hooks/useUpdateDischargeDate";
import { formatDay, toCalendarDay } from "@shared/lib/calendarDay";

interface Props {
  open: boolean;
  onClose: () => void;
  patient: DossierPatient;
  profile: SocialProfile | null;
  /** Kartica pri otvaranju: socijalno-anamnestički podaci (DS-2) ili prijem i ugovor */
  initialMode?: FormMode;
  /** Izmena jednog odeljka kartona: samo njegova polja (bez kartica) */
  section?: { title: string; groups: FieldGroup[] } | null;
  /** Polje (ključ podatka iz obrasca) na koje se skače pri otvaranju — "Dopuni" iz liste obrazaca */
  initialField?: string | null;
}

// Izmena podataka korisnika. Čuva se samo ono što je promenjeno (i delimičan unos), a ako je
// neko drugi u međuvremenu sačuvao izmene, server to javlja umesto da ih prepiše.
export default function SocialProfileDialog({ open, onClose, patient, profile, initialMode = "social", section = null, initialField = null }: Props) {
  const formId = useId();
  const save = useSaveProfile(patient._id);
  const { data: staff = [] } = useSocialStaff(open);
  const [initial, setInitial] = useState({ basics: basicsOf(patient), profile: profileToInput(profile) });
  const [basics, setBasics] = useState<PatientBasics>(initial.basics);
  const [form, setForm] = useState<SocialProfileInput>(initial.profile);
  const [confirmClose, setConfirmClose] = useState(false);
  const [mode, setMode] = useState<FormMode>(initialMode);
  const field = useFieldJump(setMode);
  // Datum prestanka smeštaja: kad se sačuva, korisnik se otpušta (posle potvrde)
  const discharge = useUpdateDischargeDate();
  const [dischargeDate, setDischargeDate] = useState("");
  const [confirmDischarge, setConfirmDischarge] = useState(false);
  const admissionDay = patient.admissionDate ? toCalendarDay(patient.admissionDate).toISOString().slice(0, 10) : "";

  // Pri otvaranju: trenutni podaci (ne dira formu dok je otvorena, ni kad stignu osveženi podaci)
  useEffect(() => {
    if (!open) return;
    const next = { basics: basicsOf(patient), profile: profileToInput(profile) };
    setInitial(next);
    setBasics(next.basics);
    setForm(next.profile);
    setMode(initialMode);
    setDischargeDate("");
    if (initialField) field.jump(initialMode, initialField);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- samo pri otvaranju
  }, [open]);

  const basicsPatch = changedFields(initial.basics, basics);
  const profilePatch = changedFields(initial.profile, { ...form, contacts: form.contacts.filter((c) => c.name.trim()) });
  const discharging = !patient.dischargeDate && !!dischargeDate;
  const dirty = Object.keys(basicsPatch).length > 0 || Object.keys(changedFields(initial.profile, form)).length > 0 || discharging;

  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());

  const dischargeNow = () =>
    discharge.mutate(
      { patientId: patient._id, date: dischargeDate },
      {
        onSuccess: () => {
          notify.success(`${patient.name} ${patient.lastName} je otpušten/a ${formatDay(dischargeDate)}. Odluka o prestanku je u dosijeu.`);
          onClose();
        },
        onError: (err) => notify.error(err, "Korisnik nije otpušten."),
      }
    );

  const onSubmit = (e: FormEvent, confirmed = false) => {
    e.preventDefault();
    if (!dirty) return onClose();
    if (discharging) {
      if (dischargeDate < admissionDay) return notify.error("Datum prestanka smeštaja je pre datuma prijema.");
      if (!confirmed) return setConfirmDischarge(true);
    }
    if (basicsPatch.name !== undefined && !basics.name.trim()) return notify.error("Ime ne može biti prazno.");
    if (basicsPatch.lastName !== undefined && !basics.lastName.trim()) return notify.error("Prezime ne može biti prazno.");
    const jmbg = jmbgCheck(form.jmbg, basics.dateOfBirth);
    if (jmbg.invalid) return notify.error("JMBG nije ispravan — proverite cifre.");
    if (jmbg.mismatch) return notify.error("Datum rođenja se ne slaže sa JMBG-om.");
    const changed = Object.keys(basicsPatch).length > 0 || Object.keys(profilePatch).length > 0;
    // Samo datum otpusta (bez drugih izmena): odmah otpust
    if (!changed) return dischargeNow();
    save.mutate(
      {
        patient: Object.keys(basicsPatch).length ? basicsPatch : undefined,
        profile: Object.keys(profilePatch).length ? profilePatch : undefined,
        expectedUpdatedAt: profile?.updatedAt,
      },
      {
        onSuccess: () => {
          // Prvo podaci (osnov prestanka), pa otpust — odluka se puni sačuvanim osnovom
          if (discharging) return dischargeNow();
          notify.success("Podaci su sačuvani.");
          onClose();
        },
        onError: (err) => notify.error(err, "Podaci nisu sačuvani."),
      }
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        size={section ? "2xl" : "3xl"}
        title={section ? `Izmena: ${section.title}` : "Podaci korisnika"}
        description="Uneto ovde koristi se svuda: u kartonu, listi korisnika, procenama i Word šablonima. Možete sačuvati i delimično popunjeno."
        footer={
          <>
            {dirty && <span className="mr-auto text-xs text-warning-600 dark:text-warning-400">Imate nesačuvane izmene</span>}
            <Button variant="outline" size="sm" onClick={requestClose}>
              Otkaži
            </Button>
            <Button size="sm" type="submit" form={formId} loading={save.isPending || discharge.isPending}>
              Sačuvaj
            </Button>
          </>
        }
      >
        <div className={section ? "" : "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"}>
        <form ref={field.ref} id={formId} onSubmit={onSubmit} className="min-w-0 space-y-4" noValidate>
          {!section && (
            <Tabs
              variant="pills"
              className="max-w-md"
              value={mode}
              onChange={setMode}
              items={[
                { value: "social", label: "Socijalno-anamnestički podaci" },
                { value: "detailed", label: "Prijem i ugovor" },
              ]}
            />
          )}
          <ResidentFormFields
            mode={section ? "detailed" : mode}
            only={section?.groups}
            // Ceo karton: isti raspored kao kod prijema (DS-2 pa prijem i ugovor); odeljak: samo njegova polja
            variant={section ? "full" : "admission"}
            basics={basics}
            onBasics={(patch) => setBasics((b) => ({ ...b, ...patch }))}
            profile={form}
            onProfile={(patch) => setForm((f) => ({ ...f, ...patch }))}
            staff={staff}
            discharge={section ? undefined : { value: dischargeDate, onChange: setDischargeDate, min: admissionDay, dischargedAt: patient.dischargeDate }}
          />
        </form>
        {!section && (
          <aside className="lg:sticky lg:top-0" aria-label="Dokumenta za prijem">
            <AdmissionChecklist basics={basics} admissionDate={patient.admissionDate} profile={form} onGo={field.jump} />
          </aside>
        )}
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmDischarge}
        onClose={() => setConfirmDischarge(false)}
        onConfirm={() => {
          setConfirmDischarge(false);
          onSubmit({ preventDefault: () => {} } as FormEvent, true);
        }}
        title={`Otpustiti ${patient.name} ${patient.lastName}?`}
        description={`Smeštaj prestaje ${dischargeDate ? formatDay(dischargeDate) : ""}. Aktivna specifikacija se zatvara na taj dan i posle toga se ne mogu dodavati stavke. Odluka o prestanku smeštaja postaje dostupna u dosijeu.`}
        confirmText="Otpusti korisnika"
      />
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          onClose();
        }}
        title="Odbaciti nesačuvane izmene?"
        description="Izmene koje niste sačuvali biće izgubljene."
        confirmText="Odbaci izmene"
      />
    </>
  );
}
