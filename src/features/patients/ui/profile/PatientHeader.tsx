import { ReactNode } from "react";
import { LuCalendarDays, LuClipboardList, LuHistory, LuHouse, LuLogIn, LuLogOut, LuPhone, LuPlus, LuUserPen, LuCalendarRange } from "react-icons/lu";
import Badge from "@shared/ui/badge/Badge";
import Button, { ButtonLink } from "@shared/ui/button/Button";
import Avatar from "@shared/ui/avatar/Avatar";
import { formatDay, toCalendarDay } from "@shared/lib/calendarDay";
import { paths } from "@app/paths";
import { Patient } from "@entities/patient/hooks/usePatient";

const ageOf = (dateOfBirth: string | Date) => {
  const birth = toCalendarDay(dateOfBirth);
  const now = new Date();
  let age = now.getFullYear() - birth.getUTCFullYear();
  if (now.getMonth() < birth.getUTCMonth() || (now.getMonth() === birth.getUTCMonth() && now.getDate() < birth.getUTCDate())) age -= 1;
  return age;
};

const Meta = ({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) => (
  <div className="flex min-w-0 items-center gap-2 text-sm">
    <span className="text-gray-400">{icon}</span>
    <span className="text-gray-500 dark:text-gray-400">{label}</span>
    <span className="truncate font-medium text-gray-800 dark:text-gray-200">{children}</span>
  </div>
);

interface Props {
  patient: Patient;
  /** Uprava: specifikacija, otpust, istorija */
  canManage: boolean;
  /** Raspored perioda (20 godina): uprava i socijalni radnik */
  canViewSchedule?: boolean;
  onOpenSpecification: () => void;
  /** Vanstandardni period specifikacije — posebno dugme, svoj prozor */
  onOpenNonStandard?: () => void;
  /** Uprava i socijalni radnik: otpust; bez njega se stavka ne prikazuje */
  onDischarge?: () => void;
  /** Uprava i socijalni radnik: reaktivacija (ponovni prijem) otpuštenog korisnika */
  onReadmit?: () => void;
  /** Reaktivacija u toku */
  readmitting?: boolean;
  /** Uprava i socijalni radnik: ispravka podataka pacijenta */
  onEdit?: () => void;
  /** Glavne akcije za ulogu (npr. "Nov izveštaj" za doktora) */
  actions?: ReactNode;
}

export default function PatientHeader({ patient, canManage, canViewSchedule = canManage, onOpenSpecification, onOpenNonStandard, onDischarge, onReadmit, readmitting, onEdit, actions }: Props) {
  const discharged = !!patient.dischargeDate;

  // Sva dugmad su vidljiva (bez menija "Više"): levo podaci i istorija, desno specifikacija
  const secondary = [
    onEdit && (
      <Button key="edit" variant="outline" size="sm" onClick={onEdit} startIcon={<LuUserPen className="h-4 w-4" />}>
        Izmeni podatke
      </Button>
    ),
    canManage && (
      <ButtonLink key="history" to={paths.patientSpecifications(patient._id)} variant="outline" size="sm" startIcon={<LuHistory className="h-4 w-4" />}>
        Istorija specifikacija
      </ButtonLink>
    ),
    canViewSchedule && (
      <ButtonLink key="schedule" to={paths.patientSchedule(patient._id)} variant="outline" size="sm" startIcon={<LuClipboardList className="h-4 w-4" />}>
        Raspored perioda (20 godina)
      </ButtonLink>
    ),
    onDischarge && !discharged && (
      <Button key="discharge" variant="dangerSoft" size="sm" onClick={onDischarge} startIcon={<LuLogOut className="h-4 w-4" />}>
        Otpusti pacijenta
      </Button>
    ),
  ].filter(Boolean);
  const primary = [
    actions && (
      <span key="actions" className="contents">
        {actions}
      </span>
    ),
    discharged && onReadmit && (
      <Button key="readmit" size="sm" onClick={onReadmit} loading={readmitting} startIcon={<LuLogIn className="h-4 w-4" />}>
        Reaktivacija
      </Button>
    ),
    canManage && !discharged && onOpenNonStandard && (
      <Button key="nonstandard" size="sm" variant="orange" onClick={onOpenNonStandard} startIcon={<LuCalendarRange className="h-4 w-4" />} title="Specifikacija za ručno izabrane datume, van redovnih perioda">
        Vanstandardni period
      </Button>
    ),
    canManage && !discharged && (
      <Button key="spec" size="sm" onClick={onOpenSpecification} startIcon={<LuPlus className="h-4 w-4" />}>
        Napravi specifikaciju za redovnog pacijenta
      </Button>
    ),
  ].filter(Boolean);

  return (
    // Boja na prvi pogled: zeleno — na smeštaju, sivo — otpušten
    <div
      data-status={discharged ? "discharged" : "active"}
      className={`rounded-xl border-2 p-5 shadow-theme-xs sm:p-6 ${
        discharged
          ? "border-gray-400 bg-gray-200 dark:border-gray-600 dark:bg-gray-800"
          : "border-success-400 bg-success-50 dark:border-success-500/60 dark:bg-success-500/10"
      }`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={patient.name} lastName={patient.lastName} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
                {patient.name} {patient.lastName}
              </h1>
              {discharged ? (
                <Badge size="sm" color="dark">Otpušten {formatDay(patient.dischargeDate)}</Badge>
              ) : (
                <Badge size="sm" color="success" dot>Na smeštaju</Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
              {patient.dateOfBirth ? `${formatDay(patient.dateOfBirth)} · ${ageOf(patient.dateOfBirth)} god.` : "Datum rođenja nije unet"}
            </p>
            <div className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <Meta icon={<LuCalendarDays />} label="Prijem">{formatDay(patient.admissionDate)}</Meta>
              {!!patient.previousStays?.length && (
                <Meta icon={<LuHistory />} label="Raniji boravci">
                  {patient.previousStays.map((s) => `${formatDay(s.admissionDate)} – ${formatDay(s.dischargeDate)}`).join(", ")}
                </Meta>
              )}
              <Meta icon={<LuHouse />} label="Adresa">{patient.address || "—"}</Meta>
              {patient.contactPerson && <Meta icon={<LuPhone />} label="Kontakt">{patient.contactPerson}</Meta>}
            </div>
          </div>
        </div>
      </div>

      {(secondary.length > 0 || primary.length > 0) && (
        <div className={`mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4 ${discharged ? "border-gray-300 dark:border-gray-700" : "border-success-200 dark:border-success-500/30"}`}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Podaci korisnika">
            {secondary}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Specifikacija">
            {primary}
          </div>
        </div>
      )}
    </div>
  );
}
