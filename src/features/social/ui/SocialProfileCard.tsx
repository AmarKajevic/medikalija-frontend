import { ReactNode, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { LuFilePen, LuHeartPulse, LuHistory, LuHouse, LuIdCard, LuPencil, LuPhone, LuScale, LuTreePine, LuUser } from "react-icons/lu";
import { ACCENTS, type Accent } from "@shared/ui/accent";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import Dialog from "@shared/ui/dialog/Dialog";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { ErrorState } from "@shared/ui/feedback/EmptyState";
import { formatDay } from "@shared/lib/calendarDay";
import { roleLabel } from "@shared/lib/format";
import {
  APPLICANT_LABEL,
  basicsOf,
  DISCHARGE_REASONS,
  ROOM_LABEL,
  USER_CATEGORIES,
  DOSSIER_CHECKS,
  LEGAL_CAPACITY_LABEL,
  MARITAL_LABEL,
  missingInfo,
  payerLabel,
  applicantIsSelf,
  socialStatusText,
  PLACEMENT_LABEL,
  profileToInput,
  SEX_LABEL,
  SUPPORT_LEVELS,
  useSocialHistory,
  useSocialProfile,
} from "@features/social/dossier";
import SocialProfileDialog from "./SocialProfileDialog";
import type { FieldGroup } from "./ResidentFormFields";

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="truncate text-sm text-gray-900 dark:text-white/90">{children || <span className="text-gray-400">—</span>}</dd>
    </div>
  );
}

