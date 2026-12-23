import { LuPackageOpen, LuPlus } from "react-icons/lu";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Button from "@shared/ui/button/Button";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { formatQty } from "@shared/lib/format";
import { useFamilyMedicines } from "@features/inventory/familyStock";
import { useGetPatientStockArticles } from "@features/articles/hooks/useGetPatientStockArticles";

const SHOWN = 5;

// Pregled porodičnih zaliha na profilu: šta je porodica donela i koliko je ostalo, sa brzim unosom
export default function FamilyStockSummary({ patientId, onAdd, onOpenAll }: { patientId: string; onAdd?: () => void; onOpenAll: () => void }) {
  const medicines = useFamilyMedicines(patientId);
  const articles = useGetPatientStockArticles(patientId);
  const rows = [
    ...(medicines.data ?? []).map((r) => ({ id: r._id, name: r.medicine?.name ?? "", qty: r.quantity, kind: "Lek" })),
    ...((articles.data ?? []) as Array<{ _id: string; name: string; familyQuantity: number }>)
      .filter((r) => r.familyQuantity > 0)
      .map((r) => ({ id: r._id, name: r.name, qty: r.familyQuantity, kind: "Materijal" })),
  ];
  const loading = medicines.isLoading || articles.isLoading;

  return (
    <Card>
      <CardHeader
        icon={<LuPackageOpen />}
        title="Porodične zalihe"
        description="Troše se prve i ne naplaćuju se."
        actions={
          onAdd && (
            <Button size="xs" startIcon={<LuPlus className="h-3.5 w-3.5" />} onClick={onAdd}>
              Dodaj
            </Button>
          )
        }
      />
      <CardBody>
        {loading ? (
          <Skeleton className="h-16" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Porodica još nije donela lekove ni materijal.</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {rows.slice(0, SHOWN).map((r) => (
              <li key={`${r.kind}-${r.id}`} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-gray-900 dark:text-white">{r.name}</span>
                <span className="text-xs text-gray-500">{r.kind}</span>
                <span className="tabular-nums text-gray-700 dark:text-gray-300">{formatQty(r.qty)} kom.</span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={onOpenAll} className="mt-3 text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
          {rows.length > SHOWN ? `Prikaži sve (${rows.length})` : "Otvori porodične zalihe"} →
        </button>
      </CardBody>
    </Card>
  );
}
