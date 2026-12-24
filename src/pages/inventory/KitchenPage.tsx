import { useState } from "react";
import { LuChefHat, LuEllipsis, LuPlus, LuUndo2 } from "react-icons/lu";
import PageHeader from "@shared/ui/page/PageHeader";
import DataTable, { Column } from "@shared/ui/data-table/DataTable";
import Badge from "@shared/ui/badge/Badge";
import Button from "@shared/ui/button/Button";
import ActionMenu from "@shared/ui/menu/ActionMenu";
import StatCard from "@shared/ui/StatCard";
import Field from "@shared/ui/form/Field";
import DateInput from "@shared/ui/form/DateInput";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { formatQty, formatRSD } from "@shared/lib/format";
import { formatDay } from "@shared/lib/calendarDay";
import { todayIso } from "@shared/lib/dateText";
import { useCancelKitchenIssue, useKitchenIssues, type KitchenIssue } from "@features/inventory/kitchen";
import KitchenIssueDialog from "@features/inventory/ui/KitchenIssueDialog";

const monthStart = () => `${todayIso().slice(0, 8)}01`;
const value = (i: KitchenIssue) => i.amount * (i.unitPrice || 0);

// Kuhinja uzima lekove i potrošni materijal sa stanja doma; ovde se izdaje i vidi šta je uzeto
export default function KitchenPage() {
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayIso);
  const { data = [], isLoading, isError, refetch } = useKitchenIssues({ from, to });
  const cancel = useCancelKitchenIssue();
  const [issuing, setIssuing] = useState(false);
  const [toCancel, setToCancel] = useState<KitchenIssue | null>(null);

  const total = data.reduce((s, i) => s + value(i), 0);
  const columns: Column<KitchenIssue>[] = [
    { id: "date", header: "Datum", sortValue: (i) => i.date, cell: (i) => <span className="tabular-nums">{formatDay(i.date)}</span> },
    {
      id: "name",
      header: "Stavka",
      sortValue: (i) => i.name,
      cell: (i) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-gray-900 dark:text-white">{i.name}</span>
            <Badge size="sm" color={i.kind === "medicine" ? "primary" : "light"}>{i.kind === "medicine" ? "Lek" : "Potrošni materijal"}</Badge>
          </div>
          {i.note && <p className="text-xs text-gray-500 dark:text-gray-400">{i.note}</p>}
        </div>
      ),
    },
    { id: "amount", header: "Količina", align: "right", sortValue: (i) => i.amount, cell: (i) => <span className="tabular-nums">{formatQty(i.amount)} kom.</span> },
    { id: "value", header: "Vrednost", align: "right", hideBelow: "sm", sortValue: value, cell: (i) => <span className="tabular-nums">{formatRSD(value(i))}</span> },
    {
      id: "by",
      header: "Izdao/la",
      hideBelow: "md",
      cell: (i) => <span className="text-gray-500 dark:text-gray-400">{[i.createdBy?.name, i.createdBy?.lastName].filter(Boolean).join(" ") || "—"}</span>,
    },
    {
      id: "actions",
      header: <span className="sr-only">Akcije</span>,
      align: "right",
      cell: (i) => (
        <ActionMenu
          trigger={({ toggle }) => (
            <button type="button" onClick={toggle} aria-label={`Akcije za ${i.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 dark:bg-[#0072B2]/20 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/30">
              <LuEllipsis className="h-4 w-4" />
            </button>
          )}
          items={[{ label: "Poništi (vrati na stanje)", icon: <LuUndo2 />, danger: true, onClick: () => setToCancel(i) }]}
        />
      ),
    },
  ];

  const confirmCancel = () =>
    toCancel &&
    cancel.mutate(toCancel, {
      onSuccess: (res) => {
        notify.success(res.message);
        setToCancel(null);
      },
      onError: (e) => notify.error(e),
    });

  return (
    <>
      <PageHeader
        title="Kuhinja"
        description="Lekovi i potrošni materijal koje kuhinja uzima sa stanja doma. Odmah se skidaju sa stanja i ne naplaćuju se korisnicima."
        actions={
          <Button size="sm" startIcon={<LuPlus className="h-4 w-4" />} onClick={() => setIssuing(true)}>
            Izdaj kuhinji
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Izdato u izabranom periodu" value={`${data.length} ${data.length === 1 ? "stavka" : "stavki"}`} loading={isLoading} />
        <StatCard label="Vrednost izdatog" value={formatRSD(total)} loading={isLoading} />
      </div>

      {isError ? (
        <ErrorState message="Spisak nije učitan." onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={data}
          loading={isLoading}
          getRowId={(i) => i._id}
          searchText={(i) => `${i.name} ${i.note ?? ""}`}
          searchPlaceholder="Pretraži stavku ili napomenu..."
          initialSort={{ id: "date", dir: "desc" }}
          toolbar={
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Od" htmlFor="kitchen-from">
                <DateInput id="kitchen-from" value={from} onChange={setFrom} fromYear={2020} max={to} />
              </Field>
              <Field label="Do" htmlFor="kitchen-to">
                <DateInput id="kitchen-to" value={to} onChange={setTo} fromYear={2020} min={from} />
              </Field>
            </div>
          }
          empty={{
            icon: <LuChefHat />,
            title: "U ovom periodu kuhinji ništa nije izdato",
            action: (
              <Button size="sm" startIcon={<LuPlus className="h-4 w-4" />} onClick={() => setIssuing(true)}>
                Izdaj kuhinji
              </Button>
            ),
          }}
        />
      )}

      <KitchenIssueDialog open={issuing} onClose={() => setIssuing(false)} />
      <ConfirmDialog
        open={!!toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={confirmCancel}
        loading={cancel.isPending}
        title={`Poništiti izdavanje „${toCancel?.name ?? ""}“?`}
        description={`${formatQty(toCancel?.amount)} kom. se vraća na stanje doma. Koristite kad je uneto greškom.`}
        confirmText="Poništi"
      />
    </>
  );
}
