// Stanje obrazaca jednog korisnika iz sačuvanih podataka: karton, stručni dokumenti i podaci za obrasce.
// Isti upit kao lista obrazaca u dosijeu (deli keš), pa bočni pregled u kartonu ne pravi nove zahteve.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { currentStayFrom } from "@entities/patient/hooks/usePatient";
import { fetchMergeData, type SocialDocument, useSocialDocuments, useSocialProfile } from "@features/social/dossier";
import type { SocialForm } from "./catalog";
import { formStatus } from "./status";

/** Poslednji dokument svake vrste u tekućem boravku (zaključen ima prednost, pa najnoviji) */
export function latestDocsByType(docs: SocialDocument[], stayFrom: string | null | undefined) {
  const map = new Map<string, SocialDocument>();
  const inStay = docs.filter((d) => !stayFrom || d.date.slice(0, 10) >= stayFrom);
  for (const d of [...inStay].sort((a, b) => Number(b.status === "final") - Number(a.status === "final") || b.date.localeCompare(a.date))) {
    if (!map.has(d.type)) map.set(d.type, d);
  }
  return map;
}

export function useDossierStatus(patientId: string) {
  const profile = useSocialProfile(patientId);
  const docs = useSocialDocuments(patientId);
  const merge = useQuery({ queryKey: ["socialMergeData", patientId, docs.dataUpdatedAt, profile.dataUpdatedAt], queryFn: () => fetchMergeData(patientId) });
  const applicant = profile.data?.profile?.applicant?.kind ?? "";
  const discharged = !!profile.data?.patient?.dischargeDate;
  const stayFrom = currentStayFrom(profile.data?.patient);
  const latestByType = useMemo(() => latestDocsByType(docs.data ?? [], stayFrom), [docs.data, stayFrom]);
  const statusOf = (form: SocialForm) => formStatus(form, { data: merge.data, applicant, doc: form.docType ? (latestByType.get(form.docType) ?? null) : null, discharged });
  return { profile, docs, merge, applicant, discharged, latestByType, statusOf, loading: profile.isLoading || docs.isLoading || merge.isLoading };
}
