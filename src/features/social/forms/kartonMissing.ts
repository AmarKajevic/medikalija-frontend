// Šta u kartonu nedostaje: osnovne provere kartona + svi podaci koje traže obrasci (isti izvor kao
// pregled dosijea), bez ponavljanja. Svaki ključ vodi na polje u izmeni kartona (FIELD_TARGETS).
import { infoChecks, type PatientBasics, type SocialProfileInput } from "@features/social/dossier";
import { formsFor } from "./catalog";
import { draftMergeData } from "./draftData";
import { FIELD_TARGETS } from "./fieldTargets";
import { formStatus, missingPairs } from "./status";

export interface KartonMissing {
  /** [ključ polja, opis], bez duplikata */
  missing: Array<[string, string]>;
  /** Koliko podataka se proverava (za procenat popunjenosti) */
  total: number;
}

export function kartonMissing(basics: PatientBasics, admissionDate: string | null | undefined, profile: SocialProfileInput, discharged: boolean): KartonMissing {
  const data = draftMergeData(basics, admissionDate, profile);
  const applicant = profile.applicant.kind;
  const all = new Map<string, string>();
  const missing = new Map<string, string>();
  const add = (key: string, label: string, isMissing: boolean) => {
    if (!all.has(key)) all.set(key, label);
    if (isMissing && !missing.has(key)) missing.set(key, label);
  };

  // Ko podnosi zahtev određuje koji obrasci za prijem važe — bez toga se ostali podaci ne mogu ni tražiti
  add("podnosilac_izbor", "ko podnosi zahtev", !applicant);
  for (const [ok, key, label] of infoChecks(basics, profile)) add(key, label, !ok);

  for (const form of formsFor(applicant)) {
    // Obrasci koji trenutno ne važe (npr. prestanak smeštaja dok je korisnik na smeštaju) se preskaču
    if (formStatus(form, { data, applicant, doc: null, discharged }).inactive) continue;
    // Podaci samo iz kartona (stepen podrške, datum plana… dolaze iz dokumenata)
    const required = [...form.requires, ...(data.flags?.obveznik_postoji ? (form.requiresObligor ?? []) : [])].map(([k, l]) => [k, l] as [string, string]);
    for (const c of form.choices ?? []) required.push([c.flags[0]!, c.label]);
    const lacking = new Set(missingPairs(form, data).map(([k]) => k));
    for (const [key, label] of required) if (FIELD_TARGETS[key]) add(key, label, lacking.has(key));
  }
  return { missing: [...missing], total: all.size };
}
