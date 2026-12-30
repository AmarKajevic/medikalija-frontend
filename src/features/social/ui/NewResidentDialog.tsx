import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { LuRotateCcw } from "react-icons/lu";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Tabs from "@shared/ui/tabs/Tabs";
import { notify } from "@shared/lib/notify";
import { todayIso } from "@shared/lib/dateText";
import { paths } from "@app/paths";
import { changedFields, EMPTY_PROFILE, jmbgCheck, PatientBasics, SocialProfileInput, useCreateResident, useSocialStaff } from "@features/social/dossier";
import ResidentFormFields, { FormMode } from "./ResidentFormFields";
import AdmissionChecklist from "./AdmissionChecklist";
import { useFieldJump } from "@features/social/forms/useFieldJump";
import { api } from "@shared/api/api";
import { SUPPLY_KIND, type SupplyKind } from "@features/supplies/model";
import ServiceFields from "@features/supplies/ui/ServiceFields";
import { emptyService, serviceChosen, serviceError, serviceToEntry, type ServiceDraft } from "@features/supplies/serviceDraft";
import { useQueryClient } from "@tanstack/react-query";

/** Kartice: socijalno-anamnestički podaci (DS-2, prva), prijem i ugovor, dodatne usluge */
type DialogMode = FormMode | "services";
const SERVICE_KINDS: SupplyKind[] = ["laundry", "hygiene", "physio"];
type Services = Record<SupplyKind, ServiceDraft>;
const emptyServices = (): Services => ({ laundry: emptyService(""), hygiene: emptyService(""), physio: emptyService("") });

interface Draft {
  mode: DialogMode;
  basics: PatientBasics;
  admissionDate: string;
  profile: SocialProfileInput;
  services: Services;
}

// Nedovršen unos se čuva u pregledaču (samo na ovom računaru) dok se korisnik ne sačuva,
// da se ništa ne izgubi ako se prozor slučajno zatvori.
const DRAFT_KEY = "medikalija:new-resident-draft";
const EMPTY_BASICS: PatientBasics = { name: "", lastName: "", dateOfBirth: "", address: "" };
const emptyDraft = (): Draft => ({ mode: "social", basics: { ...EMPTY_BASICS }, admissionDate: todayIso(), profile: structuredClone(EMPTY_PROFILE), services: emptyServices() });

const readDraft = (): Draft | null => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    // Stari nesačuvan unos (pre "Dodatnih usluga"; kartica "Osnovni podaci" više ne postoji)
    const mode: DialogMode = d.mode === "detailed" || d.mode === "services" ? d.mode : "social";
    return { ...d, mode, services: { ...emptyServices(), ...(d.services ?? {}) } };
  } catch {
    return null;
  }
};
const writeDraft = (d: Draft | null) => {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // pregledač ne dozvoljava čuvanje — unos i dalje radi, samo se ne pamti
  }
};
const isEmpty = (d: Draft) =>
  !d.basics.name.trim() && !d.basics.lastName.trim() && Object.keys(changedFields(EMPTY_PROFILE, d.profile)).length === 0 && !SERVICE_KINDS.some((k) => serviceChosen(k, d.services[k]));

