import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  LuBellRing,
  LuCalendarDays,
  LuCheck,
  LuClipboardCheck,
  LuFileText,
  LuFolderOpen,
  LuIdCard,
  LuPlus,
  LuSearch,
  LuUserPlus,
  LuUsers,
} from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { paths } from "@app/paths";
import PageHeader from "@shared/ui/page/PageHeader";
import Button from "@shared/ui/button/Button";
import { Card, CardHeader } from "@shared/ui/card/Card";
import Badge from "@shared/ui/badge/Badge";
import Tabs from "@shared/ui/tabs/Tabs";
import Avatar from "@shared/ui/avatar/Avatar";
import { Input } from "@shared/ui/form/controls";
import { ACCENTS } from "@shared/ui/accent";
import { matchesSearch } from "@shared/lib/search";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { describeWhen, useCalendarEvents } from "@features/calendar/model";
import { eventColorClass } from "@features/calendar/colors";
import { newestFirst, usePatients } from "@features/patients/hooks/usePatients";
import { useFollowUpDone, useSocialNotes } from "@features/social/model";
import { DEADLINE_LABEL, useSocialDeadlines, type SocialDeadline } from "@features/social/dossier";
import { buildSocialTasks, daysFrom, filterTasks, SocialTask, TaskFilter } from "@features/social/lib/tasks";
import SocialNoteDialog from "@features/social/ui/SocialNoteDialog";
import NewResidentDialog from "@features/social/ui/NewResidentDialog";
import DossierNumberDialog from "@features/social/ui/DossierNumberDialog";
import { NurseIcon } from "@features/help/HelpMascot";
import NextStepCard, { type NextAction } from "@features/social/home/NextStepCard";
import { admissionPhases, PHASES, useSocialOverview } from "@features/social/home/overview";

type PatientRow = { _id: string; name: string; lastName: string; admissionDate: string; dischargeDate?: string | null; createdAt?: string; dossierNumber?: string };
/** Na smeštaju = ima broj dosijea; bez njega je korisnik "u pripremi" */
const hasDossier = (p: PatientRow) => !!p.dossierNumber?.trim();

/** Profil korisnika na socijalnoj sekciji (dosije, karton ili beleške) */
const socialLink = (id: string, section: "documents" | "profile" | "notes" = "profile") => `${paths.patient(id)}?tab=social&social=${section}`;
/** Dosije: deo "Prijem korisnika" ili "Stručni postupak" */
const dossierLink = (id: string, part: "prijem" | "procena") => `${socialLink(id, "documents")}&dosije=${part}`;

type ListFilter = "active" | "new" | "discharged";

