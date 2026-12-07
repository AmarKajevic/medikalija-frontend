import PageHeader from "@shared/ui/page/PageHeader";
import { Card, CardBody } from "@shared/ui/card/Card";
import EntryReview from "@features/nurse-entries/ui/EntryReview";
import SupplyReview from "@features/supplies/ui/SupplyReview";
import { useSupplyEntries } from "@features/supplies/model";

// Svi unosi koji čekaju odobrenje: perionica / higijenski paket od doma (socijalni radnik),
// unosi sestara i vanredna fizikalna terapija, po pacijentu.
export default function ApprovalsPage() {
  const supplies = useSupplyEntries({ status: "pending" });
  const hasSupplies = (supplies.data?.length ?? 0) > 0;
  return (
    <>
      <PageHeader
        title="Za odobrenje"
        description="Perionica veša i higijenski paketi od doma, unosi sestara i vanredna fizikalna terapija. Prihvaćeno ulazi u specifikaciju pacijenta (lekovi i potrošni materijal se skidaju sa stanja, prvo porodično). Odbijeno se ne naplaćuje i ne skida sa stanja."
      />
      <Card>
        <CardBody className="space-y-6">
          <SupplyReview />
          {hasSupplies ? (
            <section aria-labelledby="staff-review">
              <h2 id="staff-review" className="mb-2 text-base font-semibold text-gray-900 dark:text-white">
                Unosi osoblja
              </h2>
              <EntryReview emptyNote="Nema unosa osoblja koji čekaju." />
            </section>
          ) : (
            <EntryReview />
          )}
        </CardBody>
      </Card>
    </>
  );
}