// Odeljak kartona: obojen naslov sa ikonicom (boje razlikuju i daltonisti) i dugme za izmenu
// samo tog odeljka.
function Section({ title, icon, accent, onEdit, list = false, children }: { title: string; icon: ReactNode; accent: Accent; onEdit?: () => void; list?: boolean; children: ReactNode }) {
  const a = ACCENTS[accent];
  return (
    <section className={`rounded-xl border border-l-4 border-gray-200 ${a.border} bg-white dark:border-gray-800 dark:bg-white/[0.02]`} aria-label={title}>
      <header className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
        <h4 className={`flex items-center gap-2 text-sm font-semibold ${a.text}`}>
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${a.soft}`} aria-hidden>
            {icon}
          </span>
          {title}
        </h4>
        {onEdit && (
          <Button size="xs" variant="outline" startIcon={<LuPencil className="h-3.5 w-3.5" />} onClick={onEdit} aria-label={`Izmeni: ${title}`}>
            Izmeni
          </Button>
        )}
      </header>
      <div className="px-4 py-3">{list ? children : <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">{children}</dl>}</div>
    </section>
  );
}

/** Odeljci kartona i polja koja se menjaju dugmetom "Izmeni" u odeljku */
const SECTIONS: Record<string, { title: string; groups: FieldGroup[] }> = {
  personal: { title: "Lični podaci", groups: ["basic", "personal"] },
  origin: { title: "Poreklo i porodično stanje", groups: ["origin"] },
  admission: { title: "Prijem", groups: ["admission", "obligor", "contract", "end"] },
  placement: { title: "Smeštaj i prihodi", groups: ["placement", "staff"] },
  legal: { title: "Pravni status", groups: ["legal"] },
  contacts: { title: "Porodica i kontakti", groups: ["contacts"] },
};
type SectionKey = keyof typeof SECTIONS;
type Editing = false | { mode: "detailed" | "social"; section: SectionKey | null };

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
  const edit = (section: SectionKey) => (canWrite && data ? () => setEditing({ mode: "detailed", section }) : undefined);
  const [history, setHistory] = useState(false);
  const [params, setParams] = useSearchParams();
  // "Dopuni karton" iz liste obrazaca otvara izmenu na kartici koja nedostaje (?edit=social|detailed)
  const editParam = params.get("edit");
  useEffect(() => {
    if (!canWrite || !data || (editParam !== "social" && editParam !== "detailed")) return;
    setEditing({ mode: editParam, section: null });
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("edit");
        return next;
      },
      { replace: true }
    );
  }, [canWrite, data, editParam, setParams]);
  const p = data?.profile ?? null;
  const patient = data?.patient;
  const level = SUPPORT_LEVELS.find((l) => l.value === p?.supportLevel);
  const missing = patient ? missingInfo(basicsOf(patient), profileToInput(p)) : [];
  const percent = Math.round(((DOSSIER_CHECKS - missing.length) / DOSSIER_CHECKS) * 100);

  return (
    <Card>
      <CardHeader
        icon={<LuIdCard />}
        title="Podaci korisnika"
        description="Uneto jednom, koristi se u svim dokumentima"
        actions={
          <div className="flex gap-2">
            <Button size="xs" variant="ghost" startIcon={<LuHistory className="h-3.5 w-3.5" />} onClick={() => setHistory(true)} disabled={!data}>
              Istorija
            </Button>
            {canWrite && (
              <Button size="xs" variant="ghost" startIcon={<LuPencil className="h-3.5 w-3.5" />} onClick={() => setEditing({ mode: "detailed", section: null })} disabled={!data}>
                {p ? "Izmeni sve" : "Dopuni podatke"}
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
                <span className="font-medium text-gray-700 dark:text-gray-300">Dosije popunjen {percent}%</span>
                {missing.length > 0 && <span className="text-gray-500 dark:text-gray-400">Nedostaje: {missing.join(", ")}</span>}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Popunjenost dosijea">
                <div className={`h-full rounded-full ${percent === 100 ? "bg-success-500" : "bg-brand-500"}`} style={{ width: `${percent}%` }} />
              </div>
            </div>

            <Section title="Lični podaci" icon={<LuUser className="h-4 w-4" />} accent="blue" onEdit={edit("personal")}>
              <Item label="Ime i prezime">
                {patient.name} {patient.lastName}
              </Item>
              <Item label="JMBG">{p?.jmbg}</Item>
              <Item label="Datum i mesto rođenja">{[formatDay(patient.dateOfBirth), p?.birthPlace].filter(Boolean).join(", ")}</Item>
              <Item label="Ime roditelja">{p?.parentName}</Item>
              <Item label="Pol">{SEX_LABEL[p?.sex ?? ""]}</Item>
              {p?.sex === "Ž" && <Item label="Devojačko prezime">{p?.maidenName}</Item>}
              <Item label="Bračni status">{MARITAL_LABEL[p?.maritalStatus ?? ""]}</Item>
              <Item label="Adresa prebivališta">{[patient.address, p?.municipality].filter(Boolean).join(", ")}</Item>
              <Item label="Državljanstvo">{p?.citizenship}</Item>
              <Item label="Obrazovanje / zanimanje">{[p?.education, p?.occupation].filter(Boolean).join(" · ")}</Item>
              <Item label="Lična karta">{p?.idCardNumber}</Item>
              <Item label="LBO / zdravstvena kartica">{p?.healthInsuranceNumber}</Item>
              <Item label="Izabrani lekar">{p?.chosenDoctor}</Item>
            </Section>

            <Section title="Poreklo i porodično stanje" icon={<LuTreePine className="h-4 w-4" />} accent="purple" onEdit={edit("origin")}>
              <Item label="Otac">{p?.fatherName}</Item>
              <Item label="Majka">{[p?.motherName, p?.motherMaidenName ? `rođ. ${p.motherMaidenName}` : ""].filter(Boolean).join(", ")}</Item>
              {p?.maritalStatus !== "divorced" && p?.maritalStatus !== "single" && <Item label="Bračni drug">{[p?.spouse?.name, p?.spouse?.address].filter(Boolean).join(", ")}</Item>}
              <Item label="Socijalni status">{socialStatusText(p)}</Item>
              <Item label="Osnov zdravstvenog osiguranja">{p?.insuranceBasis}</Item>
              <Item label="Imovina">{p?.property}</Item>
              <Item label="Telefon / e-pošta">{[p?.phone, p?.email].filter(Boolean).join(" · ")}</Item>
            </Section>

            <Section title="Prijem" icon={<LuFilePen className="h-4 w-4" />} accent="orange" onEdit={edit("admission")}>
              <Item label="Datum zahteva">{formatDay(p?.requestDate)}</Item>
              <Item label="Podnosilac zahteva">
                {applicantIsSelf(p?.applicant?.kind)
                  ? `${patient.name} ${patient.lastName} (${APPLICANT_LABEL[p!.applicant!.kind]})${p?.applicant?.kind === "self_relative" && p.applicant.name ? `, srodnik: ${[p.applicant.name, p.applicant.relation].filter(Boolean).join(", ")}` : ""}`
                  : [p?.applicant?.name, p?.applicant?.relation || APPLICANT_LABEL[p?.applicant?.kind ?? ""]].filter(Boolean).join(", ")}
              </Item>
              {p?.applicant?.kind && p.applicant.kind !== "self" && (
                <Item label="Podnosilac — l.k. / telefon">{[p.applicant.idCardNumber, p.applicant.phone].filter(Boolean).join(" · ")}</Item>
              )}
              <Item label="Obveznik ugovora">
                {p?.obligor?.source === "none"
                  ? "nema (korisnik potpisuje sam)"
                  : p?.obligor?.source === "other"
                    ? [p.obligor.name, p.obligor.relation, p.obligor.phone].filter(Boolean).join(", ")
                    : p?.applicant?.kind && p.applicant.kind !== "self"
                      ? `${p.applicant.name || "podnosilac zahteva"} (podnosilac zahteva)`
                      : ""}
              </Item>
              <Item label="Ko snosi troškove">{p?.payerNote || payerLabel(p?.payer)}</Item>
              <Item label="Bolest (izjava srodnika)">{p?.diagnosis}</Item>
              <Item label="Soba i kategorija (ugovor)">
                {[ROOM_LABEL[p?.contract?.roomType ?? ""], (p?.contract?.categories ?? []).map((c) => USER_CATEGORIES[c - 1]).join(", ")].filter(Boolean).join(" · ")}
              </Item>
              <Item label="Cena smeštaja">{p?.contract?.priceEUR != null ? `${p.contract.priceEUR} €` : ""}</Item>
              <Item label="Poverenik (ugovor)">{[p?.trustee?.name, p?.trustee?.phone].filter(Boolean).join(" · ")}</Item>
              {patient.dischargeDate && <Item label="Osnov prestanka smeštaja">{DISCHARGE_REASONS[(p?.dischargeReason ?? 0) - 1]}</Item>}
            </Section>

            <Section title="Smeštaj i prihodi" icon={<LuHouse className="h-4 w-4" />} accent="green" onEdit={edit("placement")}>
              <Item label="Datum prijema">{formatDay(patient.admissionDate)}</Item>
              <Item label="Osnov smeštaja">{PLACEMENT_LABEL[p?.placementBasis ?? ""]}</Item>
              {p?.placementBasis === "contract" && <Item label="Ugovor">{[p.contractNumber, formatDay(p.contractDate)].filter(Boolean).join(" od ")}</Item>}
              {p?.placementBasis === "csr" && (
                <>
                  <Item label="Centar za socijalni rad">{p.csrName}</Item>
                  <Item label="Voditelj slučaja">{p.caseManager}</Item>
                  <Item label="Rešenje CSR-a">{[p.csrDecisionNumber, formatDay(p.csrDecisionDate)].filter(Boolean).join(" od ")}</Item>
                </>
              )}
              <Item label="Redovna lična primanja">{p?.incomeAmount}</Item>
              <Item label="Plaća smeštaj">{payerLabel(p?.payer)}</Item>
              <Item label="Stepen podrške">{level ? <span title={level.hint}>{level.label}</span> : "nije procenjen"}</Item>
              <Item label="Zaduženi zaposleni iz delokruga svog rada">{p?.assignedStaff ? `${p.assignedStaff.name} ${p.assignedStaff.lastName} · ${roleLabel(p.assignedStaff.role)}` : ""}</Item>
            </Section>

            <Section title="Pravni status" icon={<LuScale className="h-4 w-4" />} accent="vermillion" onEdit={edit("legal")}>
              <Item label="Poslovna sposobnost">{LEGAL_CAPACITY_LABEL[p?.legalCapacity ?? ""]}</Item>
              {p?.guardian?.name && (
                <>
                  <Item label="Staratelj">{[p.guardian.name, p.guardian.relation, p.guardian.phone].filter(Boolean).join(" · ")}</Item>
                  <Item label="Rešenje o starateljstvu">{[p.guardian.decisionNumber, formatDay(p.guardian.decisionDate), p.guardian.authority].filter(Boolean).join(" · ")}</Item>
                </>
              )}
              <Item label="Osoba od poverenja">{[p?.trustedPerson?.name, p?.trustedPerson?.relation, p?.trustedPerson?.phone].filter(Boolean).join(" · ")}</Item>
            </Section>

            <Section title="Porodica i kontakti" icon={<LuPhone className="h-4 w-4" />} accent="sky" onEdit={edit("contacts")} list>
              {!p?.contacts.length ? (
                <p className="text-sm text-gray-400">{patient.contactPerson || "Nema unetih kontakata."}</p>
              ) : (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                  {p.contacts.map((c) => (
                    <li key={c._id ?? c.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                      <span className="font-medium text-gray-900 dark:text-white/90">{c.name}</span>
                      {c.relation && <span className="text-gray-500 dark:text-gray-400">{c.relation}</span>}
                      {c.emergency && (
                        <Badge size="sm" color="error">
                          hitni kontakt
                        </Badge>
                      )}
                      {c.phone && (
                        <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="ml-auto flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-400">
                          <LuPhone className="h-3.5 w-3.5" />
                          {c.phone}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title="Socijalno-zdravstveni podaci (obrazac 4.0)"
              icon={<LuHeartPulse className="h-4 w-4" />}
              accent="blue"
              onEdit={canWrite && data ? () => setEditing({ mode: "social", section: null }) : undefined}
              list
            >
              <p className="text-sm text-gray-600 dark:text-gray-400">Zdravstveno stanje, pokretljivost, navike i potrebe korisnika — popunjava obrazac 4.0 (socijalno-anamnestički list).</p>
            </Section>
          </>
        )}
      </CardBody>
      {canWrite && patient && (
        <SocialProfileDialog
          open={!!editing}
          onClose={() => setEditing(false)}
          patient={patient}
          profile={p}
          initialMode={editing ? editing.mode : "detailed"}
          section={editing && editing.section ? SECTIONS[editing.section] : null}
        />
      )}
      <HistoryDialog open={history} onClose={() => setHistory(false)} patientId={patientId} />
    </Card>
  );
}
