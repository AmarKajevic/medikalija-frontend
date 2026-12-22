// Podaci za obrasce iz unosa koji još nije sačuvan (novi korisnik, izmena kartona) — da se uživo vidi
// koji su obrasci za prijem spremni. Ista pravila kao na serveru (services/social/mergeFields.ts), ali
// samo za polja koja obrasci traže (status gleda da li je polje popunjeno, ne tačan tekst).
import { applicantIsSelf, parentFirstName, type MergeData, type PatientBasics, type SocialProfileInput } from "@features/social/dossier";

const has = (v: unknown) => (typeof v === "string" ? v.trim() : v != null && v !== "" ? String(v) : "");
const join = (...parts: unknown[]) => parts.map(has).filter(Boolean).join(", ");

export function draftMergeData(basics: PatientBasics, admissionDate: string | null | undefined, p: SocialProfileInput): MergeData {
  const a = p.applicant;
  const self = applicantIsSelf(a.kind);
  const o = p.obligor;
  const obligor =
    o.source === "none"
      ? null
      : o.source === "other"
        ? { name: o.name, address: o.address, jmbg: o.jmbg, lk: o.idCardNumber, phone: o.phone }
        : (!self && a.kind) || (a.kind === "self_relative" && a.name)
          ? { name: a.name, address: a.address, jmbg: a.jmbg, lk: a.idCardNumber, phone: a.phone }
          : null;
  const emergency = p.contacts.find((c) => c.emergency && c.name.trim());
  const sh = p.socialHealth;

  const fields: Record<string, string> = {
    ime: has(basics.name),
    prezime: has(basics.lastName),
    jmbg: has(p.jmbg),
    datum_rodjenja: has(basics.dateOfBirth),
    datum_i_mesto_rodjenja: join(basics.dateOfBirth, p.birthPlace),
    ime_roditelja: parentFirstName(p, basics.lastName),
    adresa: has(basics.address),
    drzavljanstvo: has(p.citizenship),
    bracni_status: has(p.maritalStatus),
    obrazovanje: has(p.education),
    zanimanje: has(p.occupation),
    broj_licne_karte: has(p.idCardNumber),
    datum_prijema: has(admissionDate),
    otac: has(p.fatherName),
    majka: join(p.motherName, p.motherMaidenName),
    // Socijalni status: izbor, inače stari slobodan tekst
    socijalni_status: p.pensionType && p.pensionType !== "other" ? p.pensionType : has(p.socialStatus),
    osiguranje_osnov: has(p.insuranceBasis),
    dijagnoza: has(p.diagnosis),
    hitni_kontakt: emergency ? emergency.name : "",
    mesto_dolaska: has(p.municipality) || has(basics.address.split(",")[0]),
    datum_zahteva: has(p.requestDate),
    podnosilac: self ? join(basics.name, basics.lastName) : has(a.name),
    podnosilac_adresa: self ? has(basics.address) : has(a.address),
    podnosilac_lk: self ? has(p.idCardNumber) : has(a.idCardNumber),
    obveznik: has(obligor?.name),
    obveznik_adresa: has(obligor?.address),
    obveznik_jmbg: has(obligor?.jmbg),
    obveznik_lk: has(obligor?.lk),
    obveznik_telefon: has(obligor?.phone),
    placa_smestaj_tekst: has(p.payer) || has(p.payerNote),
    cena_eur: p.contract.priceEUR != null ? String(p.contract.priceEUR) : "",
    broj_dosijea: has(p.dossierNumber),
  };
  for (const [k, v] of Object.entries(sh)) if (k !== "date" && has(v)) fields[`an_${k}`] = has(v);

  const flags: Record<string, boolean> = { podnosilac_korisnik: self, podnosilac_srodnik: !self && !!a.kind, obveznik_postoji: !!obligor };
  for (const [i, room] of ["single", "double", "any"].entries()) flags[`soba_${i + 1}`] = p.contract.roomType === room;
  for (let i = 1; i <= 10; i++) flags[`kat_${i}`] = p.contract.categories.includes(i);

  return { fields, flags, lists: {} };
}
