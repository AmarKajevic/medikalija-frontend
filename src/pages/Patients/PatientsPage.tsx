import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { LuCopy, LuEllipsis, LuExternalLink, LuLogOut, LuTrash2, LuUserPlus, LuUsers } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { hasRole, paths, PATIENT_EDIT_ROLES, PATIENT_PURGE_ROLES, SOCIAL_WRITE_ROLES } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import DataTable, { Column } from "@shared/ui/data-table/DataTable";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import Avatar from "@shared/ui/avatar/Avatar";
import Tabs from "@shared/ui/tabs/Tabs";
import ActionMenu from "@shared/ui/menu/ActionMenu";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { formatDay, toCalendarDay } from "@shared/lib/calendarDay";
import { notify } from "@shared/lib/notify";
import { newestFirst, usePatients } from "@features/patients/hooks/usePatients";
import { useDeletePatient } from "@features/patients/hooks/useDeletePatient";
import PurgePatientDialog from "@features/patients/ui/PurgePatientDialog";
import RemoveDuplicatesDialog from "@features/patients/ui/RemoveDuplicatesDialog";
import NewResidentDialog from "@features/social/ui/NewResidentDialog";
import DischargeDialog from "@features/patients/ui/profile/DischargeDialog";
import { pages } from "@app/routeLoaders";

type PatientRow = {
  _id: string;
  name: string;
  lastName: string;
  dateOfBirth: string;
  admissionDate: string;
  dischargeDate?: string | null;
  contactPerson?: string;
  address?: string;
  createdAt?: string;
  /** Broj dosijea iz socijalnog kartona ("" = nije unet) */
  dossierNumber?: string;
};

type Filter = "active" | "discharged" | "all";

const ageOf = (dob: string) => {
  const b = toCalendarDay(dob);
  const n = new Date();
  let age = n.getFullYear() - b.getUTCFullYear();
  if (n.getMonth() < b.getUTCMonth() || (n.getMonth() === b.getUTCMonth() && n.getDate() < b.getUTCDate())) age -= 1;
  return age;
};

