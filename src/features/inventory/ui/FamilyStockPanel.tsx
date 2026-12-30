import { FormEvent, useEffect, useId, useState } from "react";
import { LuArchive, LuEllipsis, LuInfo, LuPackageOpen, LuPencil, LuTrash2, LuUndo2 } from "react-icons/lu";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Tabs from "@shared/ui/tabs/Tabs";
import Field from "@shared/ui/form/Field";
import { Input } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import ActionMenu from "@shared/ui/menu/ActionMenu";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import StockCombobox from "@shared/ui/combobox/StockCombobox";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { notify } from "@shared/lib/notify";
import { formatQty } from "@shared/lib/format";
import { useMedicineOptions } from "@features/medicine/hooks/useMedicineOptions";
import { useArticleOptions } from "@features/articles/ui/useArticleOptions";
import { useGetPatientStockArticles } from "@features/articles/hooks/useGetPatientStockArticles";
import { useMedicines } from "@features/medicine/hooks/useMedicines";
import { useGetArticles } from "@features/articles/hooks/useGetArticles";
import { InventoryKind } from "@features/inventory/model";
import {
  FamilyMedicineRow,
  useAddFamilyStock,
  useFamilyMedicines,
  useMoveArticleToReserve,
  useMoveToReserve,
  useRemoveFamilyArticle,
  useRemoveFamilyMedicine,
  useSetFamilyArticle,
  useSetFamilyMedicine,
} from "@features/inventory/familyStock";
import { useReserve } from "@features/inventory/reserve";
import ReserveDialogs, { type ReserveAction } from "@features/inventory/ui/ReserveDialogs";

// Porodične zalihe jednog korisnika: unos (šta je porodica donela), trenutno stanje i — za upravu —
// njegovi lekovi u rezervi. Isto na stranici "Porodične zalihe" i u kartici "Zalihe" na profilu.

const num = (v: string) => Number(v.replace(",", ".")) || 0;
type CatalogItem = { _id: string; name: string; unitsPerPackage?: number };

