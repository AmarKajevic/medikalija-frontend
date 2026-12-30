import { ReactNode } from "react";
import { LuBell, LuCalendarDays, LuFlaskConical, LuLayers, LuNotebookPen, LuPackage, LuPill, LuReceipt, LuStethoscope } from "react-icons/lu";
import { AppNotification, relativeTime } from "../hooks";

const TYPE: Record<string, { icon: ReactNode; tone: string }> = {
  specification: { icon: <LuReceipt />, tone: "bg-brand-500" },
  medicine: { icon: <LuPill />, tone: "bg-error-500" },
  article: { icon: <LuPackage />, tone: "bg-orange-500" },
  analysis: { icon: <LuFlaskConical />, tone: "bg-violet-500" },
  combination: { icon: <LuLayers />, tone: "bg-fuchsia-500" },
  diagnosis: { icon: <LuStethoscope />, tone: "bg-rose-500" },
  note: { icon: <LuNotebookPen />, tone: "bg-teal-500" },
  calendar: { icon: <LuCalendarDays />, tone: "bg-blue-light-500" },
};

const metaOf = (type: string) => TYPE[type] ?? { icon: <LuBell />, tone: "bg-gray-500" };


// Jedno obaveštenje: ikonica vrste, tekst, vreme (plavo dok je nepročitano) i plava tačka.
// Klik označava kao pročitano i otvara ono na šta se odnosi.
export default function NotificationItem({ n, onOpen, compact = false }: { n: AppNotification; onOpen: (n: AppNotification) => void; compact?: boolean }) {
  const meta = metaOf(n.type);
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      aria-label={`${n.isRead ? "" : "Nepročitano: "}${n.message}`}
      className={`flex w-full items-start gap-3 rounded-lg text-left transition hover:bg-gray-100 dark:hover:bg-white/[0.05] ${compact ? "px-3 py-2.5" : "px-4 py-3"} ${
        n.isRead ? "" : "bg-brand-50/60 dark:bg-brand-500/[0.08]"
      }`}
    >
      <span className={`flex shrink-0 items-center justify-center rounded-full text-white ${meta.tone} ${compact ? "h-10 w-10 text-base" : "h-11 w-11 text-lg"}`}>{meta.icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm leading-snug ${n.isRead ? "text-gray-600 dark:text-gray-400" : "font-medium text-gray-900 dark:text-white"}`}>{n.message}</span>
        <span className={`mt-1 block text-xs ${n.isRead ? "text-gray-400" : "font-semibold text-brand-600 dark:text-brand-400"}`}>
          <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString("sr-Latn-RS")}>
            {relativeTime(n.createdAt)}
          </time>
        </span>
      </span>
      {!n.isRead && <span className="mt-4 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-500" aria-hidden />}
    </button>
  );
}
