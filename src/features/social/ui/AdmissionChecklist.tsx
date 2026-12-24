import { useMemo, useState } from "react";
import { LuFileText } from "react-icons/lu";
import { fetchDraftMergeData, type PatientBasics, type SocialProfileInput } from "@features/social/dossier";
import { admissionPackage } from "@features/social/forms/catalog";
import { draftMergeData } from "@features/social/forms/draftData";
import { formStatus } from "@features/social/forms/status";
import { tabFor, type ProfileTab } from "@features/social/forms/fieldTargets";
import { fetchFormTemplate, fillForm, formFileName } from "@features/social/forms/fillForm";
import { missingFor } from "@features/social/forms/status";
import type { SocialForm } from "@features/social/forms/catalog";
import { notify } from "@shared/lib/notify";
import FormChecklist, { type ChecklistRow } from "./FormChecklist";
import DocxPreviewDialog from "./DocxPreview";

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
  const data = useMemo(() => draftMergeData(basics, admissionDate, profile), [basics, admissionDate, profile]);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ form: SocialForm; file: Blob; missing: string[] } | null>(null);
  const personName = [basics.name, basics.lastName].filter((s) => s.trim()).join(" ") || "novi korisnik";

  // Obrazac popunjen onim što je do sada uneto (i pre čuvanja korisnika) — isti Word kao u dosijeu
  const openPreview = async (form: SocialForm) => {
    setBusy(form.id);
    try {
      // Tačan tekst kao posle čuvanja (server), a šta fali — isto kao u spisku
      const [template, full] = await Promise.all([fetchFormTemplate(form), fetchDraftMergeData(basics, admissionDate, profile)]);
      setPreview({ form, file: await fillForm(form, template, full), missing: missingFor(form, data) });
    } catch (err) {
      notify.error(err, "Pregled obrasca nije napravljen.");
    } finally {
      setBusy(null);
    }
  };

  const rows = useMemo<ChecklistRow[]>(() => {
    return admissionPackage(applicant)
      // Dok nije izabran podnosilac, obrasci "za korisnika / za srodnika" se ne nude oba
      .filter((form) => applicant || !form.variant)
      .map((form) => ({
        form,
        status: formStatus(form, { data, applicant, doc: null, discharged: false }),
        note: form.source === "document" ? "piše se u dosijeu, posle čuvanja" : undefined,
      }));
  }, [data, applicant]);

  return (
    <>
    <FormChecklist
      title="Dokumenta za prijem"
      icon={<LuFileText className="h-4 w-4 text-brand-500" />}
      rows={rows}
      onSelect={(row, key) => onGo(tabFor(row.form, key), key)}
      onPreview={(row) => openPreview(row.form)}
      previewing={busy}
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
      footer="Obrasci se popunjavaju sami iz ovih podataka. Oko pored obrasca otvara pregled sa onim što je uneto (štampa i Word); posle čuvanja sve je i u Dosijeu korisnika."
    />
    <DocxPreviewDialog
      open={!!preview}
      onClose={() => setPreview(null)}
      title={preview ? `${preview.form.number}. ${preview.form.title} — ${personName}` : ""}
      description={
        preview?.form.source === "document"
          ? "Tekst ovog dokumenta piše se u Dosijeu posle čuvanja korisnika; ovde su podaci iz unosa."
          : preview?.missing.length
            ? `Još nije uneto (ostaje prazna linija): ${preview.missing.join(", ")}.`
            : "Obrazac je popunjen svim potrebnim podacima."
      }
      file={preview?.file ?? null}
      fileName={preview ? formFileName(preview.form, personName) : "obrazac.docx"}
    />
    </>
  );
}
