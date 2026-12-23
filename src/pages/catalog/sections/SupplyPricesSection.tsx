import SectionHeader from "@shared/ui/page/SectionHeader";
import { SUPPLY_KIND, type SupplyKind } from "@features/supplies/model";
import SupplyOptionsCard from "@features/supplies/ui/SupplyOptionsCard";

// Cenovnik usluge (perionica veša, higijenski paket): paketi koje dom nudi i njihove cene.
// Korisniku se usluga dodaje na njegovom profilu ili na stranici "Dodatne usluge".
function SupplyPricesSection({ kind }: { kind: SupplyKind }) {
  return (
    <>
      <SectionHeader
        title={SUPPLY_KIND[kind].title}
        description="Paketi koje dom nudi i njihove cene. Cena se naplaćuje u specifikaciji samo kad je usluga od doma; nova cena važi za nove unose."
      />
      <div className="max-w-2xl">
        <SupplyOptionsCard kind={kind} />
      </div>
    </>
  );
}

export const LaundryPricesSection = () => <SupplyPricesSection kind="laundry" />;
export const HygienePricesSection = () => <SupplyPricesSection kind="hygiene" />;
