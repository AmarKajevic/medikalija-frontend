import { useState } from "react";
import { LuArrowRight, LuCalendarClock, LuClipboardList, LuUserPlus } from "react-icons/lu";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import Badge from "@shared/ui/badge/Badge";
import Button from "@shared/ui/button/Button";
import { formatDay } from "@shared/lib/calendarDay";
import { notify } from "@shared/lib/notify";
import { DEADLINE_LABEL, deadlineState, fetchMergeData, useSocialDeadlines } from "@features/social/dossier";
import { admissionPackage, formsFor, type SocialForm } from "@features/social/forms/catalog";
import { fetchFormTemplate, fillForm, formFileName } from "@features/social/forms/fillForm";
import { missingFor } from "@features/social/forms/status";
import DocxPreviewDialog from "./DocxPreview";
import { useDossierStatus } from "@features/social/forms/useDossierStatus";
import type { DossierPart } from "./DossierSwitch";
import FormChecklist, { type ChecklistRow } from "./FormChecklist";
import { tabFor, type ProfileTab } from "@features/social/forms/fieldTargets";

interface Props {
  patientId: string;
  /** Korisnik je na smeštaju (rokovi važe samo tada) */
  active: boolean;
  /** Otvori dosije na delu "Prijem korisnika" ili "Stručni postupak" */
  onOpen: (part: DossierPart) => void;
  /** Otvori izmenu kartona na kartici i polju (`key`) gde se dopunjuje podatak */
  onEdit?: (tab: ProfileTab, key?: string) => void;
}

// Bočni pregled uz karton: šta je od dokumentacije urađeno, a šta nije — bez odlaska u dosije.
// Klik na obrazac kome fale podaci otvara izmenu kartona; na obrazac koji se piše — dosije.
export default function DossierSummary({ patientId, active, onOpen, onEdit }: Props) {
  const { applicant, statusOf, loading, profile } = useDossierStatus(patientId);
  const { data: deadlines = [] } = useSocialDeadlines(active);
  const next = deadlines.find((d) => d.patient._id === patientId && d.kind !== "tracking");
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ form: SocialForm; file: Blob; missing: string[] } | null>(null);
  const patient = profile.data?.patient;
  const patientName = patient ? `${patient.name} ${patient.lastName}`.trim() : "";

  // Klik na obrazac: Word popunjen podacima korisnika (pregled, preuzimanje, štampa)
  const openWord = async ({ form }: ChecklistRow) => {
    setPreviewing(form.id);
    try {
      const [template, data] = await Promise.all([fetchFormTemplate(form), fetchMergeData(patientId, form.title)]);
      setPreview({ form, file: await fillForm(form, template, data), missing: missingFor(form, data) });
    } catch (err) {
      notify.error(err, "Obrazac nije napravljen.");
    } finally {
      setPreviewing(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const rowsOf = (list: ReturnType<typeof formsFor>): ChecklistRow[] => list.filter((f) => applicant || !f.variant).map((form) => ({ form, status: statusOf(form) }));
  const admission = rowsOf(admissionPackage(applicant));
  const professional = rowsOf(formsFor(applicant).filter((f) => f.group === "professional"));
  // Podatak iz kartona → izmena na tom polju; dokument koji se piše (procena, plan…) → dosije
  const select = (part: DossierPart) => (row: ChecklistRow, key?: string) => {
    if (key && onEdit) onEdit(tabFor(row.form, key), key);
    else onOpen(part);
  };

  return (
    <div className="space-y-4">
      {next && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${deadlineState(next.due).tone === "error" ? "border-error-200 bg-error-50 dark:border-error-500/30 dark:bg-error-500/10" : "border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]"}`}>
          <p className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white/90">
            <LuCalendarClock className="h-4 w-4 text-orange-500" /> Sledeće: {DEADLINE_LABEL[next.kind]}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
            rok {formatDay(next.due)}
            <Badge size="sm" color={deadlineState(next.due).tone}>
              {deadlineState(next.due).label}
            </Badge>
          </p>
        </div>
      )}
      <FormChecklist
        title="Prijem korisnika"
        icon={<LuUserPlus className="h-4 w-4 text-blue-light-500" />}
        rows={admission}
        onSelect={select("admission")}
        onPreview={(row) => void openWord(row)}
        previewing={previewing}
        notice={
          !applicant && (
            <p className="border-b border-gray-100 bg-blue-light-50 px-4 py-2 text-xs text-blue-light-800 dark:border-gray-800 dark:bg-blue-light-500/10 dark:text-blue-light-300">
              Izaberite ko podnosi zahtev (Izmeni → Prijem) da se prikažu zahtev, izjava i saglasnost.
            </p>
          )
        }
        footer={
          <Button size="xs" variant="outline" className="w-full" endIcon={<LuArrowRight className="h-3.5 w-3.5" />} onClick={() => onOpen("admission")}>
            Word i štampa obrazaca
          </Button>
        }
      />
      <FormChecklist
        title="Stručni postupak"
        icon={<LuClipboardList className="h-4 w-4 text-orange-500" />}
        rows={professional}
        onSelect={select("assessment")}
        onPreview={(row) => void openWord(row)}
        previewing={previewing}
        footer={
          <Button size="xs" variant="outline" className="w-full" endIcon={<LuArrowRight className="h-3.5 w-3.5" />} onClick={() => onOpen("assessment")}>
            Procene, plan i praćenje
          </Button>
        }
      />
      <DocxPreviewDialog
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.form.number}. ${preview.form.title} — ${patientName}` : ""}
        description={preview?.missing.length ? `Nedostaje (ostaje prazna linija za ručni upis): ${preview.missing.join(", ")}.` : "Pregledajte obrazac pre preuzimanja ili štampe."}
        file={preview?.file ?? null}
        fileName={preview ? formFileName(preview.form, patientName) : "obrazac.docx"}
      />
    </div>
  );
}
