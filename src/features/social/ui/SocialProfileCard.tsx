import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { LuHistory, LuIdCard, LuPencil, LuTriangleAlert } from "react-icons/lu";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Button from "@shared/ui/button/Button";
import Dialog from "@shared/ui/dialog/Dialog";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { basicsOf, profileToInput, useSocialHistory, useSocialProfile } from "@features/social/dossier";
import { kartonMissing } from "@features/social/forms/kartonMissing";
import SocialProfileDialog from "./SocialProfileDialog";
import { tabFor } from "@features/social/forms/fieldTargets";

type Editing = false | { mode: "detailed" | "social"; field?: string | null };

const ACTION_LABEL: Record<string, string> = {
  "patient.create": "Korisnik je unet",
  "profile.update": "Izmenjeni podaci",
  "document.create": "Napravljen dokument",
  "document.update": "Izmenjen nacrt",
  "document.finalize": "Zaključen dokument",
  "document.reopen": "Zaključen dokument otvoren za izmene",
  "document.delete": "Obrisan nacrt",
  "template.fill": "Popunjen šablon",
};
const FIELD_LABEL: Record<string, string> = {
  name: "ime",
  lastName: "prezime",
  dateOfBirth: "datum rođenja",
  address: "adresa",
  contactPerson: "kontakt osoba",
  jmbg: "JMBG",
  guardian: "staratelj",
  contacts: "kontakti",
  legalCapacity: "poslovna sposobnost",
  placementBasis: "osnov smeštaja",
  assignedStaff: "zaduženi zaposleni",
  intake: "prijemna procena",
  assessment: "procena",
  reassessment: "ponovna procena",
  plan: "individualni plan",
  plan_review: "pregled plana",
  anamnesis: "socijalno-anamnestički list",
  support_scale: "stepen podrške",
  applicant: "podnosilac zahteva",
  requestDate: "datum zahteva",
  contract: "ugovor",
  trustee: "poverenik",
  spouse: "bračni drug",
  fatherName: "otac",
  motherName: "majka",
  dischargeReason: "osnov prestanka smeštaja",
};

