import { Link } from "react-router";
import { LuArrowRight } from "react-icons/lu";
import { NurseIcon } from "@features/help/HelpMascot";

export interface NextAction {
  /** "Procena — Ilić Mira" */
  title: string;
  /** "kasni 3 dana" / "prijem: ugovor" */
  detail: string;
  /** Kuda vodi (dosije) — ili `onClick` kad se otvara prozor (upis u list praćenja) */
  to?: string;
  onClick?: () => void;
  urgent: boolean;
}

// Jedan red na vrhu početne: šta je sledeće najvažnije. Klik otvara tačno taj obrazac.
export default function NextStepCard({ next, loading }: { next: NextAction | null; loading: boolean }) {
  if (loading) return null;
  if (!next) {
    return (
      <p className="flex items-center gap-3 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
        <NurseIcon size={28} /> Sve je urađeno — nema otvorenih koraka.
      </p>
    );
  }
  const className = `group flex w-full text-left items-center gap-3 rounded-xl border px-4 py-3 transition hover:shadow-theme-md focus:outline-hidden focus-visible:ring-3 focus-visible:ring-brand-500/20 ${
        next.urgent ? "border-error-200 bg-error-50 dark:border-error-500/30 dark:bg-error-500/10" : "border-brand-200 bg-brand-50 dark:border-brand-500/30 dark:bg-brand-500/10"
      }`;
  const content = (
    <>
      <NurseIcon size={28} />
      <span className="min-w-0 flex-1">
        <span className={`block text-xs font-semibold ${next.urgent ? "text-error-700 dark:text-error-400" : "text-brand-700 dark:text-brand-300"}`}>Sledeći korak · {next.detail}</span>
        <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white/90">{next.title}</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-gray-800 shadow-theme-xs ring-1 ring-gray-200 group-hover:ring-brand-300 dark:bg-gray-900 dark:text-white/90 dark:ring-gray-700">
        {next.onClick ? "Upiši" : "Otvori"} <LuArrowRight className="h-4 w-4" />
      </span>
    </>
  );
  return next.onClick ? (
    <button type="button" onClick={next.onClick} className={className}>
      {content}
    </button>
  ) : (
    <Link to={next.to ?? "/"} className={className}>
      {content}
    </Link>
  );
}
