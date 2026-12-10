import { useEffect, useRef, useState } from "react";
import { LuPencil, LuReceipt, LuTrash2 } from "react-icons/lu";
import { amountLabel, CATEGORY_META, CATEGORY_ORDER, categoryOf, type CategoryKey } from "@features/specification/lib/items";
import { Specification, SpecificationItem } from "@features/specification/types/types";
import { useDeleteSpecificationItem } from "@features/specification/hooks/useDeleteSpecificationItem";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import EditItemDialog from "./EditItemDialog";
import { withoutExtraTag } from "@features/physio/name";
import OverflowText from "@shared/ui/tooltip/OverflowTooltip";
import { formatRSD } from "@shared/lib/format";

const deleteHint = (item: SpecificationItem) => {
  const tracked = (item.entries?.length ?? 0) > 0;
  if (item.category === "extra" || item.category === "care") return "Trošak će biti uklonjen iz specifikacije.";
  if (!tracked) return "Ovo je starija stavka: uklanja se samo trošak, stanje na lageru se NE vraća automatski.";
  if (item.category === "combination") return "Trošak i zapis o urađenim analizama biće uklonjeni.";
  if (item.category === "bundle") return "Cela kombinacija biće uklonjena, a lekovi i materijal vraćeni na stanje (doma i porodično).";
  return "Trošak će biti uklonjen, a količina vraćena na stanje (doma i porodično).";
};

interface Props {
  specification: Specification;
  patientId: string;
  /** Zatvorena specifikacija: bez izmene i brisanja */
  readOnly?: boolean;
  /** Iznad liste već postoji smeštaj ili dug, pa je poruka o praznoj listi kratka */
  compactEmpty?: boolean;
  /** Samo ove kategorije (npr. fizikalna terapija u posebnom bloku); bez naslova grupa i bez poruke o praznoj listi */
  only?: CategoryKey[];
  /** Ove kategorije se ne prikazuju (prikazane su u posebnom bloku) */
  exclude?: CategoryKey[];
}

// Upravo dodate ili promenjene stavke (po id-ju i količini) — kratko se ističu i dovode u vidno polje
function useJustChanged(items: SpecificationItem[]) {
  const seen = useRef<Map<string, number> | null>(null);
  const [changed, setChanged] = useState<Set<string>>(new Set());

  useEffect(() => {
    const now = new Map(items.map((i) => [i._id, Number(i.amount ?? 1)]));
    const before = seen.current;
    seen.current = now;
    if (!before) return; // prvo učitavanje nije "dodavanje"
    const fresh = [...now].filter(([id, amount]) => before.get(id) !== amount).map(([id]) => id);
    if (fresh.length === 0) return;
    setChanged(new Set(fresh));
    document.getElementById(`spec-item-${fresh[0]}`)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    const t = setTimeout(() => setChanged(new Set()), 2500);
    return () => clearTimeout(t);
  }, [items]);

  return changed;
}