export function AddFamilyStockForm({ patientId, onAdded }: { patientId: string; /** Posle uspešnog unosa (npr. zatvaranje prozora) */ onAdded?: () => void }) {
  const id = useId();
  const [kind, setKind] = useState<InventoryKind>("medicine");
  const [itemId, setItemId] = useState("");
  const [packages, setPackages] = useState("");
  const [units, setUnits] = useState("");
  const add = useAddFamilyStock();

  const medicineOptions = useMedicineOptions(patientId);
  const articleOptions = useArticleOptions(patientId);
  const { options, isLoading } = kind === "medicine" ? medicineOptions : articleOptions;
  const medicines = (useMedicines().data ?? []) as CatalogItem[];
  const articles = (useGetArticles().data ?? []) as CatalogItem[];
  const catalogItem = (kind === "medicine" ? medicines : articles).find((i) => i._id === itemId);
  const upp = catalogItem?.unitsPerPackage ?? 0;
  const total = num(packages) * upp + num(units);

  useEffect(() => {
    setItemId("");
    setPackages("");
    setUnits("");
  }, [kind, patientId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!catalogItem) return notify.error("Izaberite stavku iz šifarnika.");
    if (total <= 0) return notify.error("Unesite količinu.");
    add.mutate(
      { kind, patientId, name: catalogItem.name, unitsPerPackage: upp || undefined, packages: upp > 0 ? num(packages) : 0, units: num(units) },
      {
        onSuccess: () => {
          notify.success(`${catalogItem.name}: dodato ${formatQty(total)} kom. na porodično stanje.`);
          setItemId("");
          setPackages("");
          setUnits("");
          onAdded?.();
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Tabs variant="pills" value={kind} onChange={setKind} items={[{ value: "medicine", label: "Lek" }, { value: "article", label: "Potrošni materijal" }]} />
      <Field label={kind === "medicine" ? "Lek" : "Potrošni materijal"} htmlFor={`${id}-item`} hint="Stavka mora postojati u šifarniku doma.">
        <StockCombobox id={`${id}-item`} value={itemId} onChange={setItemId} options={options} loading={isLoading} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pakovanja" htmlFor={`${id}-p`} hint={upp > 0 ? `po ${upp} kom.` : itemId ? "Nema definisano pakovanje" : undefined}>
          <Input id={`${id}-p`} inputMode="numeric" value={packages} onChange={(e) => setPackages(e.target.value)} disabled={upp <= 0} placeholder="0" />
        </Field>
        <Field label="Pojedinačno" htmlFor={`${id}-u`}>
          <Input id={`${id}-u`} inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="0" trailing="kom." />
        </Field>
      </div>
      <p className="flex gap-2 rounded-xl bg-gray-50 p-3 text-xs text-gray-600 dark:bg-white/[0.03] dark:text-gray-400">
        <LuInfo className="mt-0.5 h-4 w-4 shrink-0" />
        Porodično stanje se troši pre stanja doma i ne naplaćuje se u specifikaciji.
      </p>
      <Button type="submit" className="w-full" loading={add.isPending} disabled={!itemId || total <= 0}>
        Dodaj {total > 0 ? `${formatQty(total)} kom.` : ""}
      </Button>
    </form>
  );
}

export function FamilyMedicinesList({ patientId, manager }: { patientId: string; manager: boolean }) {
  const { data = [], isLoading } = useFamilyMedicines(patientId);
  const move = useMoveToReserve();
  const setQty = useSetFamilyMedicine();
  const remove = useRemoveFamilyMedicine();
  const [action, setAction] = useState<{ type: "reserve" | "edit" | "remove"; row: FamilyMedicineRow } | null>(null);
  const [amount, setAmount] = useState("");

  const open = (type: "reserve" | "edit" | "remove", row: FamilyMedicineRow) => {
    setAmount(type === "edit" ? String(row.quantity) : "");
    setAction({ type, row });
  };
  const close = () => setAction(null);
  const done = (msg: string) => ({ onSuccess: () => { notify.success(msg); close(); }, onError: (e: unknown) => notify.error(e) });

  if (isLoading) return <Skeleton className="h-32" />;
  if (data.length === 0) return <EmptyState compact icon={<LuPackageOpen />} title="Nema porodičnih lekova" />;

  return (
    <>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {data.map((r) => (
          <li key={r._id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 break-words text-sm font-medium text-gray-900 dark:text-white">{r.medicine?.name}</span>
            <span className="text-sm tabular-nums text-gray-700 dark:text-gray-300">{formatQty(r.quantity)} kom.</span>
            {manager && <RowActions name={r.medicine?.name ?? ""} onReserve={() => open("reserve", r)} onEdit={() => open("edit", r)} onRemove={() => open("remove", r)} />}
          </li>
        ))}
      </ul>

      <Dialog
        open={action?.type === "reserve" || action?.type === "edit"}
        onClose={close}
        size="sm"
        title={action?.type === "reserve" ? `Prebaci u rezervu: ${action.row.medicine?.name}` : `Ispravka stanja: ${action?.row.medicine?.name}`}
        description={action?.type === "reserve" ? `Dostupno ${formatQty(action.row.quantity)} kom. Rezerva se može kasnije vratiti pacijentu ili domu.` : "Unesite tačnu količinu posle provere."}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={close}>Otkaži</Button>
            <Button
              size="sm"
              loading={move.isPending || setQty.isPending}
              disabled={action?.type === "reserve" ? num(amount) <= 0 || num(amount) > (action?.row.quantity ?? 0) : amount === ""}
              onClick={() =>
                action &&
                (action.type === "reserve"
                  ? move.mutate({ id: action.row._id, amount: num(amount), patientId }, done("Prebačeno u rezervu."))
                  : setQty.mutate({ id: action.row._id, quantity: num(amount), patientId }, done("Količina je ispravljena.")))
              }
            >
              {action?.type === "reserve" ? "Prebaci" : "Sačuvaj"}
            </Button>
          </>
        }
      >
        <Field label="Količina" htmlFor="family-amount">
          <Input id="family-amount" autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} trailing="kom." />
        </Field>
      </Dialog>

      <ConfirmDialog
        open={action?.type === "remove"}
        onClose={close}
        loading={remove.isPending}
        onConfirm={() => action && remove.mutate({ id: action.row._id, patientId }, done("Uklonjeno sa porodičnog stanja."))}
        title={`Ukloniti „${action?.row.medicine?.name}“ sa porodičnog stanja?`}
        description="Količina se briše, ne prebacuje se u rezervu niti na stanje doma."
        confirmText="Ukloni"
      />
    </>
  );
}

/** Akcije jedne stavke porodičnog stanja (uprava): u rezervu, izmeni količinu, obriši */
function RowActions({ name, onReserve, onEdit, onRemove }: { name: string; onReserve: () => void; onEdit: () => void; onRemove: () => void }) {
  return (
    <div className="flex gap-1">
      <Button variant="ghost" size="xs" startIcon={<LuArchive className="h-3.5 w-3.5" />} onClick={onReserve} aria-label={`U rezervu: ${name}`}>
        U rezervu
      </Button>
      <Button variant="ghost" size="xs" startIcon={<LuPencil className="h-3.5 w-3.5" />} onClick={onEdit} aria-label={`Izmeni količinu: ${name}`}>
        Izmeni
      </Button>
      <Button variant="dangerSoft" size="xs" startIcon={<LuTrash2 className="h-3.5 w-3.5" />} onClick={onRemove} aria-label={`Obriši: ${name}`}>
        Obriši
      </Button>
    </div>
  );
}

type ArticleRow = { _id: string; name: string; familyQuantity: number };

export function FamilyArticlesList({ patientId, manager = false }: { patientId: string; manager?: boolean }) {
  const { data = [], isLoading } = useGetPatientStockArticles(patientId);
  const move = useMoveArticleToReserve();
  const setQty = useSetFamilyArticle();
  const remove = useRemoveFamilyArticle();
  const [action, setAction] = useState<{ type: "reserve" | "edit" | "remove"; row: ArticleRow } | null>(null);
  const [amount, setAmount] = useState("");
  const rows = (data as ArticleRow[]).filter((r) => r.familyQuantity > 0);

  const open = (type: "reserve" | "edit" | "remove", row: ArticleRow) => {
    setAmount(type === "edit" ? String(row.familyQuantity) : "");
    setAction({ type, row });
  };
  const close = () => setAction(null);
  const done = (msg: string) => ({ onSuccess: () => { notify.success(msg); close(); }, onError: (e: unknown) => notify.error(e) });

  if (isLoading) return <Skeleton className="h-32" />;
  if (rows.length === 0) return <EmptyState compact icon={<LuPackageOpen />} title="Nema porodičnog potrošnog materijala" />;
  return (
    <>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.map((r) => (
          <li key={r._id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 break-words text-sm font-medium text-gray-900 dark:text-white">{r.name}</span>
            <span className="text-sm tabular-nums text-gray-700 dark:text-gray-300">{formatQty(r.familyQuantity)} kom.</span>
            {manager && <RowActions name={r.name} onReserve={() => open("reserve", r)} onEdit={() => open("edit", r)} onRemove={() => open("remove", r)} />}
          </li>
        ))}
      </ul>

      <Dialog
        open={action?.type === "reserve" || action?.type === "edit"}
        onClose={close}
        size="sm"
        title={action?.type === "reserve" ? `Prebaci u rezervu: ${action.row.name}` : `Ispravka stanja: ${action?.row.name}`}
        description={action?.type === "reserve" ? `Dostupno ${formatQty(action.row.familyQuantity)} kom. Rezerva se može kasnije vratiti korisniku ili domu.` : "Unesite tačnu količinu posle provere."}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={close}>Otkaži</Button>
            <Button
              size="sm"
              loading={move.isPending || setQty.isPending}
              disabled={action?.type === "reserve" ? num(amount) <= 0 || num(amount) > (action?.row.familyQuantity ?? 0) : amount === ""}
              onClick={() =>
                action &&
                (action.type === "reserve"
                  ? move.mutate({ articleId: action.row._id, amount: num(amount), patientId }, done("Prebačeno u rezervu."))
                  : setQty.mutate({ articleId: action.row._id, quantity: num(amount), patientId }, done("Količina je ispravljena.")))
              }
            >
              {action?.type === "reserve" ? "Prebaci" : "Sačuvaj"}
            </Button>
          </>
        }
      >
        <Field label="Količina" htmlFor="family-article-amount">
          <Input id="family-article-amount" autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} trailing="kom." />
        </Field>
      </Dialog>

      <ConfirmDialog
        open={action?.type === "remove"}
        onClose={close}
        loading={remove.isPending}
        onConfirm={() => action && remove.mutate({ articleId: action.row._id, patientId }, done("Uklonjeno sa porodičnog stanja."))}
        title={`Ukloniti „${action?.row.name}“ sa porodičnog stanja?`}
        description="Količina se briše, ne prebacuje se u rezervu niti na stanje doma."
        confirmText="Ukloni"
      />
    </>
  );
}

