import { useEffect, useState } from "react";
import Button from "@shared/ui/button/Button";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import Field from "@shared/ui/form/Field";
import { Input, Select } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { formatQty } from "@shared/lib/format";
import { useDeleteReserve, useReturnFromReserve, type ReserveItem } from "@features/inventory/reserve";

export type ReserveAction = { type: "return" | "delete"; item: ReserveItem } | null;

const num = (v: string) => Number(v.replace(",", ".")) || 0;

// "Vrati iz rezerve" (pacijentu ili na stanje doma) i "Otpiši" — isto na stranici rezerve i na profilu
export default function ReserveDialogs({ action, onClose, patientName }: { action: ReserveAction; onClose: () => void; patientName: (id?: string) => string }) {
  const returnItem = useReturnFromReserve();
  const deleteItem = useDeleteReserve();
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState<"home" | "family">("home");
  const item = action?.item;

  useEffect(() => {
    if (action?.type !== "return") return;
    setAmount(String(action.item.amount));
    setDestination(action.item.source === "family" ? "family" : "home");
  }, [action]);

  return (
    <>
      <Dialog
        open={action?.type === "return"}
        onClose={onClose}
        size="sm"
        title={`Vrati iz rezerve: ${item?.name}`}
        description={`U rezervi: ${formatQty(item?.amount)} kom.`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={onClose}>
              Otkaži
            </Button>
            <Button
              size="sm"
              loading={returnItem.isPending}
              disabled={num(amount) <= 0 || num(amount) > (item?.amount ?? 0)}
              onClick={() =>
                item &&
                returnItem.mutate(
                  { reserveId: item._id, amount: num(amount), destination },
                  {
                    onSuccess: () => {
                      notify.success("Vraćeno iz rezerve.");
                      onClose();
                    },
                    onError: (e) => notify.error(e),
                  }
                )
              }
            >
              Vrati
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Kome se vraća" htmlFor="reserve-dest">
            <Select id="reserve-dest" value={destination} onChange={(e) => setDestination(e.target.value as "home" | "family")}>
              <option value="home">Na stanje doma</option>
              {item?.patient && <option value="family">Pacijentu ({patientName(item.patient)})</option>}
            </Select>
          </Field>
          <Field label="Količina" htmlFor="reserve-amount">
            <Input id="reserve-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} trailing="kom." />
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={action?.type === "delete"}
        onClose={onClose}
        loading={deleteItem.isPending}
        onConfirm={() =>
          item &&
          deleteItem.mutate(item._id, {
            onSuccess: () => {
              notify.success("Otpisano iz rezerve.");
              onClose();
            },
            onError: (e) => notify.error(e),
          })
        }
        title={`Otpisati „${item?.name}“ iz rezerve?`}
        description="Količina se trajno uklanja (npr. istekao rok). Ne vraća se ni domu ni pacijentu."
        confirmText="Otpiši"
      />
    </>
  );
}
