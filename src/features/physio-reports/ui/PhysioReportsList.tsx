import { Link } from "react-router";
import { LuFilePlus, LuFileText } from "react-icons/lu";
import { paths } from "@app/paths";
import { Card, CardHeader } from "@shared/ui/card/Card";
import { ButtonLink } from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { mobilityLabel, PHYSIO_REPORT_TYPES, physioSigner, usePhysioReports } from "@features/physio-reports/model";

interface Props {
  /** Izveštaji jednog korisnika (profil); bez toga svi koje korisnik vidi */
  patientId?: string;
  /** Samo moji (fizioterapeut: nacrti i potpisani) */
  mine?: boolean;
  canWrite: boolean;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric" });

// Lista izveštaja fizioterapeuta: nacrti (samo autor) i potpisani; klik otvara izveštaj.
export default function PhysioReportsList({ patientId, mine = false, canWrite }: Props) {
  const { data = [], isLoading } = usePhysioReports({ patientId, mine });
  return (
    <Card>
      <CardHeader
        icon={<LuFileText />}
        title="Izveštaji fizioterapeuta"
        description="Prijemni, kontrolni i završni — sa procenom, terapijom i preporukom"
        actions={
          canWrite && (
            <ButtonLink to={paths.newPhysioReport(patientId)} size="xs" startIcon={<LuFilePlus className="h-3.5 w-3.5" />}>
              Nov izveštaj
            </ButtonLink>
          )
        }
      />
      {isLoading ? (
        <div className="space-y-2 p-5">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : data.length === 0 ? (
        <EmptyState compact icon={<LuFileText />} title="Nema izveštaja" description={canWrite ? "Napišite izveštaj posle procene ili serije terapija." : undefined} />
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800" aria-label="Izveštaji fizioterapeuta">
          {data.map((r) => (
            <li key={r._id}>
              <Link to={paths.physioReport(r._id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-gray-50 dark:hover:bg-white/[0.02] sm:px-6">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block text-sm font-medium text-gray-900 dark:text-white/90">
                    {PHYSIO_REPORT_TYPES.find((t) => t.value === r.type)?.short ?? "Izveštaj"}
                    {!patientId && ` · ${r.patient.lastName} ${r.patient.name}`}
                  </span>
                  <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                    {date(r.visitDate)} · {physioSigner(r)}
                    {r.mobility && ` · ${mobilityLabel(r.mobility).toLowerCase()}`}
                  </span>
                </span>
                {r.status === "draft" ? (
                  <Badge size="sm" color="warning">
                    Nacrt
                  </Badge>
                ) : (
                  <Badge size="sm" color="success">
                    Potpisan
                  </Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
