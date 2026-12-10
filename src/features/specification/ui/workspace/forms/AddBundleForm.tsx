import { useId, useState } from "react";
import { Link } from "react-router";
import { LuBoxes, LuPlus, LuSearch } from "react-icons/lu";
import { paths } from "@app/paths";
import { useAuth } from "@app/providers/AuthContext";
import { Input } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { notify } from "@shared/lib/notify";
import { formatRSD } from "@shared/lib/format";
import { matchesSearch } from "@shared/lib/search";
import { bundleTotal, useBundleChoices, useBundles, useChargeBundle } from "@features/bundles/model";

// Kombinacija stavki u specifikaciju: upisuje se kao jedna stavka „A + B + C” (lekovi i materijal prvo sa
// porodičnog stanja). Ako nečega nema dovoljno, ništa se ne dodaje i piše šta nedostaje.
export default function AddBundleForm({ patientId, specificationId }: { patientId: string; specificationId?: string }) {
  const searchId = useId();
  const { user } = useAuth();
  const { data: bundles = [], isLoading } = useBundles();
  const { data: choices } = useBundleChoices();
  const charge = useChargeBundle(patientId);
  const [query, setQuery] = useState("");
  const list = bundles.filter((b) => !query.trim() || matchesSearch(`${b.name} ${b.note} ${b.items.map((i) => i.name).join(" ")}`, query.trim()));

  const add = (id: string) =>
    charge.mutate(
      { id, specificationId },
      {
        onSuccess: (r) => (r.partial ? notify.error(r.message) : notify.success(r.message)),
        onError: (err) => notify.error(err),
      }
    );

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  }
  if (bundles.length === 0) {
    return (
      <EmptyState
        compact
        title="Još nema kombinacija"
        description="Kombinacije (npr. lekovi + materijal + usluga) pravi admin na stranici Kombinacije stavki."
        action={
          user?.role === "admin" ? (
            <Link to={paths.bundles} className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
              Napravi kombinaciju
            </Link>
          ) : undefined
        }
      />
    );
  }

  const q = query.trim();
  return (
    <div className="space-y-3">
      <Input id={searchId} aria-label="Pretraži kombinacije" leading={<LuSearch className="h-4 w-4" />} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pretraži po nazivu, leku ili materijalu..." />
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {q ? `Pronađeno ${list.length} od ${bundles.length}. ` : ""}Kombinacija se upisuje kao jedna stavka (A + B + C). Lekovi i materijal se prvo uzimaju sa porodičnog stanja korisnika.
      </p>
      {list.length === 0 ? (
        <p className="rounded-lg bg-gray-50 px-3 py-4 text-center text-sm text-gray-500 dark:bg-white/5">Nema kombinacija za „{q}”.</p>
      ) : (
        <ul aria-label="Kombinacije" className="max-h-[26rem] space-y-2 overflow-y-auto pr-1">
          {list.map((b) => {
            const total = bundleTotal(b.items, choices);
            return (
              <li key={b._id} className="rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                    <LuBoxes />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{b.name}</p>
                      {total !== null && <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">{formatRSD(total)}</span>}
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400">{b.items.map((i) => (i.amount === 1 ? i.name : `${i.name} × ${String(i.amount).replace(".", ",")}`)).join(" + ")}</p>
                  </div>
                </div>
                <Button size="sm" className="mt-2 w-full" startIcon={<LuPlus className="h-4 w-4" />} loading={charge.isPending && charge.variables?.id === b._id} disabled={charge.isPending} onClick={() => add(b._id)}>
                  Dodaj u specifikaciju
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
