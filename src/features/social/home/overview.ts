// Početna strana socijalnog radnika: stanje dosijea korisnika na smeštaju i faze prijema (za "Sledeći
// korak" kod novih korisnika). Čiste funkcije (testiraju se bez Reacta) + upit.
import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import type { ApplicantKind, MergeData, SocialDocument } from "@features/social/dossier";
import { formById } from "@features/social/forms/catalog";
import { formStatus } from "@features/social/forms/status";
import { latestDocsByType } from "@features/social/forms/useDossierStatus";

// ── Stanje dosijea (GET /api/social/overview) ───────────────────────────

export interface OverviewRow {
  patientId: string;
  /** Nazivi popunjenih polja za obrasce (bez vrednosti) */
  filled: string[];
  flags: Record<string, boolean>;
  activities: number;
  documents: Array<Pick<SocialDocument, "type" | "status" | "date">>;
}

export function useSocialOverview(enabled = true) {
  return useQuery({
    queryKey: ["social", "overview"],
    queryFn: async () => (await api.get("/api/social/overview")).data.overview as OverviewRow[],
    enabled,
    staleTime: 2 * 60_000,
  });
}

const applicantOf = (row: OverviewRow): ApplicantKind => (row.flags.podnosilac_korisnik ? "self" : row.flags.podnosilac_srodnik ? "relative" : "");

const contextOf = (row: OverviewRow) => {
  const data: MergeData = {
    fields: Object.fromEntries(row.filled.map((k) => [k, "✓"])),
    flags: row.flags,
    lists: { beleske: Array.from({ length: row.activities }, () => ({})) },
  };
  const docs = latestDocsByType(row.documents as SocialDocument[], null);
  const applicant = applicantOf(row);
  return { data, docs, applicant };
};

// ── Faze prijema ────────────────────────────────────────────────────────

export type PhaseKey = "request" | "intake" | "contract" | "assessment" | "plan";
export const PHASES: Array<{ key: PhaseKey; label: string; hint: string }> = [
  { key: "request", label: "Zahtev", hint: "datum i podnosilac" },
  { key: "intake", label: "Prijemna procena", hint: "obrazac 2" },
  { key: "contract", label: "Ugovor", hint: "podaci za ugovor" },
  { key: "assessment", label: "Procena", hint: "obrazac 10, rok 10 dana" },
  { key: "plan", label: "Individualni plan", hint: "obrazac 12" },
];

/** Koje su faze prijema završene i u kojoj je korisnik sada (prva nezavršena) */
export function admissionPhases(row: OverviewRow): { done: Record<PhaseKey, boolean>; current: PhaseKey | null } {
  const { data, docs, applicant } = contextOf(row);
  const final = (...types: string[]) => types.some((t) => docs.get(t)?.status === "final");
  const contract = formById("f900-ugovor-o-smestaju")!;
  const done: Record<PhaseKey, boolean> = {
    request: !!data.fields.datum_zahteva && !!data.fields.podnosilac,
    intake: final("intake"),
    contract: formStatus(contract, { data, applicant, doc: null, discharged: false }).tone === "success",
    assessment: final("assessment", "reassessment"),
    plan: final("plan"),
  };
  return { done, current: PHASES.find((p) => !done[p.key])?.key ?? null };
}
