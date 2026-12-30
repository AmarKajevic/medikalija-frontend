import { useMemo, useState } from "react";
import { LuArchive, LuEllipsis, LuTrash2, LuUndo2 } from "react-icons/lu";
import PageHeader from "@shared/ui/page/PageHeader";
import DataTable, { Column } from "@shared/ui/data-table/DataTable";
import Badge from "@shared/ui/badge/Badge";
import Button from "@shared/ui/button/Button";
import ActionMenu from "@shared/ui/menu/ActionMenu";
import { Select } from "@shared/ui/form/controls";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { formatQty, formatRSD } from "@shared/lib/format";
import { usePatients } from "@features/patients/hooks/usePatients";
import { useReserve, type ReserveItem } from "@features/inventory/reserve";
import ReserveDialogs, { type ReserveAction } from "@features/inventory/ui/ReserveDialogs";

export default function ReservePage() {
  const { data: reserve = [], isLoading, isError, refetch } = useReserve();
  const { data: patientsData } = usePatients();
  const patientName = useMemo(() => {
    const map = new Map<string, string>();
    ((patientsData?.patients ?? []) as Array<{ _id: string; name: string; lastName: string }>).forEach((p) => map.set(p._id, `${p.name} ${p.lastName}`));
    return (id?: string) => (id ? map.get(id) ?? "Nepoznat pacijent" : "");
  }, [patientsData]);

  const [patientFilter, setPatientFilter] = useState("");
  const [action, setAction] = useState<ReserveAction>(null);

  const rows = reserve.filter((r) => r.amount > 0 && (!patientFilter || r.patient === patientFilter));
  const patientsInReserve = [...new Set(reserve.filter((r) => r.patient).map((r) => r.patient!))];

  const columns: Column<ReserveItem>[] = [
    {
      id: "name",
      header: "Stavka",
      sortValue: (r) => r.name,
      cell: (r) => (
        <span className="font-medium text-gray-900 dark:text-white">
          {r.name}
          {r.kind === "article" && <span className="ml-2 text-xs font-normal text-gray-500">potrošni materijal</span>}
        </span>
      ),
    },
    { id: "amount", header: "Količina", align: "right", sortValue: (r) => r.amount, cell: (r) => <span className="tabular-nums">{formatQty(r.amount)} kom.</span> },
    {
      id: "source",
      header: "Poreklo",
      sortValue: (r) => r.source,
      cell: (r) =>
        r.source === "family" ? (
          <span className="flex flex-wrap items-center gap-2">
            <Badge size="sm" color="primary">Porodica</Badge>
            <span className="text-gray-500 dark:text-gray-400">{patientName(r.patient)}</span>
          </span>
        ) : (
          <Badge size="sm" color="light">Dom</Badge>
        ),
    },
    { id: "price", header: "Cena / kom.", align: "right", hideBelow: "md", cell: (r) => (r.pricePerUnit ? formatRSD(r.pricePerUnit) : "—") },
    { id: "date", header: "Dodato", hideBelow: "lg", sortValue: (r) => r.createdAt, cell: (r) => new Date(r.createdAt).toLocaleDateString("sr-Latn-RS") },
    {
      id: "actions",
      header: <span className="sr-only">Akcije</span>,
      align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="xs"
            startIcon={<LuUndo2 className="h-3.5 w-3.5" />}
            onClick={() => setAction({ type: "return", item: r })}
          >
            Vrati
          </Button>
          <ActionMenu
            trigger={({ toggle }) => (
              <button type="button" onClick={toggle} aria-label={`Akcije za ${r.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0072B2]/10 text-[#005A8C] hover:bg-[#0072B2]/20 dark:bg-[#0072B2]/20 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/30">
                <LuEllipsis className="h-4 w-4" />
              </button>
            )}
            items={[{ label: "Otpiši iz rezerve", icon: <LuTrash2 />, danger: true, onClick: () => setAction({ type: "delete", item: r }) }]}
          />
        </div>
      ),
    },
  ];

  const close = () => setAction(null);

  return (
    <>
      <PageHeader
        title="Rezerva lekova"
        description="Lekovi i potrošni materijal skinuti sa stanja (npr. posle otpusta ili isteka terapije) koji se mogu vratiti pacijentu ili domu."
      />

      {isError ? (
        <ErrorState message="Rezerva nije učitana." onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={isLoading}
          getRowId={(r) => r._id}
          searchText={(r) => `${r.name} ${patientName(r.patient)}`}
          searchPlaceholder="Pretraži lek ili pacijenta..."
          toolbar={
            patientsInReserve.length > 0 && (
              <div className="w-56">
                <Select aria-label="Filter po pacijentu" value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)}>
                  <option value="">Svi pacijenti</option>
                  {patientsInReserve.map((id) => (
                    <option key={id} value={id}>{patientName(id)}</option>
                  ))}
                </Select>
              </div>
            )
          }
          empty={{ icon: <LuArchive />, title: "Rezerva je prazna", description: "Lekovi se u rezervu prebacuju sa porodičnih zaliha pacijenta." }}
        />
      )}

      <ReserveDialogs action={action} onClose={close} patientName={patientName} />
    </>
  );
}
