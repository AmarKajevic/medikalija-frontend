import { useState } from "react";
import { Link } from "react-router";
import { LuCheck, LuX } from "react-icons/lu";
import { paths } from "@app/paths";
import Button from "@shared/ui/button/Button";
import Dialog from "@shared/ui/dialog/Dialog";
import Field from "@shared/ui/form/Field";
import { Input } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { formatRSD } from "@shared/lib/format";
import { SUPPLY_KIND, useReviewSupplyEntry, useSupplyEntries, type SupplyEntry } from "@features/supplies/model";

// Perionica veša / higijenski paket od doma koje je uneo socijalni radnik: uprava prihvata
// (ulazi u specifikaciju, poslednja stavka) ili odbija (ne naplaćuje se).
export default function SupplyReview() {
  const { data: entries = [] } = useSupplyEntries({ status: "pending" });
  const review = useReviewSupplyEntry();
  const [rejecting, setRejecting] = useState<SupplyEntry | null>(null);
  const [reason, setReason] = useState("");
  if (entries.length === 0) return null;

  const run = (entry: SupplyEntry, accept: boolean, why?: string) =>
    review.mutate(
      { entry, accept, reason: why },
      {
        onSuccess: (r) => {
          notify.success(r.message);
          setRejecting(null);
          setReason("");
        },
        onError: (err) => notify.error(err),
      }
    );

  return (
    <section aria-labelledby="supply-review">
      <h2 id="supply-review" className="mb-2 text-base font-semibold text-gray-900 dark:text-white">
        Perionica, higijenski paketi i dodatna fizikalna ({entries.length})
      </h2>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
        {entries.map((e) => (
          <li key={e._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-900 dark:text-white">
                {typeof e.patient === "object" ? (
                  <Link to={paths.patient(e.patient._id)} className="hover:underline">
                    {e.patient.name} {e.patient.lastName}
                  </Link>
                ) : (
                  "Korisnik"
                )}
                <span className="font-normal text-gray-500"> · {SUPPLY_KIND[e.kind].short}</span>
              </p>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {e.name}
                {e.amount !== 1 && ` × ${String(e.amount).replace(".", ",")}`} · <span className="tabular-nums">{formatRSD(e.unitPriceRSD * e.amount)}</span>
                {e.recurring ? " · svakog meseca dok se ne obustavi" : " · od doma"}
              </p>
              <p className="text-xs text-gray-500">
                {e.recurring ? `od ${formatDay(e.date)}` : formatDay(e.date)}
                {typeof e.createdBy === "object" && ` · uneo/la ${e.createdBy.name} ${e.createdBy.lastName}`}
                {e.note && ` · ${e.note}`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" startIcon={<LuX className="h-4 w-4" />} onClick={() => setRejecting(e)}>
                Odbij
              </Button>
              <Button size="sm" startIcon={<LuCheck className="h-4 w-4" />} loading={review.isPending && review.variables?.entry._id === e._id} onClick={() => run(e, true)}>
                Prihvati
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Odbiti unos?"
        description="Ne naplaćuje se. Razlog vidi socijalni radnik."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Odustani
            </Button>
            <Button onClick={() => rejecting && run(rejecting, false, reason)} loading={review.isPending}>
              Odbij
            </Button>
          </>
        }
      >
        <Field label="Razlog (nije obavezno)" htmlFor="supply-reject">
          <Input id="supply-reject" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="npr. porodica donosi sama" />
        </Field>
      </Dialog>
    </section>
  );
}