function HistoryDialog({ open, onClose, patientId }: { open: boolean; onClose: () => void; patientId: string }) {
  const { data = [], isLoading } = useSocialHistory(patientId, open);
  return (
    <Dialog open={open} onClose={onClose} size="lg" title="Istorija izmena" description="Ko je i kada menjao podatke i dokumente (bez samih vrednosti).">
      {isLoading ? (
        <Skeleton className="h-32" />
      ) : data.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Još nema zabeleženih izmena.</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {data.map((h) => (
            <li key={h._id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-gray-900 dark:text-white/90">{ACTION_LABEL[h.action] ?? h.action}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {new Date(h.createdAt).toLocaleString("sr-Latn-RS", { dateStyle: "short", timeStyle: "short" })} · {h.user ? `${h.user.name} ${h.user.lastName}` : "—"}
                </span>
              </div>
              {(h.fields.length > 0 || h.summary) && (
                <p className="text-xs text-gray-500 dark:text-gray-400">{[h.fields.map((f) => FIELD_LABEL[f] ?? f).join(", "), h.summary].filter(Boolean).join(" · ")}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

// Socijalni dosije: lični i pravni podaci korisnika, osnov smeštaja i kontakti.
export default function SocialProfileCard({ patientId, canWrite }: { patientId: string; canWrite: boolean }) {
  const { data, isLoading, isError, refetch } = useSocialProfile(patientId);
  const [editing, setEditing] = useState<Editing>(false);
  const [history, setHistory] = useState(false);
  const [params, setParams] = useSearchParams();
  // "Dopuni karton" iz liste obrazaca otvara izmenu na kartici i polju koje nedostaje (?edit=social|detailed&field=jmbg)
  const editParam = params.get("edit");
  const fieldParam = params.get("field");
  useEffect(() => {
    if (!canWrite || !data || (editParam !== "social" && editParam !== "detailed")) return;
    setEditing({ mode: editParam, field: fieldParam });
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("edit");
        next.delete("field");
        return next;
      },
      { replace: true }
    );
  }, [canWrite, data, editParam, fieldParam, setParams]);
  const p = data?.profile ?? null;
  const patient = data?.patient;
  // Sve što fali: osnovni podaci i svi podaci koje traže obrasci (kao u pregledu dosijea)
  const check = patient ? kartonMissing(basicsOf(patient), patient.admissionDate, profileToInput(p), !!patient.dischargeDate) : { missing: [], total: 1 };
  const missing = check.missing;
  // Klik na podatak koji fali: izmena se otvara na kartici i polju gde se upisuje
  const fill = (key: string) => setEditing({ mode: tabFor({}, key), field: key });
  const percent = Math.round(((check.total - missing.length) / check.total) * 100);

  return (
    <Card>
      <CardHeader
        icon={<LuIdCard />}
        title="Podaci korisnika"
        description="Uneto jednom, koristi se u svim dokumentima"
        actions={
          <div className="flex items-center gap-2">
            <Button size="xs" variant="ghost" startIcon={<LuHistory className="h-3.5 w-3.5" />} onClick={() => setHistory(true)} disabled={!data}>
              Istorija
            </Button>
            {canWrite && (
              // Glavna radnja kartona: puno, upadljivo dugme
              <Button size="sm" variant="primary" className="px-5 shadow-theme-lg ring-2 ring-brand-300 ring-offset-1 dark:ring-brand-500/50 dark:ring-offset-gray-900" startIcon={<LuPencil className="h-4 w-4" />} onClick={() => setEditing({ mode: "social" })} disabled={!data}>
                {p ? "Izmeni karton" : "Dopuni podatke"}
              </Button>
            )}
          </div>
        }
      />
      <CardBody className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : isError || !patient ? (
          <ErrorState message="Podaci korisnika nisu učitani." onRetry={() => refetch()} />
        ) : (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-gray-700 dark:text-gray-300">Karton popunjen {percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Popunjenost kartona">
                <div className={`h-full rounded-full ${percent === 100 ? "bg-success-500" : "bg-brand-500"}`} style={{ width: `${percent}%` }} />
              </div>
            </div>

            {missing.length === 0 && <p className="text-sm font-medium text-success-700 dark:text-success-400">Karton je potpun — svi potrebni podaci su uneti.</p>}
            {/* Šta fali: jarko narandžasto, svaki podatak vodi pravo na svoje polje */}
            {missing.length > 0 && (
              <div className="rounded-xl border-2 border-[#E69F00] bg-[#E69F00]/10 p-3 dark:bg-[#E69F00]/15" role="region" aria-label="Nedostaje u kartonu">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#8A5A00] dark:text-[#FFC94D]">
                  <LuTriangleAlert className="h-4 w-4" /> Nedostaje u kartonu ({missing.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {missing.map(([key, label]) =>
                    canWrite ? (
                      <Button key={key} size="xs" variant="orange" startIcon={<LuPencil className="h-3.5 w-3.5" />} onClick={() => fill(key)} aria-label={`Izmeni: ${label}`}>
                        {label}
                      </Button>
                    ) : (
                      <span key={key} className="rounded-lg bg-[#E69F00]/20 px-2 py-1 text-xs font-medium text-[#8A5A00] dark:text-[#FFC94D]">
                        {label}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </CardBody>
      {canWrite && patient && (
        <SocialProfileDialog
          open={!!editing}
          onClose={() => setEditing(false)}
          patient={patient}
          profile={p}
          initialMode={editing ? editing.mode : "social"}
          initialField={editing ? (editing.field ?? null) : null}
        />
      )}
      <HistoryDialog open={history} onClose={() => setHistory(false)} patientId={patientId} />
    </Card>
  );
}
