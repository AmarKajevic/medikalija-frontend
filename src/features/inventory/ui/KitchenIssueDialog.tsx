import { useEffect, useId, useMemo, useState } from "react";
import { LuInfo } from "react-icons/lu";
import Dialog from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Input, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import Tabs from "@shared/ui/tabs/Tabs";
import StockCombobox, { type StockOption } from "@shared/ui/combobox/StockCombobox";
import { notify } from "@shared/lib/notify";
import { formatQty, formatRSD } from "@shared/lib/format";
import { todayIso } from "@shared/lib/dateText";
import { INVENTORY, useInventoryList, type InventoryKind } from "@features/inventory/model";
import { useIssueToKitchen } from "@features/inventory/kitchen";

const num = (v: string) => Number(v.replace(",", ".")) || 0;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Unapred izabrana stavka (npr. iz liste lekova → "Izdaj kuhinji") */
export type KitchenPreset = { kind: InventoryKind; itemId?: string };

// Izdavanje leka ili potrošnog materijala kuhinji: skida se sa stanja doma, ne naplaćuje se nikome
export default function KitchenIssueDialog({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: KitchenPreset | null }) {
  const id = useId();
  const [kind, setKind] = useState<InventoryKind>("article");
  const [itemId, setItemId] = useState("");
  const [packages, setPackages] = useState("");
  const [units, setUnits] = useState("");
  const [date, setDate] = useState(todayIso);
  const [note, setNote] = useState("");
  const issue = useIssueToKitchen();
  const list = useInventoryList(INVENTORY[kind]);

  // Prazan obrazac pri svakom otvaranju (zavisi samo od vrednosti, ne od novog objekta preset)
  const presetKind = preset?.kind ?? "article";
  const presetItem = preset?.itemId ?? "";
  useEffect(() => {
    if (!open) return;
    setKind(presetKind);
    setItemId(presetItem);
    setPackages("");
    setUnits("");
    setDate(todayIso());
    setNote("");
  }, [open, presetKind, presetItem]);

  const options: StockOption[] = useMemo(
    () => (list.data ?? []).map((i) => ({ value: i._id, label: i.name, home: i.quantity, family: 0, price: i.price, form: i.form })),
    [list.data]
  );
  const item = list.data?.find((i) => i._id === itemId);
  const upp = item?.unitsPerPackage ?? 0;
  const amount = round4(num(packages) * upp + num(units));
  const tooMuch = !!item && amount > item.quantity + 1e-6;
  const future = date > todayIso();

  const submit = () =>
    issue.mutate(
      { kind, itemId, amount, date, note: note.trim() },
      {
        onSuccess: () => {
          notify.success(`Izdato kuhinji: ${item?.name} — ${formatQty(amount)} kom.`);
          onClose();
        },
        onError: (e) => notify.error(e, "Izdavanje nije sačuvano."),
      }
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title="Izdaj kuhinji"
      description="Skida se sa stanja doma; ne naplaćuje se nijednom korisniku."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Otkaži
          </Button>
          <Button size="sm" loading={issue.isPending} disabled={!item || amount <= 0 || tooMuch || !date || future} onClick={submit}>
            Izdaj
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Tabs
          variant="pills"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setItemId("");
          }}
          items={[
            { value: "article", label: "Potrošni materijal" },
            { value: "medicine", label: "Lekovi" },
          ]}
        />
        <Field label={kind === "medicine" ? "Lek" : "Potrošni materijal"} htmlFor={`${id}-item`}>
          <StockCombobox id={`${id}-item`} value={itemId} onChange={setItemId} options={options} loading={list.isLoading} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pakovanja" htmlFor={`${id}-p`} hint={upp > 0 ? `po ${upp} kom.` : itemId ? "Nema definisano pakovanje" : undefined}>
            <Input id={`${id}-p`} inputMode="numeric" value={packages} onChange={(e) => setPackages(e.target.value)} disabled={upp <= 0} placeholder="0" />
          </Field>
          <Field label="Pojedinačno" htmlFor={`${id}-u`} error={tooMuch ? `Na stanju doma ima ${formatQty(item?.quantity)} kom.` : undefined}>
            <Input id={`${id}-u`} inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="0" trailing="kom." invalid={tooMuch} />
          </Field>
        </div>
        <Field label="Datum" htmlFor={`${id}-d`} error={future ? "Datum ne može biti u budućnosti." : undefined}>
          <DateInput id={`${id}-d`} value={date} onChange={setDate} fromYear={2020} invalid={future} />
        </Field>
        <Field label="Napomena (nije obavezno)" htmlFor={`${id}-n`}>
          <Textarea id={`${id}-n`} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="npr. za podelu obroka" />
        </Field>
        {item && amount > 0 && !tooMuch && (
          <p className="flex gap-2 rounded-xl bg-gray-50 p-3 text-sm text-gray-600 dark:bg-white/[0.03] dark:text-gray-400">
            <LuInfo className="mt-0.5 h-4 w-4 shrink-0" />
            Ukupno {formatQty(amount)} kom. (vrednost {formatRSD(amount * item.price)}). Na stanju ostaje {formatQty(round4(item.quantity - amount))} kom.
          </p>
        )}
      </div>
    </Dialog>
  );
}
