import { FormEvent, useId, useState } from "react";
import { LuCheck, LuPencil, LuPlus, LuTrash2, LuX } from "react-icons/lu";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Input } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { notify } from "@shared/lib/notify";
import { formatRSD } from "@shared/lib/format";
import { SUPPLY_KIND, useDeleteSupplyOption, useSaveSupplyOption, useSupplyOptions, type SupplyKind, type SupplyOption } from "@features/supplies/model";

// Ponuda doma za uslugu: naziv i cena (perionica, higijenski paket) ili samo naziv (dodatna fizikalna).
// Cene su u "Šabloni i cene"; varijante dodatne fizikalne (bez cene) na stranici "Dodatne usluge".
export default function SupplyOptionsCard({ kind }: { kind: SupplyKind }) {
  const id = useId();
  const { data: options = [], isLoading } = useSupplyOptions(kind, { all: true });
  const save = useSaveSupplyOption(kind);
  const remove = useDeleteSupplyOption(kind);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; price: string } | null>(null);
  const [deleting, setDeleting] = useState<SupplyOption | null>(null);

  const recordOnly = !!SUPPLY_KIND[kind].recordOnly;
  const parsePrice = (v: string) => Number(v.replace(/\./g, "").replace(",", "."));

  const add = (e: FormEvent) => {
    e.preventDefault();
    const p = recordOnly ? 0 : parsePrice(price);
    if (!name.trim()) return notify.error("Upišite naziv.");
    if (!recordOnly && (!(p >= 0) || price.trim() === "")) return notify.error("Upišite cenu (0 ako je besplatno).");
    save.mutate(
      { name: name.trim(), priceRSD: p },
      {
        onSuccess: () => {
          setName("");
          setPrice("");
          notify.success("Opcija je dodata.");
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <Card>
      <CardHeader
        title={recordOnly ? "Opcije" : "Opcije i cene"}
        description={recordOnly ? "Sami dodajte varijante (npr. jedna mesečno, dve nedeljno), pa ih birajte iz liste." : "Šta dom nudi. Cena se naplaćuje samo kad je od doma."}
      />
      <CardBody className="space-y-3">
        {isLoading ? null : options.length === 0 ? (
          <p className="text-sm text-gray-500">Još nema opcija. Dodajte prvu ispod.</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {options.map((o) =>
              editing?.id === o._id ? (
                <li key={o._id} className="flex flex-wrap items-center gap-2 py-2">
                  <Input aria-label="Naziv" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="min-w-[140px] flex-1" />
                  <Input aria-label="Cena (RSD)" inputMode="decimal" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} className="w-28" />
                  <Button
                    size="sm"
                    aria-label="Sačuvaj izmenu"
                    onClick={() =>
                      save.mutate({ id: o._id, name: editing.name.trim(), priceRSD: parsePrice(editing.price) }, { onSuccess: () => setEditing(null), onError: (err) => notify.error(err) })
                    }
                  >
                    <LuCheck className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Odustani" onClick={() => setEditing(null)}>
                    <LuX className="h-4 w-4" />
                  </Button>
                </li>
              ) : (
                <li key={o._id} className="flex items-center gap-2 py-2">
                  <span className={`min-w-0 flex-1 break-words text-sm ${o.active ? "text-gray-900 dark:text-white" : "text-gray-400 line-through"}`}>{o.name}</span>
                  {!recordOnly && <span className="text-sm tabular-nums text-gray-600 dark:text-gray-400">{formatRSD(o.priceRSD)}</span>}
                  <button type="button" aria-label={`Izmeni: ${o.name}`} onClick={() => setEditing({ id: o._id, name: o.name, price: String(o.priceRSD).replace(".", ",") })} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuPencil className="h-4 w-4" />
                  </button>
                  <button type="button" aria-label={`Obriši: ${o.name}`} onClick={() => setDeleting(o)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                </li>
              )
            )}
          </ul>
        )}
        <form onSubmit={add} className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
          <Field label="Nova opcija" htmlFor={`${id}-n`}>
            <Input id={`${id}-n`} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} placeholder={SUPPLY_KIND[kind].placeholder} />
          </Field>
          {!recordOnly && (
            <Field label="Cena (RSD)" htmlFor={`${id}-c`}>
              <Input id={`${id}-c`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" className="w-28" />
            </Field>
          )}
          <Button type="submit" variant="outline" startIcon={<LuPlus className="h-4 w-4" />} loading={save.isPending}>
            Dodaj
          </Button>
        </form>
      </CardBody>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting._id, {
            onSuccess: () => {
              setDeleting(null);
              notify.success("Opcija je obrisana.");
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={remove.isPending}
        title="Obrisati opciju?"
        description="Postojeći unosi i specifikacije zadržavaju naziv i cenu."
        confirmText="Obriši"
      />
    </Card>
  );
}
