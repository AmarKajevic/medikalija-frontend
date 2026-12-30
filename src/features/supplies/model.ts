import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { entryKeys } from "@features/nurse-entries/model";
import { refreshAfterSpecChange } from "@features/specification/lib/queries";
import { formatDay } from "@shared/lib/calendarDay";

// Usluge perionice veša, higijenski paketi i dodatne fizikalne terapije: katalog opcija (naziv + cena), unosi po korisniku i
// od koga je. Od doma = naplata u specifikaciji (unos socijalnog radnika odobrava uprava).

export type SupplyKind = "laundry" | "hygiene" | "physio";
export type SupplyProvider = "home" | "relative" | "guardian" | "self" | "other";
export type SupplyStatus = "pending" | "processing" | "accepted" | "rejected" | "logged";

export const SUPPLY_KIND: Record<SupplyKind, { title: string; short: string; description: string; placeholder: string; recordOnly?: boolean }> = {
  laundry: { title: "Usluge perionice veša", short: "Perionica veša", description: "Pranje, peglanje i druge usluge perionice za korisnike.", placeholder: "npr. Pranje i peglanje" },
  hygiene: { title: "Higijenski paket", short: "Higijenski paket", description: "Higijenski paketi za korisnike i od koga su.", placeholder: "npr. Mesečni paket" },
  physio: {
    title: "Dodatne fizikalne terapije",
    short: "Dodatna fizikalna",
    description: "Koliko je dodatnih fizikalnih terapija dodeljeno korisniku. Samo evidencija — ne ide u specifikaciju.",
    placeholder: "npr. Dve nedeljno",
    /** Samo se beleži: bez cene, bez „od koga je” i bez specifikacije */
    recordOnly: true,
  },
};

// Dva izbora pri unosu: od doma (naplaćuje se) ili od porodice, srodnika, staratelja i drugih (samo
// se beleži; ko tačno — u polje ispod). Stari unosi zadržavaju svoje oznake (PROVIDER_LABEL).
export const PROVIDERS: Array<{ value: SupplyProvider; label: string; hint: string }> = [
  { value: "home", label: "Od doma", hint: "Naplaćuje se u specifikaciji" },
  { value: "other", label: "Od porodice, srodnika, staratelja ili drugo", hint: "Ne naplaćuje se, samo se beleži" },
];
const PROVIDER_LABEL: Record<SupplyProvider, string> = { home: "Od doma", relative: "Od srodnika", guardian: "Od staratelja", self: "Od korisnika", other: "Nije od doma" };
export const providerLabel = (p: SupplyProvider) => PROVIDER_LABEL[p] ?? p;

export const STATUS_LABEL: Record<SupplyStatus, string> = {
  pending: "Čeka odobrenje",
  processing: "U obradi",
  accepted: "U specifikaciji",
  rejected: "Odbijeno",
  logged: "Zabeleženo",
};

/** Mesečna usluga: "svakog meseca od 01.09.2026." ili "mesečno, od 01.09.2026. do 30.11.2026." */
export function recurringText(e: Pick<SupplyEntry, "date" | "endDate">) {
  return e.endDate ? `mesečno, od ${formatDay(e.date)} do ${formatDay(e.endDate)}` : `svakog meseca od ${formatDay(e.date)}`;
}

/** Mesečna usluga koja je odobrena i još traje (može da se obustavi) */
export const isRunning = (e: Pick<SupplyEntry, "recurring" | "status" | "endDate">) => !!e.recurring && e.status === "accepted" && !e.endDate;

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
  /** Naplaćuje se svakog meseca (perioda) od `date` dok se ne obustavi */
  recurring?: boolean;
  /** Kada je korisnik prestao da koristi mesečnu uslugu (null = u toku) */
  endDate?: string | null;
  createdBy: (Person & { role?: string }) | string;
  /** Opcija (paket ili varijanta dodatne fizikalne); null = upisano kao "N puta nedeljno" */
  option?: string | null;
}

export type FactEntry = Pick<SupplyEntry, "_id" | "kind" | "name" | "amount" | "unitPriceRSD" | "provider" | "providerName" | "date" | "status" | "recurring" | "endDate"> & {
  /** Paket (id opcije) */
  option?: string | null;
  note?: string;
};

export interface PatientFacts {
  care: { mobility: string; selfCare: string; communication: string };
  contract: { priceEUR: number | null; room: string; categories: number[] } | null;
  laundry: FactEntry[];
  hygiene: FactEntry[];
  physio: FactEntry[];
  /** Urađene fizikalne terapije (redovne i vanredne), najnovije prve */
  physioDone?: Array<{ _id: string; name: string; extra: boolean; performedAt: string; status: "pending" | "processing" | "accepted" | "rejected" | "logged"; chargedPrice: number }>;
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
  /** Samo mesečne usluge koje traju */
  running?: boolean;
}

export function useSupplyEntries(filter: EntryFilter, enabled = true) {
  return useQuery({
    queryKey: keys.entries(filter),
    queryFn: async () => {
      const p = new URLSearchParams();
      if (filter.kind) p.set("kind", filter.kind);
      if (filter.patientId) p.set("patientId", filter.patientId);
      if (filter.status) p.set("status", filter.status);
      if (filter.running) p.set("running", "1");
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
  /** Prazno kod dodatne fizikalne zadate brojem puta nedeljno */
  optionId: string;
  /** Dodatna fizikalna bez opcije: koliko puta nedeljno */
  timesPerWeek?: number;
  amount: number;
  provider: SupplyProvider;
  providerName: string;
  date: string;
  note: string;
  recurring: boolean;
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

/** Izmena dodatne fizikalne terapije: opcija ili koliko puta nedeljno, datum i napomena */
export function useUpdatePhysioEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ entry, ...body }: { entry: SupplyEntry; optionId: string; timesPerWeek?: number; date: string; note: string }) =>
      (await api.put(`/api/supplies/entries/${entry._id}`, body)).data as { message: string },
    onSuccess: (_d, { entry }) => refresh(patientIdOf(entry)),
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

/** Obustava mesečne usluge (uprava): datum kada je korisnik prestao; prazno = ponovo traje */
export function useStopSupplyEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, endDate }: { id: string; patientId: string; endDate: string }) =>
      (await api.post(`/api/supplies/entries/${id}/stop`, { endDate })).data as { entry: SupplyEntry; message: string },
    onSuccess: (_d, v) => refresh(v.patientId),
  });
}