// Novi korisnik: počinje socijalno-anamnestičkim podacima (DS-2) — oni se prepisuju u sve obrasce;
// "Prijem i ugovor" ima samo ono čega u DS-2 nema. Obavezni su samo ime, prezime i datum prijema.
export default function NewResidentDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const formId = useId();
  const navigate = useNavigate();
  const create = useCreateResident();
  const qc = useQueryClient();
  const { data: staff = [] } = useSocialStaff(open);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [restored, setRestored] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const wasOpen = useRef(false);
  const field = useFieldJump((mode) => setDraft((d) => ({ ...d, mode })));

  useEffect(() => {
    if (open && !wasOpen.current) {
      const saved = readDraft();
      setDraft(saved && !isEmpty(saved) ? saved : emptyDraft());
      setRestored(!!saved && !isEmpty(saved));
      setSubmitted(false);
    }
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (open) writeDraft(isEmpty(draft) ? null : draft);
  }, [open, draft]);

  const errors = submitted
    ? {
        name: draft.basics.name.trim() ? undefined : "Unesite ime.",
        lastName: draft.basics.lastName.trim() ? undefined : "Unesite prezime.",
        admissionDate: draft.admissionDate ? undefined : "Unesite datum prijema.",
      }
    : {};

  const startOver = () => {
    writeDraft(null);
    setDraft(emptyDraft());
    setRestored(false);
  };
  const requestClose = () => (isEmpty(draft) ? onClose() : setConfirmClose(true));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const { basics, profile, admissionDate } = draft;
    if (!basics.name.trim() || !basics.lastName.trim() || !admissionDate) return setDraft((d) => ({ ...d, mode: "social" }));
    const jmbg = jmbgCheck(profile.jmbg, basics.dateOfBirth);
    if (jmbg.invalid) return notify.error("JMBG nije ispravan. Ispravite ga ili ga obrišite i dopunite kasnije.");
    if (jmbg.mismatch) return notify.error("Datum rođenja se ne slaže sa JMBG-om.");
    const serviceErr = SERVICE_KINDS.map((k) => serviceError(k, { ...draft.services[k], date: admissionDate })).find(Boolean);
    if (serviceErr) {
      setDraft((d) => ({ ...d, mode: "services" }));
      return notify.error(serviceErr);
    }
    create.mutate(
      {
        patient: { ...basics, name: basics.name.trim(), lastName: basics.lastName.trim(), admissionDate },
        // Šalje se samo ono što je uneto
        profile: changedFields(EMPTY_PROFILE, { ...profile, contacts: profile.contacts.filter((c) => c.name.trim()) }),
      },
      {
        onSuccess: async ({ patient }) => {
          writeDraft(null);
          // Dodatne usluge: od datuma prijema (perionica i higijena od doma idu upravi na odobrenje)
          const failed: string[] = [];
          for (const k of SERVICE_KINDS.filter((k) => serviceChosen(k, draft.services[k]))) {
            try {
              await api.post("/api/supplies/entries", serviceToEntry(k, patient._id, { ...draft.services[k], date: admissionDate }));
            } catch {
              failed.push(SUPPLY_KIND[k].title);
            }
          }
          void qc.invalidateQueries({ queryKey: ["supplies"] });
          notify.success(`${patient.name} ${patient.lastName} je dodat/a. Obrasci za prijem su u dosijeu.`);
          if (failed.length) notify.error(`Nije sačuvano: ${failed.join(", ")}. Dodajte na kartonu korisnika (Dodaj).`);
          onClose();
          // Posle prijema sledeći korak su obrasci: odmah dosije (Prijem korisnika)
          navigate(`${paths.patient(patient._id)}?tab=social&social=documents`);
        },
        onError: (err) => notify.error(err, "Korisnik nije sačuvan."),
      }
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        size="2xl"
        title="Novi korisnik"
        description="Obavezni su samo ime, prezime i datum prijema — ostalo možete dopuniti kad stignu dokumenta."
        footer={
          <>
            {restored && (
              <Button variant="outline" size="sm" className="mr-auto" startIcon={<LuRotateCcw className="h-4 w-4" />} onClick={startOver}>
                Počni ispočetka
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={requestClose}>
              Otkaži
            </Button>
            <Button size="sm" type="submit" form={formId} loading={create.isPending}>
              Sačuvaj korisnika
            </Button>
          </>
        }
      >
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form ref={field.ref} id={formId} onSubmit={onSubmit} className="min-w-0 space-y-4" noValidate>
          {restored && (
            <p role="status" className="rounded-lg bg-blue-light-50 px-3 py-2 text-sm text-blue-light-800 dark:bg-blue-light-500/10 dark:text-blue-light-300">
              Vraćen je nesačuvan unos sa ovog računara.
            </p>
          )}
          <Tabs
            variant="pills"
            className="max-w-2xl"
            value={draft.mode}
            onChange={(mode) => setDraft((d) => ({ ...d, mode }))}
            items={[
              { value: "social", label: "Socijalno-anamnestički podaci" },
              { value: "detailed", label: "Prijem, ugovor i raskid smestaja" },
              { value: "services", label: "Dodatne usluge" },
            ]}
          />
          {draft.mode === "services" ? (
            <div className="space-y-5">
              <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:bg-white/[0.03] dark:text-gray-400">
                Usluge počinju od datuma prijema. Kasnije se dodaju na kartonu korisnika (dugme „Dodaj”), gde se bira i datum početka.
              </p>
              {SERVICE_KINDS.map((k) => (
                <fieldset key={k} className="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                  <legend className="px-1 text-sm font-semibold text-gray-900 dark:text-white/90">{SUPPLY_KIND[k].title}</legend>
                  <ServiceFields
                    kind={k}
                    value={draft.services[k]}
                    showDate={false}
                    onChange={(patch) => setDraft((d) => ({ ...d, services: { ...d.services, [k]: { ...d.services[k], ...patch } } }))}
                  />
                </fieldset>
              ))}
            </div>
          ) : (
          <ResidentFormFields
            mode={draft.mode}
            variant="admission"
            basics={draft.basics}
            onBasics={(patch) => setDraft((d) => ({ ...d, basics: { ...d.basics, ...patch } }))}
            profile={draft.profile}
            onProfile={(patch) => setDraft((d) => ({ ...d, profile: { ...d.profile, ...patch } }))}
            staff={staff}
            admission={{ value: draft.admissionDate, onChange: (v) => setDraft((d) => ({ ...d, admissionDate: v })) }}
            errors={errors}
          />
          )}
        </form>
        {/* Uživo: koji su obrasci za prijem spremni iz unetog i šta kom fali */}
        <aside className="lg:sticky lg:top-0" aria-label="Dokumenta za prijem">
          <AdmissionChecklist
            basics={draft.basics}
            admissionDate={draft.admissionDate}
            profile={draft.profile}
            onGo={field.jump}
          />
        </aside>
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          onClose();
        }}
        variant="primary"
        title="Zatvoriti bez čuvanja?"
        description="Uneto ostaje zapamćeno na ovom računaru i vratiće se kad ponovo otvorite „Novi korisnik“."
        confirmText="Zatvori"
      />
    </>
  );
}
