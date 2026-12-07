import { Select } from "@shared/ui/form/controls";
import { SCALE_GROUPS, SCALE_POINTS, scaleSummary, ScaleScore, SUPPORT_LEVELS, type ScaleItem } from "@features/social/dossier";

interface Props {
  value: Record<string, ScaleScore>;
  onChange: (next: Record<string, ScaleScore>) => void;
  readOnly?: boolean;
}

const roman = (n: number) => ["", "I", "II", "III", "IV"][n] ?? "";
const levelText = (n: number) => (n ? `${roman(n)} stepen` : "—");

// Skala za procenu intenziteta podrške (obrazac 11), kao u metodologiji: 1 = ne može samostalno,
// 4 = potpuno samostalno. Uz svaki broj piše šta on znači za tu stavku. Zbir oblasti daje stepen
// oblasti (tabela 8.7), a dominantni stepen podrške je najniži stepen među oblastima.
export default function SupportScaleTable({ value, onChange, readOnly = false }: Props) {
  const summary = scaleSummary(value);
  const level = SUPPORT_LEVELS.find((l) => l.value === summary.level);
  const set = (key: string, col: keyof ScaleScore, raw: string) => {
    const row = { now: value[key]?.now ?? null, expected: value[key]?.expected ?? null, [col]: raw ? Number(raw) : null };
    onChange({ ...value, [key]: row });
  };

  const cell = (item: ScaleItem, col: keyof ScaleScore, title: string, aria: string) => {
    const chosen = value[item.key]?.[col] ?? null;
    return (
      <div className="min-w-0 space-y-1">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{title}</span>
        <Select aria-label={`${item.label}: ${aria}`} value={chosen ? String(chosen) : ""} onChange={(e) => set(item.key, col, e.target.value)} disabled={readOnly} className="h-10 w-full py-1 text-sm">
          <option value="">— izaberite —</option>
          {item.levels.map((text, i) => (
            <option key={i} value={i + 1}>
              {i + 1} — {text}
            </option>
          ))}
        </Select>
        {chosen ? <p className="text-xs leading-snug text-gray-600 dark:text-gray-400">{item.levels[chosen - 1]}</p> : null}
      </div>
    );
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white/90">Skala za procenu intenziteta podrške</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {SCALE_POINTS.map((p) => `${p.value} = ${p.label}`).join(" · ")}. Uz svaki broj u listi piše šta znači za tu stavku.
        </p>
      </div>

      {SCALE_GROUPS.map((g) => {
        const sums = summary.groups.find((x) => x.key === g.key)!;
        return (
          <div key={g.key} className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
            <div className="flex flex-wrap items-baseline justify-between gap-2 bg-gray-50 px-3 py-2 dark:bg-white/[0.03]">
              <h5 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">{g.label}</h5>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Zbir <strong className="tabular-nums text-gray-800 dark:text-gray-200">{sums.now || "—"}</strong>
                {" · "}
                <strong className="text-gray-800 dark:text-gray-200">{sums.levelNow ? levelText(sums.levelNow) : `ocenjeno ${sums.rated}/${sums.of}`}</strong>
              </span>
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {g.items.map((item, i) => (
                <li key={item.key} className="grid gap-3 px-3 py-3 sm:grid-cols-[minmax(0,12rem)_1fr_1fr]">
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    {i + 1}. {item.label}
                  </span>
                  {cell(item, "now", "Stanje na prijemu (TS)", "stanje na prijemu")}
                  {cell(item, "expected", "Očekivani ishod", "očekivani ishod")}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <div className="space-y-2 rounded-xl bg-brand-50 px-4 py-3 text-sm dark:bg-brand-500/10" aria-live="polite">
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {summary.groups.map((g) => (
            <span key={g.key} className="text-gray-600 dark:text-gray-300">
              {g.label}: <strong className="tabular-nums text-gray-900 dark:text-white">{g.now || "—"}</strong> → {levelText(g.levelNow)}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-brand-100 pt-2 dark:border-brand-500/20">
          <span>
            Ukupno: <strong className="tabular-nums">{summary.totalNow || "—"}</strong>
            <span className="text-gray-500"> (ocenjeno {summary.rated}/{summary.of})</span>
          </span>
          {(summary.plus > 0 || summary.minus > 0) && (
            <span className="text-gray-600 dark:text-gray-300">
              Napredak R+ <strong>{summary.plus}</strong> · nazadovanje R- <strong>{summary.minus}</strong>
            </span>
          )}
          <span>
            Stepen podrške: <strong>{summary.level ? levelText(summary.level) : "—"}</strong>
            {level ? <span className="text-gray-500"> · {level.hint}</span> : <span className="text-gray-500"> · određuje se kad su ocenjene sve stavke (najniži stepen među oblastima)</span>}
          </span>
        </div>
      </div>
    </section>
  );
}
