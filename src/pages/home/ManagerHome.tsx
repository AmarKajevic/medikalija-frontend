// Početna uprave (administrator, glavna sestra): šta danas traži pažnju, pa prečice i rad osoblja.
import { LuCalendarDays, LuClipboardCheck, LuPill, LuUserPlus, LuUsers } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { paths } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import StatCard from "@shared/ui/StatCard";
import { ButtonLink } from "@shared/ui/button/Button";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { useDashboardStats } from "@features/dashboard/hooks/useDashboardStats";
import type { FacilityDashboardStats } from "@features/dashboard/types";
import { LowStockList, StaffOverview, UpcomingEvents } from "@features/dashboard/ui/DashboardWidgets";
import { ActivityPreview, PriorityPatients, Shortcuts } from "@features/dashboard/ui/ManagerWidgets";
import { usePendingSummary } from "@features/nurse-entries/model";
import { useSpecificationDock } from "@features/specification/ui/dock/useSpecificationDock";

export default function ManagerHome({ greeting, today }: { greeting: string; today: string }) {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useDashboardStats();
  const facility = data?.scope === "facility" ? (data as FacilityDashboardStats) : null;
  const pending = usePendingSummary();
  const dock = useSpecificationDock();

  const expiring = facility?.expiringSpecifications ?? [];
  const warningDays = facility?.expiryWarningDays ?? 5;
  const approvals = pending.data?.total ?? 0;
  const pendingOf = (patientId: string) => pending.data?.byPatient.find((p) => p.patientId === patientId)?.count ?? 0;
  const lowStock = facility?.lowStockMedicines.length ?? 0;

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user?.name ?? ""}`}
        description={<span className="capitalize">{today}</span>}
        actions={
          <>
            <ButtonLink to={paths.approvals} variant="outline" size="sm" startIcon={<LuClipboardCheck className="h-4 w-4" />}>
              Za odobrenje{approvals > 0 ? ` (${approvals})` : ""}
            </ButtonLink>
            <ButtonLink to={`${paths.patients}?new=1`} size="sm" startIcon={<LuUserPlus className="h-4 w-4" />}>
              Novi korisnik
            </ButtonLink>
          </>
        }
      />

      {isError && (
        <div className="mb-6">
          <ErrorState message="Podaci za početnu trenutno nisu dostupni." onRetry={() => refetch()} />
        </div>
      )}

      {/* Ključni brojevi: svaka kartica vodi tamo gde se radi */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Niske zalihe lekova"
          value={facility ? lowStock : "—"}
          loading={isLoading}
          icon={<LuPill />}
          to={paths.medicines}
          hint="10 komada ili manje na stanju doma"
          tone={lowStock > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Čeka odobrenje"
          value={pending.data ? approvals : "—"}
          loading={pending.isLoading}
          icon={<LuClipboardCheck />}
          to={paths.approvals}
          hint="Unosi sestara i fizioterapeuta"
          tone={approvals > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Korisnici na smeštaju"
          value={facility?.patients.active ?? "—"}
          loading={isLoading}
          icon={<LuUsers />}
          to={paths.patients}
          hint={facility ? `${facility.patients.admittedLast30Days} primljeno u poslednjih 30 dana` : undefined}
        />
        <StatCard
          label="Termini"
          value={facility ? facility.upcomingEvents.length : "—"}
          loading={isLoading}
          icon={<LuCalendarDays />}
          to={paths.calendar}
          hint="u narednih 7 dana"
        />
      </div>

      {/* Prioritetni korisnici (specifikacija ističe) i prečice jedno pored drugog */}
      {/* Iste visine: kartice se rastežu do visine reda */}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="h-full min-w-0">
          {isLoading ? (
            <Skeleton className="h-72" />
          ) : (
            <PriorityPatients
              items={expiring}
              warningDays={warningDays}
              pendingOf={pendingOf}
              onOpenSpecification={(e) => dock.openSpecification({ patientId: e.patientId, patientName: `${e.name} ${e.lastName}` })}
            />
          )}
        </div>
        <div className="h-full min-w-0">
          <Shortcuts role={user?.role} approvals={approvals} />
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">{isLoading ? <Skeleton className="h-96" /> : <ActivityPreview activity={facility?.staffActivity ?? []} />}</div>
        <div className="min-w-0 space-y-6">
          {isLoading ? (
            <Skeleton className="h-64" />
          ) : (
            <>
              <UpcomingEvents events={facility?.upcomingEvents ?? []} />
              <LowStockList medicines={facility?.lowStockMedicines ?? []} />
              {facility && facility.staffByRole.length > 0 && <StaffOverview staff={facility.staffByRole} />}
            </>
          )}
        </div>
      </div>
    </>
  );
}
