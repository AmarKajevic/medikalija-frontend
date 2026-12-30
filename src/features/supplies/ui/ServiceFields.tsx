import { useId } from "react";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import { formatRSD } from "@shared/lib/format";
import { PROVIDERS, SUPPLY_KIND, useSupplyOptions, type SupplyKind } from "../model";
import type { ServiceDraft } from "../serviceDraft";

// Polja jedne dodatne usluge (perionica veša, higijenski paket ili dodatna fizikalna terapija).
// Koriste se u "Dodatnim uslugama" novog korisnika i u dodavanju usluge postojećem korisniku.
// Perionica i higijena: paket iz liste (stranica usluge), od koga je i da li se naplaćuje mesečno.
// Dodatna fizikalna: samo koliko puta nedeljno.

interface Props {
  kind: SupplyKind;
  value: ServiceDraft;
  onChange: (patch: Partial<ServiceDraft>) => void;
  /** Datum početka (postojeći korisnik); novi korisnik koristi datum prijema */
  showDate?: boolean;
}

export default function ServiceFields({ kind, value: d, onChange, showDate = true }: Props) {
  const id = useId();
  const physio = kind === "physio";
  const { data: options = [], isLoading } = useSupplyOptions(kind, { enabled: !physio });
  const price = options.find((o) => o._id === d.optionId)?.priceRSD;

  if (physio) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Koliko puta nedeljno" htmlFor={`${id}-w`} hint="Prazno = korisnik nema dodatne fizikalne terapije.">
          <Input id={`${id}-w`} inputMode="numeric" value={d.perWeek} maxLength={2} onChange={(e) => onChange({ perWeek: e.target.value.replace(/[^\d]/g, "") })} placeholder="npr. 2" trailing="puta nedeljno" />
        </Field>
        {showDate && (
          <Field label="Od datuma" htmlFor={`${id}-d`}>
            <DateInput id={`${id}-d`} value={d.date} onChange={(v) => onChange({ date: v })} />
          </Field>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Field
        label="Paket"
        htmlFor={`${id}-o`}
        hint={!isLoading && options.length === 0 ? `Još nema paketa — dodaju se na stranici „${SUPPLY_KIND[kind].title}”.` : "Prazno = korisnik ne koristi ovu uslugu."}
      >
        <Select id={`${id}-o`} value={d.optionId} onChange={(e) => onChange({ optionId: e.target.value })} disabled={options.length === 0}>
          <option value="">Ne koristi</option>
          {options.map((o) => (
            <option key={o._id} value={o._id}>
              {o.name} — {formatRSD(o.priceRSD)}
            </option>
          ))}
        </Select>
      </Field>
      {d.optionId && (
        <>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Od koga je</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROVIDERS.map((p) => (
                <label
                  key={p.value}
                  className={`flex cursor-pointer flex-col rounded-lg border-2 px-3 py-2 text-sm transition ${d.provider === p.value ? "border-[#0072B2] bg-[#0072B2]/5" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"}`}
                >
                  <input type="radio" name={`${id}-prov`} className="sr-only" checked={d.provider === p.value} onChange={() => onChange({ provider: p.value })} />
                  <span className="font-medium text-gray-900 dark:text-white">{p.label}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{p.hint}</span>
                  {p.value === "home" && price !== undefined && (
                    <span className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                      Cena: {formatRSD(price)}
                      {d.provider === "home" && d.recurring ? " mesečno" : ""}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          {d.provider === "home" && (
            <Checkbox
              id={`${id}-r`}
              checked={d.recurring}
              onChange={(e) => onChange({ recurring: e.target.checked })}
              label="Naplaćuje se svakog meseca"
              description="Sama se upisuje u specifikaciju svakog perioda, dok je uprava ne obustavi."
            />
          )}
          {d.provider && d.provider !== "home" && (
            <Field label="Ko tačno" htmlFor={`${id}-pn`}>
              <Input id={`${id}-pn`} value={d.providerName} maxLength={120} onChange={(e) => onChange({ providerName: e.target.value })} placeholder="npr. ćerka Jovana, staratelj" />
            </Field>
          )}
          {showDate && (
            <Field label="Datum početka korišćenja" htmlFor={`${id}-d`}>
              <DateInput id={`${id}-d`} value={d.date} onChange={(v) => onChange({ date: v })} />
            </Field>
          )}
        </>
      )}
    </div>
  );
}
