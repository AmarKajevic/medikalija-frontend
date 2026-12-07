import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { entryKeys } from "@features/nurse-entries/model";
import { refreshAfterSpecChange } from "@features/specification/lib/queries";

// Usluge perionice veša i higijenski paketi: katalog opcija (naziv + cena), unosi po korisniku i
// od koga je. Od doma = naplata u specifikaciji (unos socijalnog radnika odobrava uprava).

export type SupplyKind = "laundry" | "hygiene";
export type SupplyProvider = "home" | "relative" | "guardian" | "self" | "other";
export type SupplyStatus = "pending" | "processing" | "accepted" | "rejected" | "logged";

export const SUPPLY_KIND: Record<SupplyKind, { title: string; short: string; description: string }> = {
  laundry: { title: "Usluge perionice veša", short: "Perionica veša", description: "Pranje, peglanje i druge usluge perionice za korisnike." },
  hygiene: { title: "Higijenski paket", short: "Higijenski paket", description: "Higijenski paketi za korisnike i od koga su." },
};

export const PROVIDERS: Array<{ value: SupplyProvider; label: string; hint: string }> = [
  { value: "home", label: "Od doma", hint: "Naplaćuje se u specifikaciji" },
  { value: "relative", label: "Od srodnika", hint: "Samo se beleži" },
  { value: "guardian", label: "Od staratelja", hint: "Samo se beleži" },
  { value: "self", label: "Od korisnika", hint: "Samo se beleži" },
  { value: "other", label: "Drugo", hint: "Samo se beleži" },
];
export const providerLabel = (p: SupplyProvider) => PROVIDERS.find((x) => x.value === p)?.label ?? p;

export const STATUS_LABEL: Record<SupplyStatus, string> = {
  pending: "Čeka odobrenje",
  processing: "U obradi",
  accepted: "U specifikaciji",
  rejected: "Odbijeno",
  logged: "Zabeleženo",
};

export interface SupplyOption {
  _id: string;
  kind: SupplyKind;
  name: string;
  priceRSD: number;
  active: boolean;
}

interface Person {
  _id: string;
  name: string;
  lastName: string;
}

export interface SupplyEntry {
  _id: string;
  kind: SupplyKind;
  patient: Person | string;
  name: string;
  unitPriceRSD: number;
  amount: number;
  provider: SupplyProvider;
  providerName: string;
  date: string;
  note: string;
  status: SupplyStatus;
  rejectReason: string;
  chargedPrice: number;
  createdBy: (Person & { role?: string }) | string;
}

export interface PatientFacts {
  care: { mobility: string; selfCare: string; communication: string };
  contract: { priceEUR: number | null; room: string; categories: number[] } | null;
  laundry: Array<Pick<SupplyEntry, "_id" | "kind" | "name" | "amount" | "provider" | "providerName" | "date" | "status">>;
  hygiene: Array<Pick<SupplyEntry, "_id" | "kind" | "name" | "amount" | "provider" | "providerName" | "date" | "status">>;
  canManage: boolean;
}

const KEY = ["supplies"] as const;
const keys = {
  options: (kind: SupplyKind, all: boolean) => [...KEY, "options", kind, all] as const,
  entries: (filter: object) => [...KEY, "entries", filter] as const,
  facts: (patientId: string) => [...KEY, "facts", patientId] as const,
};

export function useSupplyOptions(kind: SupplyKind, { all = false, enabled = true } = {}) {
  return useQuery({
    queryKey: keys.options(kind, all),
    queryFn: async () => (await api.get(`/api/supplies/options?kind=${kind}${all ? "&all=1" : ""}`)).data.options as SupplyOption[],
    enabled,
  });
}

export function useSaveSupplyOption(kind: SupplyKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Pick<SupplyOption, "name" | "priceRSD" | "active">> & { id?: string }) =>
      (id ? (await api.put(`/api/supplies/options/${id}`, data)).data.option : (await api.post("/api/supplies/options", { kind, ...data })).data.option) as SupplyOption,
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "options", kind] }),
  });
}

export function useDeleteSupplyOption(kind: SupplyKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/api/supplies/options/${id}`)).data as { message: string },
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "options", kind] }),
  });
}

export interface EntryFilter {
  kind?: SupplyKind;
  patientId?: string;
  status?: string;
}

export function useSupplyEntries(filter: EntryFilter, enabled = true) {
  return useQuery({
    queryKey: keys.entries(filter),
    queryFn: async () => {
      const p = new URLSearchParams();
      if (filter.kind) p.set("kind", filter.kind);
      if (filter.patientId) p.set("patientId", filter.patientId);
      if (filter.status) p.set("status", filter.status);
      return (await api.get(`/api/supplies/entries?${p}`)).data.entries as SupplyEntry[];
    },
    enabled,
  });
}

export function usePatientFacts(patientId: string, enabled = true) {
  return useQuery({
    queryKey: keys.facts(patientId),
    queryFn: async () => (await api.get(`/api/supplies/patient/${patientId}/facts`)).data as PatientFacts,
    enabled: enabled && !!patientId,
    staleTime: 30_000,
  });
}

/** Posle unosa, odobrenja ili brisanja: unosi, "Osnovno", brojač odobrenja i specifikacija */
function useRefresh() {
  const qc = useQueryClient();
  return (patientId?: string) => {
    void qc.invalidateQueries({ queryKey: [...KEY, "entries"] });
    void qc.invalidateQueries({ queryKey: [...KEY, "facts"] });
    void qc.invalidateQueries({ queryKey: entryKeys.summary });
    if (patientId) refreshAfterSpecChange(qc, patientId);
  };
}

export interface NewSupplyEntry {
  kind: SupplyKind;
  patientId: string;
  optionId: string;
  amount: number;
  provider: SupplyProvider;
  providerName: string;
  date: string;
  note: string;
}

export function useCreateSupplyEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (body: NewSupplyEntry) => (await api.post("/api/supplies/entries", body)).data as { entry: SupplyEntry; message: string },
    onSuccess: (_d, body) => refresh(body.patientId),
  });
}

const patientIdOf = (e: SupplyEntry) => (typeof e.patient === "string" ? e.patient : e.patient._id);

export function useDeleteSupplyEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (e: SupplyEntry) => (await api.delete(`/api/supplies/entries/${e._id}`)).data as { message: string },
    onSuccess: (_d, e) => refresh(patientIdOf(e)),
  });
}

export function useReviewSupplyEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ entry, accept, reason }: { entry: SupplyEntry; accept: boolean; reason?: string }) =>
      (await api.post(`/api/supplies/entries/${entry._id}/${accept ? "accept" : "reject"}`, accept ? {} : { reason })).data as { message: string },
    onSuccess: (_d, v) => refresh(patientIdOf(v.entry)),
  });
}
