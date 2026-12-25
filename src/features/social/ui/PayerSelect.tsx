import SearchSelect, { type SearchOption } from "@shared/ui/combobox/SearchSelect";
import { notify } from "@shared/lib/notify";
import { payerLabel, useAddPayerOption, usePayerOptions } from "@features/social/dossier";

/** "Ko plaća smeštaj": kombinacije iz liste; nova opcija se ukuca i odmah čuva u listu doma */
export default function PayerSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { data: list = [], isLoading } = usePayerOptions();
  const add = useAddPayerOption();
  const current = payerLabel(value);
  const options: SearchOption[] = [...list, ...(current && !list.includes(current) ? [current] : [])].map((o) => ({ value: o, label: o }));
  // Opcije su izrazi usred rečenice obrasca ("…plaća svojom penzijom"), pa se ne pišu velikim slovom
  return (
    <div data-no-capitalize className="contents">
    <SearchSelect
      id={id}
      value={current}
      options={options}
      loading={isLoading}
      emptyLabel="Nije uneto — kucajte ili izaberite"
      placeholder="npr. svojom penzijom + porodica"
      allowCustom="nova opcija — čuva se u listu"
      onChange={(v) => {
        onChange(v);
        if (v && !list.some((o) => o.toLocaleLowerCase("sr") === v.toLocaleLowerCase("sr"))) {
          add.mutate(v, { onError: (err) => notify.error(err, "Opcija nije sačuvana u listu.") });
        }
      }}
    />
    </div>
  );
}
