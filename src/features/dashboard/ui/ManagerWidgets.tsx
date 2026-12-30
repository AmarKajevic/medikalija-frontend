// Početna uprave: prioritetni korisnici (specifikacija ističe), aktivnosti osoblja i prečice.
import { Link } from "react-router";
import { LuArrowRight, LuCircleCheck, LuClock, LuReceipt, LuUserCheck, LuZap } from "react-icons/lu";
import { Card, CardHeader } from "@shared/ui/card/Card";
import Badge from "@shared/ui/badge/Badge";
import Button from "@shared/ui/button/Button";
import Avatar from "@shared/ui/avatar/Avatar";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { formatRSD, roleLabel } from "@shared/lib/format";
import { formatDay } from "@shared/lib/calendarDay";
import { paths, Role } from "@app/paths";
import { NAVIGATION } from "@app/navigation";
import { relativeTime } from "@features/notifications/hooks";
import { fullName, shownKind, STATUS, type StaffActivity } from "@features/activity/model";
import type { ExpiringSpecification } from "@features/dashboard/types";
import { deadlineLabel } from "@features/dashboard/deadline";

// ---------- Prioritetni korisnici ----------


export function PriorityPatients({
  items,
  warningDays,
  pendingOf,
  onOpenSpecification,
}: {
  items: ExpiringSpecification[];
  warningDays: number;
  /** Broj unosa osoblja koji čekaju odobrenje, po korisniku */
  pendingOf: (patientId: string) => number;
  onOpenSpecification: (item: ExpiringSpecification) => void;
}) {
  const overdue = items.filter((i) => i.daysLeft <= 0).length;
  return (
    // Visina kao kartica pored (prečice): lista se širi, "Prikaži sve" je uvek dole
    <Card id="prioriteti" className="flex h-full flex-col">
      <CardHeader
        icon={<LuReceipt />}
        title={
          <span className="flex items-center gap-2">
            Prioritetni korisnici
            {items.length > 0 && (
              <Badge size="sm" color={overdue > 0 ? "error" : "warning"}>
                {items.length}
              </Badge>
            )}
          </span>
        }
        description={`Specifikacija ističe u narednih ${warningDays} dana — uradite obračun na vreme. Najhitniji su na vrhu.`}
      />
      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState compact icon={<LuCircleCheck />} title="Sve specifikacije su u roku" description={`Nijednom korisniku period ne ističe u narednih ${warningDays} dana.`} />
        </div>
      ) : (
        // Na širokom ekranu lista zauzima visinu reda (kao prečice) i prikazuje onoliko korisnika koliko stane;
        // ostali se skroluju unutar kartice. Na užem ekranu idu svi, jedan ispod drugog.
        <div className="xl:relative xl:min-h-0 xl:flex-1">
        <ul className="divide-y divide-gray-100 dark:divide-gray-800 xl:absolute xl:inset-0 xl:overflow-y-auto" aria-label="Prioritetni korisnici">
          {items.map((item) => {
            const deadline = deadlineLabel(item.daysLeft);
            const pending = pendingOf(item.patientId);
            const name = `${item.name} ${item.lastName}`;
            return (
              <li key={item.patientId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <span className={`h-10 w-1 shrink-0 rounded-full ${deadline.color === "error" ? "bg-error-500" : deadline.color === "warning" ? "bg-warning-500" : "bg-blue-light-500"}`} aria-hidden />
                <Avatar name={item.name} lastName={item.lastName} size="md" />
                <div className="min-w-0 flex-1">
                  <Link to={paths.patient(item.patientId)} className="font-medium text-gray-900 hover:text-brand-600 hover:underline dark:text-white dark:hover:text-brand-400">
                    {name}
                  </Link>
                  {item.dossierNumber && <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">Dosije {item.dossierNumber}</span>}
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500 dark:text-gray-400">
                    <span className="inline-flex items-center gap-1">
                      <LuClock className="h-3.5 w-3.5" />
                      {formatDay(item.startDate)} – {formatDay(item.endDate)}
                    </span>
                    <span aria-hidden>·</span>
                    <span>{item.itemsCount > 0 ? `${item.itemsCount} ${item.itemsCount === 1 ? "stavka" : "stavki"} · ${formatRSD(item.totalPrice)}` : "Još ništa nije dodato"}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {pending > 0 && (
                    <Badge size="sm" color="warning">
                      {pending} čeka odobrenje
                    </Badge>
                  )}
                  <Badge size="sm" color={deadline.color}>
                    {deadline.label}
                  </Badge>
                  <Button size="sm" variant={item.daysLeft <= 0 ? "primary" : "outline"} onClick={() => onOpenSpecification(item)} aria-label={`Otvori specifikaciju: ${name}`}>
                    Specifikacija
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        </div>
      )}
      {items.length > 0 && (
        <p className="border-t border-gray-100 px-5 py-2.5 text-center text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          Ukupno {items.length} {items.length === 1 ? "korisnik" : "korisnika"} · najhitniji su gore
        </p>
      )}
    </Card>
  );
}

// ---------- Nedavne aktivnosti (isti podaci kao "Aktivnosti osoblja") ----------

export function ActivityPreview({
  activity,
  title = "Nedavne aktivnosti",
  description = "Šta je osoblje uradilo u poslednjih 7 dana",
  empty = "Nema aktivnosti u poslednjih 7 dana",
  showAllLink = true,
}: {
  activity: StaffActivity[];
  title?: string;
  description?: string;
  empty?: string;
  /** Link na "Aktivnosti osoblja" (samo uprava ima tu stranicu) */
  showAllLink?: boolean;
}) {
  return (
    <Card>
      <CardHeader
        icon={<LuUserCheck />}
        title={title}
        description={description}
        actions={
          showAllLink && (
            <Link to={paths.activity} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
              Sve aktivnosti <LuArrowRight className="h-4 w-4" />
            </Link>
          )
        }
      />
      {activity.length === 0 ? (
        <EmptyState compact title={empty} />
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800" aria-label={title}>
          {activity.map((a) => {
            const kind = shownKind(a);
            const status = STATUS[a.status];
            return (
              <li key={`${a.kind}-${a.id}`} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500 dark:bg-white/[0.06] dark:text-gray-400">{kind.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-800 dark:text-gray-200">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{kind.label}</span>
                    {a.kind !== "note" && a.title && <> · <span className="font-medium">{a.title}</span></>}
                  </p>
                  {a.detail && <p className="line-clamp-1 text-xs text-gray-500 dark:text-gray-400">{a.detail}</p>}
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {fullName(a.by)}
                    {a.by && ` (${roleLabel(a.by.role)})`}
                    {a.patient && (
                      <>
                        {" · "}
                        <Link to={paths.patient(a.patient._id)} className="text-brand-600 hover:underline dark:text-brand-400">
                          {fullName(a.patient)}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <time className="text-xs text-gray-400" dateTime={a.at} title={new Date(a.at).toLocaleString("sr-Latn-RS")}>
                    {relativeTime(a.at)}
                  </time>
                  {status && (
                    <Badge size="sm" color={status.color}>
                      {status.label}
                    </Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ---------- Prečice ----------

/** Kratko objašnjenje šta se radi na stranici (putanja iz menija) */
const SHORTCUT_TEXT: Record<string, string> = {
  [paths.patients]: "Profili korisnika, specifikacije, nega i porodične zalihe",
  [paths.physio]: "Unos urađenih terapija i izveštaji fizioterapeuta",
  [paths.approvals]: "Unosi sestara i fizioterapeuta koji čekaju vaše odobrenje",
  [paths.activity]: "Ko je šta uradio: unosi, izmene i obračuni",
  [paths.calendar]: "Pregledi, termini i događaji doma",
  [paths.notifications]: "Specifikacije koje ističu, zalihe i uplate",
  [paths.reports]: "Lekarski izveštaji, vizite i nalozi za laboratoriju",
  [paths.social]: "Dosijei, obrasci i procene korisnika",
  [paths.laundry]: "Perionica veša, higijenski paketi i dodatne terapije",
  [paths.medicines]: "Stanje lekova doma, prijem i ispravke",
  [paths.articles]: "Stanje potrošnog materijala doma",
  [paths.reserve]: "Lekovi i materijal skinuti sa porodičnog stanja",
  [paths.kitchen]: "Izdavanje lekova i materijala kuhinji",
  [paths.combinations]: "Unapred složene grupe analiza",
  [paths.bundles]: "Unapred složene grupe stavki i analiza",
  [paths.catalog]: "Cenovnici: smeštaj, usluge, analize, fizikalna, nega",
  [paths.careLog]: "Urađena nega po danima i osoblju",
  [paths.users]: "Nalozi osoblja, uloge i pristup",
  [paths.settings]: "Kursna lista, podaci doma i sistem",
};

export function Shortcuts({ role, approvals = 0 }: { role?: string; approvals?: number }) {
  const items = NAVIGATION.flatMap((g) => g.items).filter((i) => i.to !== paths.home && i.roles.includes(role as Role));
  return (
    <Card className="h-full">
      <CardHeader icon={<LuZap />} title="Prečice" description="Sve što radite, na jedan klik" />
      <ul className="grid gap-2 p-3 sm:grid-cols-2" aria-label="Prečice">
        {items.map((i) => (
          <li key={`${i.label}-${i.to}`}>
            <Link
              to={i.to}
              className="group flex h-full items-start gap-3 rounded-lg border border-gray-100 p-3 transition hover:border-brand-200 hover:bg-brand-50/40 hover:shadow-theme-xs dark:border-gray-800 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/[0.06]"
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-base dark:bg-white/[0.06] ${i.tone}`}>{i.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-gray-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-300">
                  {i.label}
                  {i.badge === "approvals" && approvals > 0 && (
                    <Badge size="sm" color="warning">
                      {approvals}
                    </Badge>
                  )}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-gray-500 dark:text-gray-400">{SHORTCUT_TEXT[i.to] ?? ""}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
