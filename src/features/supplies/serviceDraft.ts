import { SUPPLY_KIND, type NewSupplyEntry, type SupplyKind, type SupplyProvider } from "./model";

// Jedna dodatna usluga u unosu (perionica veša, higijenski paket ili dodatna fizikalna terapija):
// "Dodatne usluge" novog korisnika i dodavanje usluge postojećem korisniku.

export interface ServiceDraft {
  optionId: string;
  provider: SupplyProvider | "";
  providerName: string;
  recurring: boolean;
  /** Dodatna fizikalna: koliko puta nedeljno */
  perWeek: string;
  /** Datum početka korišćenja */
  date: string;
  note: string;
}

export const emptyService = (date: string): ServiceDraft => ({ optionId: "", provider: "", providerName: "", recurring: true, perWeek: "", date, note: "" });

/** Da li je išta izabrano (prazna usluga se preskače) */
export const serviceChosen = (kind: SupplyKind, d: ServiceDraft) => (kind === "physio" ? d.perWeek.trim() !== "" : d.optionId !== "");

/** Greška za prikaz ili null kad je unos ispravan (ili prazan) */
export function serviceError(kind: SupplyKind, d: ServiceDraft): string | null {
  if (!serviceChosen(kind, d)) return null;
  const label = SUPPLY_KIND[kind].title;
  if (kind === "physio") {
    const n = Number(d.perWeek);
    return Number.isInteger(n) && n >= 1 && n <= 21 ? null : `${label}: upišite koliko puta nedeljno (ceo broj od 1 do 21).`;
  }
  if (!d.provider) return `${label}: izaberite od koga je.`;
  if (!d.date) return `${label}: izaberite datum početka korišćenja.`;
  return null;
}

export function serviceToEntry(kind: SupplyKind, patientId: string, d: ServiceDraft): NewSupplyEntry {
  const physio = kind === "physio";
  return {
    kind,
    patientId,
    optionId: physio ? "" : d.optionId,
    ...(physio ? { timesPerWeek: Number(d.perWeek) } : {}),
    amount: 1,
    provider: physio ? "home" : (d.provider as SupplyProvider),
    providerName: d.provider === "home" ? "" : d.providerName.trim(),
    date: d.date,
    note: d.note.trim(),
    recurring: !physio && d.provider === "home" && d.recurring,
  };
}
