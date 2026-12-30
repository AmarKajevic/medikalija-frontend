import { Link } from "react-router";
import { LuCalendarDays, LuTriangleAlert, LuUsers } from "react-icons/lu";
import { Card, CardHeader } from "@shared/ui/card/Card";
import EmptyState from "@shared/ui/feedback/EmptyState";
import Badge from "@shared/ui/badge/Badge";
import Avatar from "@shared/ui/avatar/Avatar";
import { formatQty, roleLabel } from "@shared/lib/format";
import { paths } from "@app/paths";
import { LowStockMedicine, UpcomingEvent } from "@features/dashboard/types";
import { eventColorClass } from "@features/calendar/colors";
import { parseKey, timeKey } from "@features/calendar/model";


// Događaji su celodnevni i čuvaju se kao UTC ponoć — prikazuje se samo datum, u UTC-u
// "uto 10. nov · 09:30"; celodnevni nemaju vreme (datum je "YYYY-MM-DD", bez zone)
const formatEventDate = (e: UpcomingEvent) => {
  const d = e.allDay ? parseKey(e.start) : new Date(e.start);
  const day = d.toLocaleDateString("sr-Latn-RS", { weekday: "short", day: "numeric", month: "short" });
  return e.allDay ? `${day} · ceo dan` : `${day} · ${timeKey(d)}`;
};

export function UpcomingEvents({ events }: { events: UpcomingEvent[] }) {
  return (
    <Card>
      <CardHeader
        title="Narednih 7 dana"
        description={events.length > 5 ? `Prvih 5 od ${events.length} termina` : undefined}
        icon={<LuCalendarDays />}
        actions={
          <Link to={paths.calendar} className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
            Kalendar
          </Link>
        }
      />
      {events.length === 0 ? (
        <EmptyState compact title="Nema zakazanih događaja" />
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {events.slice(0, 5).map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-5 py-3">
              <span className={`h-2 w-2 shrink-0 rounded-full ${eventColorClass(e.calendar)}`} />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-200">{e.title}</span>
              <time className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{formatEventDate(e)}</time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function LowStockList({ medicines }: { medicines: LowStockMedicine[] }) {
  return (
    <Card>
      <CardHeader
        title="Niske zalihe lekova"
        icon={<LuTriangleAlert />}
        actions={
          <Link to={paths.medicines} className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
            Svi lekovi
          </Link>
        }
      />
      {medicines.length === 0 ? (
        <EmptyState compact title="Sve zalihe su u redu" />
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {medicines.map((m) => (
            <li key={m._id}>
              <Link to={paths.medicine(m._id)} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-gray-50 dark:hover:bg-white/[0.03]">
                <span className="truncate text-sm text-gray-800 dark:text-gray-200">{m.name}</span>
                <Badge size="sm" color={m.quantity <= 0 ? "error" : "warning"}>
                  {m.quantity <= 0 ? "Nema na stanju" : `${formatQty(m.quantity)} kom.`}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function StaffOverview({ staff }: { staff: { role: string; count: number }[] }) {
  const total = staff.reduce((s, r) => s + r.count, 0);
  return (
    <Card>
      <CardHeader
        title="Osoblje"
        description={`${total} aktivnih naloga`}
        icon={<LuUsers />}
        actions={
          <Link to={paths.users} className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
            Sve osoblje
          </Link>
        }
      />
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {staff.map((r) => (
          <li key={r.role} className="flex items-center gap-3 px-5 py-2.5">
            <Avatar name={roleLabel(r.role)} size="xs" />
            <span className="flex-1 text-sm text-gray-700 dark:text-gray-300">{roleLabel(r.role)}</span>
            <span className="text-sm font-medium tabular-nums text-gray-900 dark:text-white">{r.count}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
