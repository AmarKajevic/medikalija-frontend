import { useState, type ReactNode } from "react";
import { LuActivity, LuCalendarPlus, LuFilePlus, LuNotebookPen, LuPackageOpen, LuShirt, LuSparkles, LuHandHelping } from "react-icons/lu";
import { CARE_ROLES, hasRole, paths, PHYSIO_ROLES, REPORT_WRITE_ROLES, SCHEDULER_ROLES, SOCIAL_WRITE_ROLES } from "@app/paths";
import Button, { ButtonLink } from "@shared/ui/button/Button";
import Dialog from "@shared/ui/dialog/Dialog";
import { usePatientFacts, type SupplyKind } from "@features/supplies/model";
import AddServiceDialog, { type AddServiceTarget } from "@features/supplies/ui/AddServiceDialog";
import { AddFamilyStockForm } from "@features/inventory/ui/FamilyStockPanel";
import { newDraft, type Draft } from "@features/calendar/model";
import EventDialog from "@features/calendar/ui/EventDialog";
import PhysioEntryForm from "@features/physio/ui/PhysioEntryForm";
import SocialNoteDialog from "@features/social/ui/SocialNoteDialog";

export type QuickDialog = "family" | "physio" | "note" | null;

interface Props {
  patientId: string;
  patientName: string;
  role?: string;
  /** Spolja otvoren prozor (npr. "Dodaj" na kartici porodičnih zaliha) */
  open?: QuickDialog;
  onOpenChange?: (d: QuickDialog) => void;
}

const Action = ({ icon, tone, children, onClick }: { icon: ReactNode; tone: string; children: ReactNode; onClick: () => void }) => (
  <Button variant="outline" size="sm" onClick={onClick} startIcon={<span className={`[&>svg]:h-4 [&>svg]:w-4 ${tone}`}>{icon}</span>}>
    {children}
  </Button>
);

// "Dodaj za korisnika": sve što se upisuje jednom korisniku, na jednom mestu i bez biranja korisnika iz liste.
// Svako dugme otvara prozor za unos (ostaje se na profilu). Dugmad zavise od uloge; otpuštenom se ne prikazuje.
export default function PatientQuickActions({ patientId, patientName, role, open: openProp, onOpenChange }: Props) {
  const [ownOpen, setOwnOpen] = useState<QuickDialog>(null);
  const open = openProp ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const [service, setService] = useState<AddServiceTarget | null>(null);
  const [event, setEvent] = useState<Draft | null>(null);
  const canServices = !!usePatientFacts(patientId).data?.canManage;
  const close = () => setOpen(null);
  const addService = (kind: SupplyKind) => setService({ kind, patientId, patientName });

  const actions: ReactNode[] = [];
  if (hasRole(role, CARE_ROLES))
    actions.push(<Action key="family" icon={<LuPackageOpen />} tone="text-error-500" onClick={() => setOpen("family")}>Porodične zalihe</Action>);
  if (canServices) {
    actions.push(<Action key="laundry" icon={<LuShirt />} tone="text-sky-600" onClick={() => addService("laundry")}>Perionica veša</Action>);
    actions.push(<Action key="hygiene" icon={<LuSparkles />} tone="text-pink-500" onClick={() => addService("hygiene")}>Higijenski paket</Action>);
    actions.push(<Action key="physioExtra" icon={<LuHandHelping />} tone="text-emerald-600" onClick={() => addService("physio")}>Dodatna fizikalna</Action>);
  }
  if (hasRole(role, PHYSIO_ROLES))
    actions.push(<Action key="physio" icon={<LuActivity />} tone="text-teal-500" onClick={() => setOpen("physio")}>Fizikalna terapija</Action>);
  if (hasRole(role, REPORT_WRITE_ROLES))
    actions.push(
      <ButtonLink key="report" to={paths.newReport(patientId)} variant="outline" size="sm" startIcon={<LuFilePlus className="h-4 w-4 text-rose-500" />}>
        Lekarski izveštaj
      </ButtonLink>
    );
  if (hasRole(role, SOCIAL_WRITE_ROLES))
    actions.push(<Action key="note" icon={<LuNotebookPen />} tone="text-indigo-500" onClick={() => setOpen("note")}>Socijalna beleška</Action>);
  if (hasRole(role, SCHEDULER_ROLES))
    actions.push(<Action key="event" icon={<LuCalendarPlus />} tone="text-blue-light-600" onClick={() => setEvent(newDraft({ patientId }))}>Termin</Action>);

  if (actions.length === 0) return null;

  return (
    <section aria-label="Dodaj za korisnika" className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900">
      <p className="mr-1 text-sm font-semibold text-gray-700 dark:text-gray-300">Dodaj za korisnika:</p>
      {actions}

      <Dialog open={open === "family"} onClose={close} size="md" title="Porodične zalihe — novi unos" description={`Šta je porodica donela za: ${patientName}`}>
        <AddFamilyStockForm patientId={patientId} onAdded={close} />
      </Dialog>
      <Dialog open={open === "physio"} onClose={close} size="md" title="Fizikalna terapija" description={`Nova terapija za: ${patientName}`}>
        <PhysioEntryForm patientId={patientId} onSaved={close} />
      </Dialog>
      {hasRole(role, SOCIAL_WRITE_ROLES) && <SocialNoteDialog open={open === "note"} onClose={close} patientId={patientId} patientName={patientName} />}
      <AddServiceDialog target={service} onClose={() => setService(null)} />
      {event && <EventDialog draft={event} lockPatient onClose={() => setEvent(null)} />}
    </section>
  );
}
