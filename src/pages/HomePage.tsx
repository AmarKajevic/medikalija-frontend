import { Link, Navigate } from "react-router";
import { LuBell, LuPackage, LuUsers } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { isManager, paths } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import StatCard from "@shared/ui/StatCard";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { useDashboardStats } from "@features/dashboard/hooks/useDashboardStats";
import { PersonalDashboardStats } from "@features/dashboard/types";
import { UpcomingEvents } from "@features/dashboard/ui/DashboardWidgets";
import { ActivityPreview } from "@features/dashboard/ui/ManagerWidgets";
import DoctorHome from "@pages/home/DoctorHome";
import SocialHome from "@pages/home/SocialHome";
import ManagerHome from "@pages/home/ManagerHome";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Dobro jutro" : h < 18 ? "Dobar dan" : "Dobro veče";
};

const today = () =>
  new Date().toLocaleDateString("sr-Latn-RS", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const QUICK_ACTIONS = [
  { label: "Pacijenti", description: "Profili, nega i porodične zalihe (na profilu korisnika)", to: paths.patients, icon: <LuUsers /> },
  { label: "Potrošni materijal", description: "Stanje potrošnog materijala doma", to: paths.articles, icon: <LuPackage /> },
];

export default function HomePage() {
  const { user } = useAuth();
  // Doktor i socijalni radnik imaju svoje radne početne strane
  if (user?.role === "doctor") return <DoctorHome greeting={greeting()} today={today()} />;
  if (user?.role === "social-worker") return <SocialHome greeting={greeting()} today={today()} />;
  // Fizioterapeut radi samo u svojoj stranici
  if (user?.role === "physiotherapist") return <Navigate to={paths.physio} replace />;
  // Uprava: prioriteti (specifikacije koje ističu), odobravanje, prečice i rad osoblja
  if (isManager(user?.role)) return <ManagerHome greeting={greeting()} today={today()} />;
  return <StaffHome />;
}

function StaffHome() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useDashboardStats();
  const personal = data?.scope === "personal" ? (data as PersonalDashboardStats) : null;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user?.name ?? ""}`}
        description={<span className="capitalize">{today()}</span>}
      />

      {isError && <div className="mb-6"><ErrorState message="Statistika trenutno nije dostupna." onRetry={() => refetch()} /></div>}

      <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Pacijenti na smeštaju" value={personal?.activePatients ?? "—"} loading={isLoading} icon={<LuUsers />} to={paths.patients} hint="Otvori listu" />
            <StatCard label="Događaji (7 dana)" value={personal?.upcomingEvents.length ?? "—"} loading={isLoading} icon={<LuBell />} />
            <StatCard label="Nepročitana obaveštenja" value={personal?.unreadNotifications ?? "—"} loading={isLoading} icon={<LuBell />} />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {/* Negovateljica nema pristup zalihama: samo lista korisnika */}
            {QUICK_ACTIONS.filter((a) => user?.role !== "caregiver" || a.to === paths.patients).map((a) => (
              <Link
                key={a.to}
                to={a.to}
                className="group flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-theme-xs transition hover:border-brand-200 hover:shadow-theme-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-lg text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                  {a.icon}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-gray-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-300">{a.label}</span>
                  <span className="mt-0.5 block text-sm text-gray-500 dark:text-gray-400">{a.description}</span>
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-6 grid items-start gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              {isLoading ? <Skeleton className="h-80" /> : <ActivityPreview title="Moji nedavni unosi" description="Šta ste upisali u poslednjih 30 dana i šta je sa tim (čeka odobrenje, u specifikaciji…)" empty="Još nema vaših unosa u poslednjih 30 dana" showAllLink={false} activity={personal?.recentActivity ?? []} />}
            </div>
            {isLoading ? <Skeleton className="h-64" /> : <UpcomingEvents events={personal?.upcomingEvents ?? []} />}
          </div>
      </>
    </>
  );
}