const dueLabel = (days: number) => (days < 0 ? `kasni ${-days} ${-days === 1 ? "dan" : "dana"}` : days === 0 ? "danas" : days === 1 ? "sutra" : `za ${days} dana`);
const daysText = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "dan" : "dana"}`;
/** Oznaka sledećeg koraka u listi korisnika: "Kasni 542 dana: procena", "Procena za 5 dana" */
const stepLabel = (what: string, days: number) =>
  days < 0 ? `Kasni ${daysText(-days)}: ${what.toLowerCase()}` : days === 0 ? `${what}: danas` : days === 1 ? `${what}: sutra` : `${what} za ${daysText(days)}`;
const dueTone = (days: number) => (days < 0 ? "error" : days <= 2 ? "warning" : "light") as "error" | "warning" | "light";
/** Gde vodi stavka radne liste: stručni rok → dosije (procena), list praćenja i podsetnik → beleške */
const taskLink = (t: SocialTask) => (t.kind === "deadline" && t.step !== "tracking" ? dossierLink(t.patient._id, "procena") : socialLink(t.patient._id, "notes"));

// Početna za socijalnog radnika: lista korisnika (glavni deo — dosije i karton jednim klikom),
// a sa strane šta kasni i šta je sledeće (rokovi po Pravilniku i podsetnici), termini i prečice.
export default function SocialHome({ greeting, today }: { greeting: string; today: string }) {
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  // Mesečni list praćenja: upis odmah sa početne, bez odlaska na stranicu beleški
  const [tracking, setTracking] = useState<SocialTask["patient"] | null>(null);
  const [toNumber, setToNumber] = useState<PatientRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const [listFilter, setListFilter] = useState<ListFilter>("active");
  const overview = useSocialOverview();

  const followups = useSocialNotes({ followUp: "open", limit: 300 });
  const deadlines = useSocialDeadlines();
  const patientsQuery = usePatients();
  const done = useFollowUpDone();
  const range = useMemo(() => {
    const now = new Date();
    return { from: now.toISOString(), to: new Date(now.getTime() + 7 * 86_400_000).toISOString() };
  }, []);
  const events = useCalendarEvents(range.from, range.to);

  const patients = (patientsQuery.data?.patients ?? []) as PatientRow[];
  const active = patients.filter((p) => !p.dischargeDate);
  // Novi prijemi: poslednjih 30 dana (najnoviji prvi), sa sledećim korakom iz rokova
  const newcomers = active
    .filter((p) => daysFrom(p.admissionDate) >= -30 && daysFrom(p.admissionDate) <= 0)
    .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate));
  // Rokovi po korisniku (stručni korak i list praćenja), najhitniji prvi
  const stepsBy = useMemo(() => {
    const m = new Map<string, SocialDeadline[]>();
    for (const d of deadlines.data ?? []) m.set(d.patient._id, [...(m.get(d.patient._id) ?? []), d]);
    return m;
  }, [deadlines.data]);

  const tasks = useMemo(() => buildSocialTasks(deadlines.data ?? [], followups.data ?? [], DEADLINE_LABEL), [deadlines.data, followups.data]);
  const overdue = tasks.filter((t) => t.days < 0).length;
  const shown = filterTasks(tasks, filter);
  const visible = showAll ? shown : shown.slice(0, 8);
  const tasksLoading = deadlines.isLoading || followups.isLoading;

  // Lista korisnika: glavni deo početne strane (pretraga, novi prijemi, otpušteni)
  const isNew = (p: PatientRow) => daysFrom(p.admissionDate) >= -30 && daysFrom(p.admissionDate) <= 0;
  const discharged = patients.filter((p) => p.dischargeDate);
  const residents = useMemo(() => {
    const base = listFilter === "discharged" ? discharged : listFilter === "new" ? newcomers : active;
    const q = query.trim();
    const filtered = base
      .filter((p) => !q || matchesSearch(`${p.dossierNumber ?? ""} ${p.name} ${p.lastName}`, q));
    // Prvo korisnici na smeštaju (imaju broj dosijea), pa oni u pripremi; u svakoj grupi poslednji dodati prvi
    const sorted = newestFirst(filtered);
    if (listFilter === "discharged") return sorted;
    return [...sorted.filter(hasDossier), ...sorted.filter((p) => !hasDossier(p))];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- liste se izvode iz `patients`
  }, [patients, listFilter, query]);

  // Stanje dosijea po korisniku (napredak obrazaca) i faze prijema novih korisnika
  const overviewBy = useMemo(() => new Map((overview.data ?? []).map((r) => [r.patientId, r])), [overview.data]);
  const pendingAdmissions = newcomers
    .map((p) => ({ p, phases: overviewBy.get(p._id) ? admissionPhases(overviewBy.get(p._id)!) : null }))
    .filter((x) => x.phases?.current);

  // Sledeći korak: rok koji kasni, pa prijem u toku, pa rok ove nedelje
  const isTracking = (t: SocialTask) => t.kind === "deadline" && t.step === "tracking";
  const taskAction = (t: SocialTask): NextAction => ({
    title: `${t.title} — ${t.patient.lastName} ${t.patient.name}`,
    detail: dueLabel(t.days),
    ...(isTracking(t) ? { onClick: () => setTracking(t.patient) } : { to: taskLink(t) }),
    urgent: t.days < 0,
  });
  const first = tasks[0];
  const admission = pendingAdmissions[0];
  const next: NextAction | null =
    first && first.days < 0
      ? taskAction(first)
      : admission
        ? {
            title: `Prijem — ${admission.p.lastName} ${admission.p.name}`,
            detail: PHASES.find((ph) => ph.key === admission.phases!.current)!.label.toLowerCase(),
            to: dossierLink(admission.p._id, admission.phases!.current === "assessment" || admission.phases!.current === "plan" ? "procena" : "prijem"),
            urgent: false,
          }
        : first && first.days <= 7
          ? taskAction(first)
          : null;


  const completeFollowUp = (t: SocialTask) =>
    t.noteId &&
    done.mutate({ id: t.noteId, done: true }, { onSuccess: () => notify.success("Podsetnik je završen."), onError: (err) => notify.error(err) });

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user?.name ?? ""}`}
        description={<span className="capitalize">{today}</span>}
        actions={
          <>
            <Button size="sm" variant="outline" startIcon={<LuUserPlus className="h-4 w-4" />} onClick={() => setAdding(true)}>
              Novi korisnik
            </Button>
            <Button size="sm" startIcon={<LuPlus className="h-4 w-4" />} onClick={() => setCreating(true)}>
              Nova beleška
            </Button>
          </>
        }
      />

      {/* Jedan red: šta je sledeće najvažnije */}
      <NextStepCard next={next} loading={tasksLoading} />

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[1fr_420px]">
        <div className="min-w-0 space-y-6">
          {/* Korisnici: lista na smeštaju sa sledećim korakom i ulazom u dosije i karton */}
          <Card>
            <CardHeader icon={<LuUsers />} title="Korisnici" description="Kliknite na korisnika da otvorite dosije" />
            <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-800 sm:px-6">
              <div className="min-w-0 flex-1 basis-56">
                <Input leading={<LuSearch className="h-4 w-4" />} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pretraži po broju dosijea, imenu ili prezimenu..." aria-label="Pretraži korisnike" />
              </div>
              <Tabs
                variant="pills"
                value={listFilter}
                onChange={setListFilter}
                items={[
                  { value: "active", label: `Na smeštaju (${active.length})` },
                  { value: "new", label: `Novi (${newcomers.length})` },
                  { value: "discharged", label: `Otpušteni (${discharged.length})` },
                ]}
              />
            </div>
            {patientsQuery.isLoading ? (
              <div className="space-y-2 p-5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : residents.length === 0 ? (
              <EmptyState compact icon={<LuUsers />} title={query ? `Nema korisnika za „${query}”` : listFilter === "new" ? "Nema novih prijema u poslednjih 30 dana" : "Nema korisnika"} />
            ) : (
              <ul className="max-h-[640px] divide-y divide-gray-100 overflow-y-auto dark:divide-gray-800" aria-label="Korisnici">
                {residents.map((p, i) => {
                  const steps = stepsBy.get(p._id) ?? [];
                  const step = steps.find((d) => d.kind !== "tracking");
                  // Naslov ispred prvog korisnika bez broja dosijea (samo kad ima i onih sa brojem)
                  const preparingStart = listFilter !== "discharged" && !hasDossier(p) && i > 0 && hasDossier(residents[i - 1]!);
                  return (
                    <Fragment key={p._id}>
                    {preparingStart && (
                      <li className="bg-gray-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-white/[0.03] dark:text-gray-400 sm:px-6">
                        U pripremi — bez broja dosijea
                      </li>
                    )}
                    <li className="group flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-gray-50 dark:hover:bg-white/[0.02] sm:px-6">
                      <Link to={dossierLink(p._id, step ? "procena" : "prijem")} className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                        {/* Broj dosijea: prva kolona */}
                        <span className="w-24 shrink-0" title="Broj dosijea">
                          <span className="block text-[11px] uppercase tracking-wide text-gray-400">Dosije</span>
                          <span className={`block truncate text-sm font-semibold tabular-nums ${p.dossierNumber ? "text-gray-900 dark:text-white" : "text-gray-400"}`}>{p.dossierNumber || "—"}</span>
                        </span>
                        <Avatar name={p.name} lastName={p.lastName} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-gray-900 group-hover:text-brand-700 dark:text-white/90 dark:group-hover:text-brand-300">
                              {p.lastName} {p.name}
                            </span>
                            {isNew(p) && !p.dischargeDate && (
                              <Badge size="sm" color="info">
                                novi
                              </Badge>
                            )}
                          </span>
                          <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                            {p.dischargeDate ? `otpušten ${formatDay(p.dischargeDate)}` : `prijem ${formatDay(p.admissionDate)}`}
                          </span>
                        </span>
                      </Link>
                      {steps.length > 0 && (
                        <span className="flex flex-col items-end gap-1">
                          {steps.map((d) => (
                            <Badge key={d.kind} size="sm" color={dueTone(daysFrom(d.due))}>
                              {stepLabel(DEADLINE_LABEL[d.kind], daysFrom(d.due))}
                            </Badge>
                          ))}
                        </span>
                      )}
                      <span className="flex gap-1.5">
                        {!hasDossier(p) && !p.dischargeDate && (
                          <button
                            type="button"
                            onClick={() => setToNumber(p)}
                            aria-label={`Upiši broj dosijea: ${p.lastName} ${p.name}`}
                            className="flex items-center gap-1 rounded-lg border border-dashed border-gray-300 px-2.5 py-1 text-xs font-medium text-brand-600 hover:border-brand-400 hover:bg-brand-50 dark:border-gray-700 dark:text-brand-400 dark:hover:bg-brand-500/10"
                          >
                            + Broj dosijea
                          </button>
                        )}
                        <Link
                          to={dossierLink(p._id, "prijem")}
                          aria-label={`Dosije (prijem): ${p.lastName} ${p.name}`}
                          className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${ACCENTS.blue.solid}`}
                        >
                          <LuFolderOpen className="h-3.5 w-3.5" /> Dosije
                        </Link>
                        <Link
                          to={socialLink(p._id, "profile")}
                          aria-label={`Karton: ${p.lastName} ${p.name}`}
                          className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold bg-[#0072B2]/10 text-[#005A8C] ring-1 ring-inset ring-[#0072B2]/45 hover:bg-[#0072B2]/20 dark:bg-[#0072B2]/20 dark:text-[#8CCBF2] dark:ring-[#56B4E9]/50"
                        >
                          <LuIdCard className="h-3.5 w-3.5" /> Karton
                        </Link>
                      </span>
                    </li>
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {/* Radna lista: rokovi po Pravilniku + podsetnici, po hitnosti */}
          <Card>
            <CardHeader
              icon={<LuClipboardCheck />}
              title="Za uraditi"
              description="Procene, individualni planovi, pregledi plana i podsetnici — najhitnije prvo"
              actions={
                <Link to={`${paths.social}?view=deadlines`} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
                  Svi rokovi
                </Link>
              }
            />
            <div className="border-b border-gray-100 px-5 py-2.5 dark:border-gray-800 sm:px-6">
              <Tabs
                variant="pills"
                value={filter}
                onChange={(v) => {
                  setFilter(v);
                  setShowAll(false);
                }}
                items={[
                  { value: "all", label: `Sve (${tasks.length})` },
                  { value: "overdue", label: `Kasni (${overdue})` },
                  { value: "week", label: "Ova nedelja" },
                ]}
              />
            </div>
            {tasksLoading ? (
              <div className="space-y-2 p-5">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : shown.length === 0 ? (
              <EmptyState compact icon={<NurseIcon size={36} />} title={filter === "overdue" ? "Ništa ne kasni 🎉" : "Sve je urađeno 🎉"} description="Novi rokovi se pojavljuju sami posle prijema, procene i plana." />
            ) : (
              <>
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                  {visible.map((t) => (
                    <li key={t.id} className="group flex items-center gap-3 px-5 py-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          t.kind === "deadline" ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" : "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
                        }`}
                        title={t.kind === "deadline" ? "Rok po Pravilniku" : "Podsetnik iz beleške"}
                      >
                        {t.kind === "deadline" ? <LuFileText className="h-4 w-4" /> : <LuBellRing className="h-4 w-4" />}
                      </span>
                      {isTracking(t) ? (
                        // List praćenja: klik odmah otvara upis (gotove rečenice), rok se posle sam pomeri
                        <button type="button" onClick={() => setTracking(t.patient)} className="min-w-0 flex-1 text-left" aria-label={`Upiši u list praćenja: ${t.patient.lastName} ${t.patient.name}`}>
                        <p className="truncate text-sm font-medium text-gray-900 group-hover:text-brand-700 dark:text-white/90 dark:group-hover:text-brand-300">
                          {t.title} · {t.patient.lastName} {t.patient.name}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          rok {formatDay(t.due.toISOString())}
                          {t.detail && ` · ${t.detail}`}
                        </p>
                        </button>
                      ) : (
                        <Link to={taskLink(t)} className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-900 group-hover:text-brand-700 dark:text-white/90 dark:group-hover:text-brand-300">
                          {t.title} · {t.patient.lastName} {t.patient.name}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          rok {formatDay(t.due.toISOString())}
                          {t.detail && ` · ${t.detail}`}
                        </p>
                        </Link>
                      )}
                      <Badge size="sm" color={dueTone(t.days)}>
                        {dueLabel(t.days)}
                      </Badge>
                      {t.kind === "followup" && (
                        <button
                          type="button"
                          onClick={() => completeFollowUp(t)}
                          disabled={done.isPending}
                          aria-label={`Završi podsetnik: ${t.title}`}
                          title="Označi kao završeno"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-success-50 hover:text-success-600 dark:hover:bg-success-500/10"
                        >
                          <LuCheck className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {shown.length > visible.length && (
                  <button type="button" onClick={() => setShowAll(true)} className="w-full border-t border-gray-100 px-5 py-2.5 text-sm font-medium text-brand-600 hover:bg-gray-50 dark:border-gray-800 dark:text-brand-400 dark:hover:bg-white/[0.03]">
                    Prikaži još {shown.length - visible.length}
                  </button>
                )}
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="Narednih 7 dana" icon={<LuCalendarDays />} actions={<Link to={paths.calendar} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">Kalendar</Link>} />
            {(events.data ?? []).length === 0 ? (
              <EmptyState compact title="Nema zakazanih termina" />
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {(events.data ?? []).slice(0, 6).map((o) => (
                  <li key={o.id} className="flex gap-2.5 px-5 py-2.5">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${eventColorClass(o.calendar)}`} />
                    <div className="min-w-0">
                      <p className="truncate text-sm text-gray-900 dark:text-white">
                        {o.title}
                        {o.patient && <span className="text-gray-500"> · {o.patient.name} {o.patient.lastName}</span>}
                      </p>
                      <p className="text-xs text-gray-500 first-letter:uppercase dark:text-gray-400">{describeWhen(o)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

        </div>
      </div>

      <SocialNoteDialog open={creating} onClose={() => setCreating(false)} />
      <SocialNoteDialog open={!!tracking} onClose={() => setTracking(null)} patientId={tracking?._id} patientName={tracking ? `${tracking.name} ${tracking.lastName}` : undefined} tracking />
      <NewResidentDialog open={adding} onClose={() => setAdding(false)} />
      <DossierNumberDialog patient={toNumber} onClose={() => setToNumber(null)} />
    </>
  );
}
