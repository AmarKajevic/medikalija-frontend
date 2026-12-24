import type { ReactNode } from "react";
import { LuChevronRight, LuCircleCheck, LuCircleDashed, LuCircleAlert, LuEye, LuLoaderCircle } from "react-icons/lu";
import type { SocialForm } from "@features/social/forms/catalog";
import type { FormStatus } from "@features/social/forms/status";

export interface ChecklistRow {
  form: SocialForm;
  status: FormStatus;
  /** Zamena za kratko stanje (npr. "piše se u dosijeu") — red tada ne ulazi u brojanje */
  note?: string;
}

interface Props {
  title: string;
  icon?: ReactNode;
  rows: ChecklistRow[];
  /** Klik na obrazac ili na podatak koji fali (`key`): skok na tačno polje ili u dosije */
  onSelect?: (row: ChecklistRow, key?: string) => void;
  /** Pregled obrasca popunjenog trenutnim podacima (i pre čuvanja); bez njega nema dugmeta */
  onPreview?: (row: ChecklistRow) => void;
  /** Obrazac čiji se pregled upravo pravi */
  previewing?: string | null;
  /** Dodatni red iznad liste (npr. "izaberite ko podnosi zahtev") */
  notice?: ReactNode;
  footer?: ReactNode;
}

const counts = (rows: ChecklistRow[]) => {
  const active = rows.filter((r) => !r.note && !r.status.inactive);
  return { ready: active.filter((r) => r.status.tone === "success").length, total: active.length };
};

const shortTitle = (t: string) => t.replace(/\s+—\s+(korisnik|srodnik.*)$/i, "");

// Spisak obrazaca sa stanjem: zeleno = spreman, narandžasto = šta nedostaje. Naziv obrasca vodi na
// prvo polje koje fali, a svaki podatak iz "Nedostaje" na svoje polje — bez traženja po stranicama.
export default function FormChecklist({ title, icon, rows, onSelect, onPreview, previewing = null, notice, footer }: Props) {
  const { ready, total } = counts(rows);
  const percent = total ? Math.round((ready / total) * 100) : 0;
  return (
    <section aria-label={title} className="rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]">
      <header className="space-y-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <div className="flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white/90">
            {icon}
            {title}
          </h4>
          <span className={`text-xs font-semibold tabular-nums ${ready === total && total ? "text-success-600 dark:text-success-400" : "text-gray-500 dark:text-gray-400"}`}>
            {ready}/{total} spremno
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${title}: spremno ${ready} od ${total}`}>
          <div className={`h-full rounded-full transition-all ${ready === total && total ? "bg-success-500" : "bg-brand-500"}`} style={{ width: `${percent}%` }} />
        </div>
      </header>
      {notice}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.map((row) => {
          const { form, status, note } = row;
          const done = !note && status.tone === "success";
          const muted = !!note || status.inactive;
          const clickable = !!onSelect && !done && !muted;
          // Spreman obrazac (ili onaj koji se piše posle čuvanja): klik na naziv otvara pregled
          const previewable = !!onPreview && !clickable && !status.inactive;
          const keys = status.missingKeys ?? [];
          const icon = done ? (
            <LuCircleCheck className="h-4 w-4 text-success-500" />
          ) : muted ? (
            <LuCircleDashed className="h-4 w-4 text-gray-300 dark:text-gray-600" />
          ) : (
            <LuCircleAlert className="h-4 w-4 text-warning-500" />
          );
          const title = (
            <>
              <span className="mr-1 tabular-nums text-gray-400">{form.number}</span>
              {shortTitle(form.title)}
            </>
          );
          return (
            <li key={form.id} className="flex items-start gap-2.5 px-4 py-2">
              <span className="mt-0.5 shrink-0" aria-hidden>
                {icon}
              </span>
              <div className="min-w-0 flex-1">
                {clickable ? (
                  <button
                    type="button"
                    // Obrazac iz podataka → prvo polje koje fali; obrazac koji se piše → njegovo mesto (dosije)
                    onClick={() => onSelect!(row, form.source === "data" ? keys[0] : undefined)}
                    className="group flex w-full items-start justify-between gap-2 text-left text-[13px] font-medium leading-snug text-gray-800 hover:text-brand-700 focus:outline-hidden focus-visible:underline dark:text-white/85 dark:hover:text-brand-300"
                  >
                    <span>{title}</span>
                    <LuChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-gray-300 group-hover:text-brand-500" aria-hidden />
                  </button>
                ) : previewable ? (
                  <button
                    type="button"
                    onClick={() => onPreview!(row)}
                    className="text-left text-[13px] font-medium leading-snug text-gray-800 hover:text-brand-700 hover:underline focus:outline-hidden focus-visible:underline dark:text-white/85 dark:hover:text-brand-300"
                  >
                    {title}
                  </button>
                ) : (
                  <p className="text-[13px] font-medium leading-snug text-gray-800 dark:text-white/85">{title}</p>
                )}
                {status.missing.length > 0 && !muted ? (
                  // Svaki podatak koji fali vodi na svoje polje
                  <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs leading-snug text-warning-700 dark:text-warning-400">
                    <span>Nedostaje:</span>
                    {status.missing.map((label, i) =>
                      onSelect ? (
                        <button
                          key={label}
                          type="button"
                          onClick={() => onSelect(row, keys[i])}
                          className="rounded-md bg-warning-50 px-1.5 py-0.5 font-medium text-warning-800 ring-1 ring-inset ring-warning-200 hover:bg-warning-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-warning-400 dark:bg-warning-500/10 dark:text-warning-300 dark:ring-warning-500/30"
                        >
                          {label}
                        </button>
                      ) : (
                        <span key={label}>{label}{i < status.missing.length - 1 ? "," : ""}</span>
                      )
                    )}
                  </p>
                ) : (
                  <p className={`text-xs leading-snug ${done ? "text-success-700 dark:text-success-400" : muted ? "text-gray-400" : "text-warning-700 dark:text-warning-400"}`}>
                    {note ?? (done ? "spreman za Word" : status.label)}
                  </p>
                )}
              </div>
              {onPreview && !status.inactive && (
                <button
                  type="button"
                  onClick={() => onPreview(row)}
                  disabled={!!previewing}
                  aria-label={`Pregled obrasca: ${form.number}. ${shortTitle(form.title)}`}
                  title="Pregled obrasca sa unetim podacima"
                  className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-brand-50 hover:text-brand-600 disabled:opacity-50 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
                >
                  {previewing === form.id ? <LuLoaderCircle className="h-4 w-4 animate-spin" /> : <LuEye className="h-4 w-4" />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {footer && <div className="border-t border-gray-100 px-4 py-2.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">{footer}</div>}
    </section>
  );
}
