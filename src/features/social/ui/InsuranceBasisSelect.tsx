import SearchSelect, { type SearchOption } from "@shared/ui/combobox/SearchSelect";
import { INSURANCE_BASES, insuranceBasisText } from "@features/social/insuranceBasis";

const OPTIONS: SearchOption[] = INSURANCE_BASES.map((b) => ({ value: insuranceBasisText(b), label: insuranceBasisText(b) }));

/** Osnov zdravstvenog osiguranja: šifra iz liste (prva 401 — korisnik penzije), kuca se šifra ili reč; može i drugi tekst */
export default function InsuranceBasisSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  // Ranije ukucan tekst koji nije iz liste ostaje izabran
  const options = value && !OPTIONS.some((o) => o.value === value) ? [{ value, label: value }, ...OPTIONS] : OPTIONS;
  return (
    <SearchSelect
      id={id}
      value={value}
      options={options}
      emptyLabel="Nije uneto — kucajte šifru ili izaberite"
      placeholder="npr. 401 ili penzija"
      allowCustom="upiši kako je ukucano"
      onChange={onChange}
    />
  );
}
