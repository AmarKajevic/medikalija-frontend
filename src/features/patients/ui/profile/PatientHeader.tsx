import { ReactNode } from "react";
import { LuCalendarDays, LuChevronDown, LuClipboardList, LuHistory, LuHouse, LuLogIn, LuLogOut, LuPackageOpen, LuPhone, LuPlus, LuUserPen, LuCalendarRange } from "react-icons/lu";
import Badge from "@shared/ui/badge/Badge";
import Button from "@shared/ui/button/Button";
import Avatar from "@shared/ui/avatar/Avatar";
import ActionMenu, { ActionMenuItem } from "@shared/ui/menu/ActionMenu";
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
  /** Porodično stanje (nega); bez njega se stavka ne prikazuje */
  onOpenFamilyStock?: () => void;
  /** Uprava i socijalni radnik: otpust; bez njega se stavka ne prikazuje */
  onDischarge?: () => void;
  /** Uprava i socijalni radnik: ponovni prijem otpuštenog korisnika */
  onReadmit?: () => void;
  /** Uprava i socijalni radnik: ispravka podataka pacijenta */
  onEdit?: () => void;
  /** Glavne akcije za ulogu (npr. "Nov izveštaj" za doktora) */
  actions?: ReactNode;
}

export default function PatientHeader({ patient, canManage, canViewSchedule = canManage, onOpenSpecification, onOpenNonStandard, onOpenFamilyStock, onDischarge, onReadmit, onEdit, actions }: Props) {
  const discharged = !!patient.dischargeDate;

  const menu: ActionMenuItem[] = [
    ...(onOpenFamilyStock ? [{ label: "Porodično stanje", icon: <LuPackageOpen />, onClick: onOpenFamilyStock }] : []),
    ...(onEdit ? [{ label: "Izmeni podatke", icon: <LuUserPen />, onClick: onEdit }] : []),
    ...(canManage ? [{ label: "Istorija specifikacija", icon: <LuHistory />, to: paths.patientSpecifications(patient._id) }] : []),
    ...(canViewSchedule ? [{ label: "Raspored perioda (20 godina)", icon: <LuClipboardList />, to: paths.patientSchedule(patient._id) }] : []),
    ...(onDischarge && !discharged ? [{ label: "Otpusti pacijenta", icon: <LuLogOut />, onClick: onDischarge, danger: true, separated: true }] : []),
  ];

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

        <div className="flex shrink-0 flex-wrap gap-2">
          {menu.length > 0 && (
            <ActionMenu
              trigger={({ toggle }) => (
                <Button variant="outline" size="sm" onClick={toggle} endIcon={<LuChevronDown className="h-4 w-4" />}>
                  Više
                </Button>
              )}
              items={menu}
            />
          )}
          {actions}
          {discharged && onReadmit && (
            <Button size="sm" onClick={onReadmit} startIcon={<LuLogIn className="h-4 w-4" />}>
              Ponovni prijem
            </Button>
          )}
          {canManage && !discharged && onOpenNonStandard && (
            <Button size="sm" variant="orange" onClick={onOpenNonStandard} startIcon={<LuCalendarRange className="h-4 w-4" />} title="Specifikacija za ručno izabrane datume, van redovnih perioda">
              Vanstandardni period
            </Button>
          )}
          {canManage && !discharged && (
            <Button size="sm" onClick={onOpenSpecification} startIcon={<LuPlus className="h-4 w-4" />}>
              Napravi specifikaciju za redovnog pacijenta
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