export default function SpecificationItems({ specification: spec, patientId, readOnly = false, compactEmpty = false, only, exclude = [] }: Props) {
  const remove = useDeleteSpecificationItem(patientId);
  const [pending, setPending] = useState<SpecificationItem | null>(null);
  const [editing, setEditing] = useState<SpecificationItem | null>(null);
  const justChanged = useJustChanged(spec.items);

  const shown = spec.items.filter((i) => (only ? only.includes(categoryOf(i)) : !exclude.includes(categoryOf(i))));
  const shownTotal = shown.reduce((s, i) => s + (Number(i.price) || 0), 0);
  const groups = CATEGORY_ORDER.map((key) => {
    const items = shown.filter((i) => categoryOf(i) === key);
    return { key, items, subtotal: items.reduce((s, i) => s + (Number(i.price) || 0), 0) };
  }).filter((g) => g.items.length > 0);

  const confirmDelete = () => {
    if (!pending) return;
    remove.mutate(
      { specId: spec._id, itemId: pending._id },
      {
        onSuccess: (res) => {
          (res.fullyReverted ? notify.success : notify.info)(res.message);
          setPending(null);
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  if (only && shown.length === 0) return null;
  if (shown.length === 0) {
    return (
      <EmptyState
        compact={compactEmpty}
        icon={<LuReceipt />}
        title={compactEmpty ? "Još nema lekova, potrošnog materijala ni troškova" : "Specifikacija je prazna"}
        description="Dodajte lekove, potrošni materijal, analize ili dodatne troškove iz panela sa leve strane."
      />
    );
  }

  return (
    <>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {groups.map((g) => {
          const meta = g.key === "other" ? { label: "Ostalo", icon: <LuReceipt /> } : CATEGORY_META[g.key];
          return (
            <section key={g.key} className="py-3 first:pt-0">
              {!only && (
              <header className="mb-1 flex items-center justify-between px-1">
                <h4 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  <span className="text-sm">{meta.icon}</span>
                  {meta.label}
                  <span className="font-normal normal-case tracking-normal text-gray-400">({g.items.length})</span>
                </h4>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{formatRSD(g.subtotal)}</span>
              </header>
              )}

              <ul>
                {g.items.map((item) => (
                  <li
                    key={item._id}
                    id={`spec-item-${item._id}`}
                    data-just-added={justChanged.has(item._id) || undefined}
                    className={`group flex items-center gap-3 rounded-lg px-1 py-2 transition-colors duration-700 ${
                      justChanged.has(item._id) ? "bg-success-50 ring-1 ring-success-200 dark:bg-success-500/10 dark:ring-success-500/30" : "hover:bg-gray-50 dark:hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {/* Dugi nazivi (isti početak, razlika na kraju): do 2 reda, pun naziv u oblačiću */}
                      <OverflowText as="p" lines={2} text={withoutExtraTag(item.name)} className="text-base text-gray-800 dark:text-white/90" />
                      {item.category === "combination" && item.analyses?.length ? (
                        <OverflowText as="p" text={item.analyses.map((a) => a.name).join(", ")} className="text-xs text-gray-500 dark:text-gray-400" />
                      ) : null}
                      {item.category === "bundle" && item.analyses?.length ? (
                        <OverflowText as="p" lines={2} text={item.analyses.map((a) => a.name).join(" + ")} className="text-sm text-gray-500 dark:text-gray-400" />
                      ) : null}
                    </div>
                    {readOnly || item.category === "bundle" ? (
                      <span className="w-24 shrink-0 whitespace-nowrap text-right text-base tabular-nums text-gray-500 dark:text-gray-400">× {amountLabel(item)}</span>
                    ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      title="Izmeni količinu"
                      className="w-24 shrink-0 whitespace-nowrap rounded-md px-1 py-0.5 text-right text-base tabular-nums text-gray-500 underline decoration-dotted underline-offset-4 transition hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white"
                    >
                      × {amountLabel(item)}
                    </button>
                    )}
                    <span className="w-32 shrink-0 text-right text-base font-medium tabular-nums text-gray-800 dark:text-white/90">
                      {formatRSD(item.price)}
                    </span>
                    {!readOnly && (
                    <>
                    {item.category === "bundle" ? (
                      <span className="h-8 w-8 shrink-0" aria-hidden />
                    ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      aria-label={`Izmeni ${item.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:bg-white/5"
                    >
                      <LuPencil className="h-4 w-4" />
                    </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPending(item)}
                      aria-label={`Ukloni ${item.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-error-50 hover:text-error-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:bg-error-500/10"
                    >
                      <LuTrash2 className="h-4 w-4" />
                    </button>
                    </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3 dark:bg-white/[0.03]">
        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">{only ? "Ukupno" : "Ukupno za period"}</span>
        <span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">{formatRSD(only || exclude.length ? shownTotal : spec.totalPrice)}</span>
      </div>

      <EditItemDialog specId={spec._id} patientId={patientId} item={editing} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={!!pending}
        onClose={() => setPending(null)}
        onConfirm={confirmDelete}
        loading={remove.isPending}
        title={`Ukloniti „${pending?.name}“?`}
        description={pending && deleteHint(pending)}
        confirmText="Ukloni stavku"
      />
    </>
  );
}