export default function PatientsPage() {
  // Sledeći korak je skoro uvek profil pacijenta — njegov kod se preuzima unapred
  useEffect(() => {
    pages.PatientPage().catch(() => {});
  }, []);

  const navigate = useNavigate();
  const { user } = useAuth();
  // Korisnika unose uprava i socijalni radnik (osnovni ili detaljni podaci)
  const canAdd = hasRole(user?.role, SOCIAL_WRITE_ROLES);
  // Brisanje greškom/dvaput unetih korisnika: uprava i socijalni radnik
  const canDelete = hasRole(user?.role, PATIENT_EDIT_ROLES);
  // Trajno brisanje sa svim podacima: admin i socijalni radnik
  const canPurge = hasRole(user?.role, PATIENT_PURGE_ROLES);
  const [dupesOpen, setDupesOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isError, refetch } = usePatients();
  const remove = useDeletePatient();
  const [filter, setFilter] = useState<Filter>("active");
  const [toDelete, setToDelete] = useState<PatientRow | null>(null);
  const [toPurge, setToPurge] = useState<PatientRow | null>(null);
  const [toDischarge, setToDischarge] = useState<PatientRow | null>(null);

  const addOpen = params.get("new") === "1";
  const setAddOpen = (open: boolean) => setParams(open ? { new: "1" } : {}, { replace: true });

  // Poslednji dodati prvi (ne zavisi od redosleda u odgovoru)
  const all = useMemo(() => newestFirst((data?.patients ?? []) as PatientRow[]), [data]);
  const counts = {
    active: all.filter((p) => !p.dischargeDate).length,
    discharged: all.filter((p) => p.dischargeDate).length,
    all: all.length,
  };
  const rows = useMemo(
    () => all.filter((p) => (filter === "all" ? true : filter === "active" ? !p.dischargeDate : !!p.dischargeDate)),
    [all, filter]
  );

  const columns: Column<PatientRow>[] = [
    // Broj dosijea prvi: socijalni radnik i uprava traže korisnika po dosijeu
    ...(canAdd
      ? [
          {
            id: "dossier",
            header: "Broj dosijea",
            sortValue: (p: PatientRow) => p.dossierNumber || null,
            cell: (p: PatientRow) => <span className="whitespace-nowrap font-medium tabular-nums text-gray-900 dark:text-white">{p.dossierNumber || <span className="font-normal text-gray-400">—</span>}</span>,
          } satisfies Column<PatientRow>,
        ]
      : []),
    {
      id: "name",
      header: "Korisnik",
      sortValue: (p) => `${p.lastName} ${p.name}`,
      cell: (p) => (
        <div className="flex items-center gap-3">
          <Avatar name={p.name} lastName={p.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900 dark:text-white">
              {p.name} {p.lastName}
            </p>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400 sm:hidden">Prijem {formatDay(p.admissionDate)}</p>
          </div>
        </div>
      ),
    },
    {
      id: "age",
      header: "Godine",
      hideBelow: "md",
      sortValue: (p) => (p.dateOfBirth ? ageOf(p.dateOfBirth) : null),
      cell: (p) => <span className="tabular-nums">{p.dateOfBirth ? ageOf(p.dateOfBirth) : "—"}</span>,
    },
    {
      id: "admission",
      header: "Prijem",
      hideBelow: "sm",
      sortValue: (p) => +toCalendarDay(p.admissionDate),
      cell: (p) => <span className="tabular-nums">{formatDay(p.admissionDate)}</span>,
    },
    {
      id: "status",
      header: "Status",
      sortValue: (p) => (p.dischargeDate ? 1 : 0),
      cell: (p) =>
        p.dischargeDate ? (
          <Badge size="sm" color="light">Otpušten {formatDay(p.dischargeDate)}</Badge>
        ) : (
          <Badge size="sm" color="success" dot>Na smeštaju</Badge>
        ),
    },
    {
      id: "contact",
      header: "Kontakt osoba",
      hideBelow: "lg",
      cell: (p) => <span className="text-gray-500 dark:text-gray-400">{p.contactPerson || "—"}</span>,
    },
    {
      id: "actions",
      header: <span className="sr-only">Akcije</span>,
      align: "right",
      cell: (p) => (
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="flex justify-end">
          <ActionMenu
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-label={`Akcije za ${p.name} ${p.lastName}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 dark:bg-[#0072B2]/20 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/30"
              >
                <LuEllipsis className="h-4 w-4" />
              </button>
            )}
            items={[
              { label: "Otvori profil", icon: <LuExternalLink />, to: paths.patient(p._id) },
              // Otpust (datum otpusta) — isto kao na profilu korisnika
              ...(canDelete && !p.dischargeDate ? [{ label: "Otpusti pacijenta", icon: <LuLogOut />, onClick: () => setToDischarge(p) }] : []),
              // Admin i socijalni radnik brišu trajno sa svim podacima (uz potvrdu); glavna sestra samo greškom unete, bez dokumentacije
              ...(canPurge
                ? [{ label: "Trajno obriši korisnika", icon: <LuTrash2 />, danger: true, separated: true, onClick: () => setToPurge(p) }]
                : canDelete
                  ? [{ label: "Obriši korisnika", icon: <LuTrash2 />, danger: true, separated: true, onClick: () => setToDelete(p) }]
                  : []),
            ]}
          />
        </div>
      ),
    },
  ];

  const confirmDelete = () =>
    toDelete &&
    remove.mutate(toDelete._id, {
      onSuccess: () => {
        notify.success(`${toDelete.name} ${toDelete.lastName} je obrisan/a.`);
        setToDelete(null);
      },
      onError: (err) => notify.error(err),
    });

  return (
    <>
      <PageHeader
        title="Korisnici"
        description="Svi korisnici smeštaja, njihov status i kontakt porodice."
        actions={
          (canAdd || canDelete) && (
            <div className="flex flex-wrap gap-2">
              {canDelete && (
                <Button size="sm" variant="outline" startIcon={<LuCopy className="h-4 w-4" />} onClick={() => setDupesOpen(true)}>
                  Obriši duplikate
                </Button>
              )}
              {canAdd && (
                <Button size="sm" startIcon={<LuUserPlus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
                  Novi korisnik
                </Button>
              )}
            </div>
          )
        }
      />
      {canDelete && <RemoveDuplicatesDialog open={dupesOpen} onClose={() => setDupesOpen(false)} />}

      <Tabs
        className="mb-4"
        value={filter}
        onChange={setFilter}
        items={[
          { value: "active", label: "Na smeštaju", count: counts.active },
          { value: "discharged", label: "Otpušteni", count: counts.discharged },
          { value: "all", label: "Svi", count: counts.all },
        ]}
      />

      {isError ? (
        <ErrorState message="Lista korisnika nije učitana." onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={isLoading}
          getRowId={(p) => p._id}
          onRowClick={(p) => navigate(paths.patient(p._id))}
          searchText={(p) => `${p.dossierNumber ?? ""} ${p.name} ${p.lastName} ${p.contactPerson ?? ""} ${p.address ?? ""}`}
          searchPlaceholder="Pretraži po broju dosijea, imenu, kontaktu..."
          empty={{
            icon: <LuUsers />,
            title: filter === "discharged" ? "Nema otpuštenih korisnika" : "Još nema korisnika",
            description: canAdd && filter !== "discharged" ? "Dodajte prvog korisnika da biste počeli." : undefined,
            action:
              canAdd && filter !== "discharged" ? (
                <Button size="sm" startIcon={<LuUserPlus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
                  Novi korisnik
                </Button>
              ) : undefined,
          }}
        />
      )}

      {canAdd && <NewResidentDialog open={addOpen} onClose={() => setAddOpen(false)} />}
      {canDelete && toDischarge && <DischargeDialog open onClose={() => setToDischarge(null)} patient={toDischarge} />}
      {canPurge && <PurgePatientDialog open={!!toPurge} onClose={() => setToPurge(null)} patient={toPurge} />}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={remove.isPending}
        title={`Obrisati ${toDelete?.name} ${toDelete?.lastName}?`}
        description="Briše se samo korisnik unet greškom, bez ikakve dokumentacije. Ako je korisnik napustio dom, koristite „Otpust“ na profilu — istorija ostaje sačuvana."
        confirmText="Obriši trajno"
      />
    </>
  );
}