// Lekovi ovog korisnika u rezervi (npr. skinuti posle otpusta): vrati mu ih, na stanje doma ili otpiši
export function PatientReserveList({ patientId, patientName }: { patientId: string; patientName: string }) {
  const { data = [], isLoading } = useReserve();
  const [action, setAction] = useState<ReserveAction>(null);
  const rows = data.filter((r) => r.patient === patientId && r.amount > 0);
  if (isLoading) return <Skeleton className="h-20" />;
  if (rows.length === 0) return <EmptyState compact icon={<LuArchive />} title="Ništa nije u rezervi" description="Lekovi i potrošni materijal sa porodičnog stanja prebacuju se dugmetom „U rezervu”." />;
  return (
    <>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.map((r) => (
          <li key={r._id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 break-words text-sm font-medium text-gray-900 dark:text-white">{r.name}
              {r.kind === "article" && <span className="ml-2 text-xs font-normal text-gray-500">potrošni materijal</span>}
            </span>
            <span className="text-sm tabular-nums text-gray-700 dark:text-gray-300">{formatQty(r.amount)} kom.</span>
            <div className="flex gap-1">
              <Button variant="ghost" size="xs" startIcon={<LuUndo2 className="h-3.5 w-3.5" />} onClick={() => setAction({ type: "return", item: r })}>
                Vrati
              </Button>
              <ActionMenu
                trigger={({ toggle }) => (
                  <button type="button" onClick={toggle} aria-label={`Akcije za ${r.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                    <LuEllipsis className="h-4 w-4" />
                  </button>
                )}
                items={[{ label: "Otpiši iz rezerve", icon: <LuTrash2 />, danger: true, onClick: () => setAction({ type: "delete", item: r }) }]}
              />
            </div>
          </li>
        ))}
      </ul>
      <ReserveDialogs action={action} onClose={() => setAction(null)} patientName={() => patientName} />
    </>
  );
}

interface PanelProps {
  patientId: string;
  patientName: string;
  /** Uprava: ispravka i uklanjanje sa stanja, rezerva */
  manager: boolean;
  /** Novi unos (otpuštenom korisniku se više ne dodaje) */
  canAdd?: boolean;
}

export default function FamilyStockPanel({ patientId, patientName, manager, canAdd = true }: PanelProps) {
  const [tab, setTab] = useState<InventoryKind>("medicine");
  const reserve = useReserve(manager);
  const inReserve = manager ? (reserve.data ?? []).filter((r) => r.patient === patientId && r.amount > 0).length : 0;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(320px,400px)_1fr]">
      <Card>
        <CardHeader title="Novi unos" description="Šta je porodica donela?" />
        <CardBody>
          {canAdd ? (
            <AddFamilyStockForm patientId={patientId} />
          ) : (
            <EmptyState compact title="Korisnik je otpušten" description="Novi unosi više nisu mogući. Preostale lekove prebacite u rezervu." />
          )}
        </CardBody>
      </Card>
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader title="Trenutno porodično stanje" description="Troši se pre stanja doma i ne naplaćuje se." />
          <CardBody>
            <Tabs className="mb-2" value={tab} onChange={setTab} items={[{ value: "medicine", label: "Lekovi" }, { value: "article", label: "Potrošni materijal" }]} />
            {tab === "medicine" ? <FamilyMedicinesList patientId={patientId} manager={manager} /> : <FamilyArticlesList patientId={patientId} manager={manager} />}
          </CardBody>
        </Card>
        {manager && (
          <Card>
            <CardHeader
              icon={<LuArchive />}
              title={
                <span className="flex items-center gap-2">
                  U rezervi
                  {inReserve > 0 && <Badge size="sm" color="primary">{inReserve}</Badge>}
                </span>
              }
              description="Lekovi i potrošni materijal ovog korisnika skinuti sa stanja. Mogu mu se vratiti ili preći na stanje doma."
            />
            <CardBody>
              <PatientReserveList patientId={patientId} patientName={patientName} />
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
