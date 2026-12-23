import { useMemo } from "react";
import { LuFileText } from "react-icons/lu";
import type { PatientBasics, SocialProfileInput } from "@features/social/dossier";
import { admissionPackage } from "@features/social/forms/catalog";
import { draftMergeData } from "@features/social/forms/draftData";
import { formStatus } from "@features/social/forms/status";
import { tabFor, type ProfileTab } from "@features/social/forms/fieldTargets";
import FormChecklist, { type ChecklistRow } from "./FormChecklist";

interface Props {
  basics: PatientBasics;
  admissionDate?: string | null;
  profile: SocialProfileInput;
  /** Skok na karticu i polje (`key`) gde se dopunjuje ono što nedostaje */
  onGo: (tab: ProfileTab, key?: string) => void;
}

// Bočni panel u unosu korisnika: dok se kuca, vidi se koji su obrasci za prijem već spremni i šta
// kom obrascu fali. Klik na obrazac otvara karticu na kojoj se taj podatak unosi.
export default function AdmissionChecklist({ basics, admissionDate, profile, onGo }: Props) {
  const applicant = profile.applicant.kind;
  const rows = useMemo<ChecklistRow[]>(() => {
    const data = draftMergeData(basics, admissionDate, profile);
    return admissionPackage(applicant)
      // Dok nije izabran podnosilac, obrasci "za korisnika / za srodnika" se ne nude oba
      .filter((form) => applicant || !form.variant)
      .map((form) => ({
        form,
        status: formStatus(form, { data, applicant, doc: null, discharged: false }),
        note: form.source === "document" ? "piše se u dosijeu, posle čuvanja" : undefined,
      }));
  }, [basics, admissionDate, profile, applicant]);

  return (
    <FormChecklist
      title="Dokumenta za prijem"
      icon={<LuFileText className="h-4 w-4 text-brand-500" />}
      rows={rows}
      onSelect={(row, key) => onGo(tabFor(row.form, key), key)}
      notice={
        !applicant && (
          <button
            type="button"
            onClick={() => onGo("detailed", "podnosilac")}
            className="block w-full border-b border-gray-100 bg-blue-light-50 px-4 py-2 text-left text-xs text-blue-light-800 hover:bg-blue-light-100 dark:border-gray-800 dark:bg-blue-light-500/10 dark:text-blue-light-300"
          >
            <strong>Ko podnosi zahtev?</strong> Izaberite u kartici „Prijem i ugovor” (odeljak „Prijem i podnosilac zahteva”) — tada se dodaju zahtev, izjava i saglasnost za korisnika ili za srodnika.
          </button>
        )
      }
      footer="Obrasci se popunjavaju sami iz ovih podataka. Word i štampa su u Dosijeu korisnika."
    />
  );
}
