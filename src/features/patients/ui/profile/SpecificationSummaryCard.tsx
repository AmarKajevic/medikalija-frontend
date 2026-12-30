import { useState } from "react";
import { LuArrowRight, LuReceipt } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import Tabs from "@shared/ui/tabs/Tabs";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { addCalendarDays, formatDay, SPEC_PERIOD_DAYS, toCalendarDay } from "@shared/lib/calendarDay";
import { formatRSD } from "@shared/lib/format";
import { Specification, SpecificationItem } from "@features/specification/types/types";
import { amountLabel, CATEGORY_META, CATEGORY_ORDER, categoryOf, itemDisplayName, type CategoryKey } from "@features/specification/lib/items";
import { periodProgress } from "@features/specification/lib/period";

interface Props {
  /** Aktivna specifikacija — ona koja se otvara dugmetom "Specifikacija" (period u kom se radi obračun) */
  specification: Specification | null | undefined;
  /** Poslednji vanstandardni period (ako je rađen) — prikazuje se na svojoj kartici */
  nonStandard?: Specification | null;
  isLoading: boolean;
  onOpen: () => void;
  onOpenNonStandard?: () => void;
}

type View = "active" | "nonstandard";

/** Stavke po kategorijama, istim redom kao u specifikaciji i na štampi */
function groupItems(items: SpecificationItem[]) {
  const groups = new Map<CategoryKey, SpecificationItem[]>();
  for (const item of items) {
    const key = categoryOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return CATEGORY_ORDER.filter((k) => groups.has(k)).map((key) => {
    const list = groups.get(key)!;
    return { key, items: list, total: list.reduce((s, i) => s + (Number(i.price) || 0), 0) };
  });
}

function ItemsList({ spec }: { spec: Specification }) {
  const groups = groupItems(spec.items);
  if (groups.length === 0) return <p className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400">Još ništa nije dodato u ovaj period.</p>;
  return (
    <div className="max-h-[420px] overflow-y-auto" aria-label="Stavke specifikacije">
      {groups.map((g) => (
        <section key={g.key} className="border-t border-gray-100 first:border-t-0 dark:border-gray-800">
          <header className="flex items-center justify-between gap-3 bg-gray-50/80 px-5 py-2 dark:bg-white/[0.02]">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
              <span className="text-gray-400 [&>svg]:h-4 [&>svg]:w-4">{g.key === "other" ? <LuReceipt /> : CATEGORY_META[g.key].icon}</span>
              {g.key === "other" ? "Ostalo" : CATEGORY_META[g.key].label} ({g.items.length})
            </h4>
            <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300">{formatRSD(g.total)}</span>
          </header>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {g.items.map((item) => (
              <li key={item._id} className="flex items-baseline gap-3 px-5 py-2 text-sm">
                <span className="min-w-0 flex-1 break-words text-gray-800 dark:text-white/90">{itemDisplayName(item)}</span>
                <span className="shrink-0 tabular-nums text-gray-500 dark:text-gray-400">× {amountLabel(item)}</span>
                <span className="w-28 shrink-0 text-right font-medium tabular-nums text-gray-900 dark:text-white">{formatRSD(Number(item.price) || 0)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Aktivna specifikacija na profilu: period, iznos i sve stavke po kategorijama (kao u specifikaciji).
// Ako je rađen vanstandardni period, vidi se na posebnoj kartici, sa svojim stavkama.
export default function SpecificationSummaryCard({ specification: spec, nonStandard: latestNonStandard, isLoading, onOpen, onOpenNonStandard }: Props) {
  const [view, setView] = useState<View>("active");
  // Stari vanstandardni period (završen više od 30 dana pre aktivnog) ne prikazuje se — on je u istoriji
  const nonStandard =
    latestNonStandard && (!spec || toCalendarDay(latestNonStandard.endDate) >= addCalendarDays(toCalendarDay(spec.startDate), -SPEC_PERIOD_DAYS))
      ? latestNonStandard
      : null;

  if (isLoading) return <Skeleton className="h-56" />;

  if (!spec && !nonStandard) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
        <EmptyState icon={<LuReceipt />} title="Nema aktivne specifikacije" description="Pacijent je otpušten. Ranije specifikacije su u istoriji." />
      </div>
    );
  }

  const shown = view === "nonstandard" && nonStandard ? nonStandard : (spec ?? nonStandard)!;
  const isNonStandard = shown === nonStandard && !!nonStandard && (view === "nonstandard" || !spec);
  const progress = isNonStandard ? null : periodProgress(shown);

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      {spec && nonStandard && (
        <div className="border-b border-gray-100 px-5 pt-3 dark:border-gray-800">
          <Tabs
            value={view}
            onChange={setView}
            items={[
              { value: "active", label: `Aktivna · ${formatDay(spec.startDate)} – ${formatDay(spec.endDate)}` },
              { value: "nonstandard", label: `Vanstandardna · ${formatDay(nonStandard.startDate)} – ${formatDay(nonStandard.endDate)}` },
            ]}
          />
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4 p-5">
        <div>
          <p className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            {isNonStandard ? "Vanstandardna specifikacija" : "Aktivna specifikacija"}
            {isNonStandard && (
              <Badge size="sm" color="warning">
                vanstandardni period
              </Badge>
            )}
          </p>
          <p className="mt-0.5 text-base font-semibold text-gray-900 dark:text-white/90">
            {formatDay(shown.startDate)} – {formatDay(shown.endDate)}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Ukupno · {shown.items.length} {shown.items.length === 1 ? "stavka" : shown.items.length >= 2 && shown.items.length <= 4 ? "stavke" : "stavki"}
          </p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{formatRSD(shown.totalPrice)}</p>
        </div>
      </div>

      {progress && (
        <div className="px-5 pb-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/[0.06]">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(progress.elapsed / progress.total) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
            Dan {progress.elapsed} od {progress.total}
            {progress.remaining > 0
              ? ` · još ${progress.remaining} ${progress.remaining === 1 ? "dan" : "dana"}`
              : ` · naredni period počinje ${formatDay(addCalendarDays(toCalendarDay(shown.endDate), 1))}`}
          </p>
        </div>
      )}

      <div className="border-t border-gray-100 dark:border-gray-800">
        <ItemsList spec={shown} />
      </div>

      <div className="flex justify-end border-t border-gray-100 px-5 py-3 dark:border-gray-800">
        {isNonStandard ? (
          onOpenNonStandard && (
            <Button variant="ghost" size="sm" onClick={onOpenNonStandard} endIcon={<LuArrowRight className="h-4 w-4" />}>
              Otvori vanstandardni period
            </Button>
          )
        ) : (
          <Button variant="ghost" size="sm" onClick={onOpen} endIcon={<LuArrowRight className="h-4 w-4" />}>
            Otvori specifikaciju
          </Button>
        )}
      </div>
    </div>
  );
}
