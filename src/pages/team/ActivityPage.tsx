import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { LuUserCheck } from "react-icons/lu";
import { api } from "@shared/api/api";
import { isManager, paths } from "@app/paths";
import { useAuth } from "@app/providers/AuthContext";
import PageHeader from "@shared/ui/page/PageHeader";
import DataTable, { Column } from "@shared/ui/data-table/DataTable";
import Badge from "@shared/ui/badge/Badge";
import { fullName, shownKind, stamp, STATUS, type StaffActivity } from "@features/activity/model";
import { Select } from "@shared/ui/form/controls";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { roleLabel } from "@shared/lib/format";

const RANGES = [
  { value: "1", label: "Danas" },
  { value: "7", label: "Poslednjih 7 dana" },
  { value: "30", label: "Poslednjih 30 dana" },
  { value: "90", label: "Poslednjih 90 dana" },
  { value: "365", label: "Poslednjih godinu dana" },
];

// Od ponoći (lokalno) pre `days - 1` dana, do sada
const sinceMidnight = (days: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d.toISOString();
};

function useStaffActivity(days: number) {
  return useQuery({
    queryKey: ["staffActivity", days],
    queryFn: async (): Promise<StaffActivity[]> => {
      const p = new URLSearchParams({ from: sinceMidnight(days), to: new Date(Date.now() + 60_000).toISOString() });
      return (await api.get(`/api/activity?${p}`)).data.activity ?? [];
    },
  });
}

// Aktivnosti: šta je ko od osoblja dodao pacijentima — unosi sestara i fizioterapeuta (i ono što
// se ne naplaćuje), učinak rada, ono što je uprava unela direktno i socijalne beleške.
export default function ActivityPage() {
  const { user } = useAuth();
  // Sestre (i doktor) dobijaju samo lekarske izveštaje: šta je doktor radio
  const manager = isManager(user?.role);
  const [days, setDays] = useState("7");
  const [person, setPerson] = useState("");
  const [kind, setKind] = useState("");
  const { data = [], isLoading, isError, refetch } = useStaffActivity(Number(days));

  // Ko je koliko uneo u izabranom periodu (i filter po osobi)
  const people = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string; count: number }>();
    for (const a of data) {
      if (!a.by) continue;
      const p = map.get(a.by._id) ?? { id: a.by._id, name: fullName(a.by), role: a.by.role, count: 0 };
      p.count += 1;
      map.set(a.by._id, p);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [data]);
  // Filter po vrsti onako kako je prikazana (npr. "Analize" = analize za korisnike i cenovnik analiza)
  const kinds = useMemo(() => [...new Set(data.map((a) => shownKind(a).label))].sort((a, b) => a.localeCompare(b, "sr")), [data]);
  const rows = useMemo(() => data.filter((a) => (!person || a.by?._id === person) && (!kind || shownKind(a).label === kind)), [data, person, kind]);

  const columns: Column<StaffActivity>[] = [
    {
      id: "at",
      header: "Vreme",
      sortValue: (a) => a.at,
      cell: (a) => (
        <span className="whitespace-nowrap tabular-nums text-gray-500 dark:text-gray-400">
          {stamp(a.at)}
        </span>
      ),
    },
    {
      id: "by",
      header: "Osoblje",
      sortValue: (a) => fullName(a.by),
      cell: (a) => (
        <span className="block whitespace-nowrap">
          <span className="font-medium text-gray-900 dark:text-white">{fullName(a.by)}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400">{roleLabel(a.by?.role)}</span>
        </span>
      ),
    },
    {
      id: "patient",
      header: "Pacijent",
      sortValue: (a) => fullName(a.patient),
      cell: (a) =>
        a.patient ? (
          <Link to={paths.patient(a.patient._id)} className="whitespace-nowrap text-brand-600 hover:underline dark:text-brand-400" onClick={(e) => e.stopPropagation()}>
            {fullName(a.patient)}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      id: "what",
      header: "Šta je dodato",
      cell: (a) => (
        <span className="flex min-w-0 items-start gap-2">
          <span className="mt-0.5 text-gray-400" title={shownKind(a).label}>
            {shownKind(a).icon}
          </span>
          <span className="min-w-0">
            <span className="block text-gray-800 dark:text-gray-200">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{shownKind(a).label}</span>
              {a.kind !== "note" && <> · {a.kind === "medical" || a.kind === "physioReport" ? <Link to={a.kind === "medical" ? paths.report(a.id) : paths.physioReport(a.id)} className="text-brand-600 hover:underline dark:text-brand-400">{a.title}</Link> : a.title}</>}
            </span>
            {a.performedAt && new Date(a.performedAt).toDateString() !== new Date(a.at).toDateString() && (
              <span className="block text-xs text-gray-500 dark:text-gray-400">Urađeno: {stamp(a.performedAt)}</span>
            )}
            {a.detail && <span className="line-clamp-2 whitespace-pre-line text-xs text-gray-500 dark:text-gray-400">{a.detail}</span>}
          </span>
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      hideBelow: "md",
      cell: (a) => {
        const s = STATUS[a.status];
        return s ? <Badge size="sm" color={s.color}>{s.label}</Badge> : null;
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={manager ? "Aktivnosti" : "Rad doktora"}
        description={
          manager
            ? "Sve što je ko od osoblja uradio: novi korisnici i otpusti, unosi sestara, negovateljica i fizioterapeuta, učinak rada, specifikacije, zalihe, dosije, lekarski izveštaji, kalendar, cenovnici i osoblje."
            : "Potpisani lekarski izveštaji: redovne vizite, kontrole, promene terapije i nalozi za laboratoriju."
        }
      />

      {people.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Osoblje">
          {people.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={person === p.id}
              onClick={() => setPerson(person === p.id ? "" : p.id)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                person === p.id
                  ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300"
                  : "border-[#0072B2]/35 bg-[#0072B2]/5 text-[#005A8C] hover:bg-[#0072B2]/15 dark:border-[#56B4E9]/40 dark:text-[#8CCBF2]"
              }`}
            >
              <span className="font-medium">{p.name}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{roleLabel(p.role)}</span>
              <span className="rounded-full bg-gray-100 px-1.5 text-xs tabular-nums text-gray-600 dark:bg-white/10 dark:text-gray-300">{p.count}</span>
            </button>
          ))}
        </div>
      )}

      {isError ? (
        <ErrorState message="Aktivnosti nisu učitane." onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={isLoading}
          getRowId={(a) => `${a.kind}-${a.id}`}
          searchText={(a) => `${fullName(a.by)} ${fullName(a.patient)} ${shownKind(a).label} ${a.title} ${a.detail}`}
          searchPlaceholder="Pretraži osoblje, pacijenta, unos..."
          initialSort={{ id: "at", dir: "desc" }}
          pageSize={25}
          toolbar={
            <div className="flex flex-wrap gap-2">
              <div className="w-48">
                <Select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)}>
                  {RANGES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-44">
                <Select aria-label="Vrsta unosa" value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="">Sve vrste</option>
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          }
          empty={{ icon: <LuUserCheck />, title: "Nema aktivnosti u ovom periodu" }}
        />
      )}
    </>
  );
}
