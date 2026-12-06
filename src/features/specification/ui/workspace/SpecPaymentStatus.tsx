import { useState } from "react";
import { LuCircleCheck, LuClock, LuWallet } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { notify } from "@shared/lib/notify";
import { todayLabel } from "@features/specification/lib/specDocument";
import { formatRSD } from "@shared/lib/format";
import { useMarkSpecPayment, useSpecPayment } from "@features/specification/lib/share";

// Status uplate specifikacije (uprava): plaćeno karticom stiže samo (potvrda provajdera),
// uplatu prenosom uprava označi jednim klikom kad je vidi na izvodu.
export default function SpecPaymentStatus({ specId, totalRSD }: { specId: string; totalRSD: number }) {
  const { data } = useSpecPayment(specId);
  const mark = useMarkSpecPayment(specId);
  const [confirm, setConfirm] = useState<"paid" | "undo" | null>(null);
  if (!data) return null;

  const run = (paid: boolean) =>
    mark.mutate(paid ? { paid, amountRSD: totalRSD } : { paid }, {
      onSuccess: (r) => {
        notify.success(r.message);
        setConfirm(null);
      },
      onError: (err) => notify.error(err),
    });

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {data.status === "paid" ? (
        <>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2.5 py-1 font-medium text-success-700 dark:bg-success-500/15 dark:text-success-400">
            <LuCircleCheck className="h-4 w-4" />
            Plaćeno{data.paidAt ? ` ${todayLabel(new Date(data.paidAt))}` : ""} · {data.method === "card" ? "karticom" : "prenosom"}
          </span>
          {data.method === "transfer" && (
            <button type="button" onClick={() => setConfirm("undo")} className="text-xs text-gray-500 underline-offset-2 hover:underline">
              Poništi
            </button>
          )}
        </>
      ) : (
        <>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700 dark:bg-white/10 dark:text-gray-300">
            {data.status === "pending" ? <LuClock className="h-4 w-4" /> : <LuWallet className="h-4 w-4" />}
            {data.status === "pending" ? "Plaćanje karticom u toku" : "Nije plaćeno"}
          </span>
          <Button size="xs" variant="outline" onClick={() => setConfirm("paid")}>
            Označi kao plaćeno
          </Button>
        </>
      )}

      <ConfirmDialog
        open={confirm === "paid"}
        onClose={() => setConfirm(null)}
        onConfirm={() => run(true)}
        loading={mark.isPending}
        title="Uplata je primljena?"
        description={`Označite kad uplatu od ${formatRSD(totalRSD)} vidite na izvodu. Porodica će na stranici za pregled videti „Plaćeno”.`}
        confirmText="Označi kao plaćeno"
      />
      <ConfirmDialog
        open={confirm === "undo"}
        onClose={() => setConfirm(null)}
        onConfirm={() => run(false)}
        loading={mark.isPending}
        title="Poništiti uplatu?"
        description="Specifikacija će ponovo biti neplaćena (npr. ako je greškom označena)."
        confirmText="Poništi uplatu"
      />
    </div>
  );
}
