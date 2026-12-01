import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";

// Izveštaj fizioterapeuta: nacrt (vidi samo autor) → potpisan (zaključan, vide ga uprava,
// doktor, sestre i fizioterapeuti). Štampa se sa logom ustanove, uz pregled pre štampe.
export type PhysioReportType = "initial" | "control" | "final";
export const PHYSIO_REPORT_TYPES: Array<{ value: PhysioReportType; label: string; short: string }> = [
  { value: "initial", label: "Prijemni izveštaj fizioterapeuta", short: "Prijemni" },
  { value: "control", label: "Kontrolni izveštaj fizioterapeuta", short: "Kontrolni" },
  { value: "final", label: "Završni izveštaj fizioterapeuta", short: "Završni" },
];
export const physioReportTitle = (t: PhysioReportType) => PHYSIO_REPORT_TYPES.find((x) => x.value === t)?.label ?? "Izveštaj fizioterapeuta";

export type MobilityLevel = "independent" | "aid" | "assisted" | "wheelchair" | "bedridden";
export const MOBILITY: Array<{ value: MobilityLevel; label: string }> = [
  { value: "independent", label: "Samostalno pokretan" },
  { value: "aid", label: "Uz pomagalo (štap, hodalica)" },
  { value: "assisted", label: "Uz pomoć druge osobe" },
  { value: "wheelchair", label: "Kolica" },
  { value: "bedridden", label: "Nepokretan (u krevetu)" },
];
export const mobilityLabel = (m: MobilityLevel | null | undefined) => MOBILITY.find((x) => x.value === m)?.label ?? "";

interface Person {
  _id: string;
  name: string;
  lastName: string;
  role?: string;
}

export interface PhysioReport {
  _id: string;
  patient: Person & { dateOfBirth?: string };
  author: Person;
  type: PhysioReportType;
  visitDate: string;
  diagnosis: string;
  anamnesis: string;
  findings: string;
  mobility: MobilityLevel | null;
  pain: number | null;
  goals: string;
  therapy: string;
  progress: string;
  recommendation: string;
  therapistName: string;
  status: "draft" | "signed";
  signedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PhysioReportInput {
  patientId?: string;
  type: PhysioReportType;
  visitDate: string;
  diagnosis: string;
  anamnesis: string;
  findings: string;
  mobility: MobilityLevel | "";
  pain: string;
  goals: string;
  therapy: string;
  progress: string;
  recommendation: string;
  therapistName: string;
}

/** Ko potpisuje: upisan fizioterapeut ili autor */
export const physioSigner = (r: Pick<PhysioReport, "therapistName" | "author">) => r.therapistName?.trim() || `${r.author.name} ${r.author.lastName}`.trim();

export const emptyPhysioInput = (patientId = "", therapistName = ""): PhysioReportInput => ({
  patientId,
  type: "control",
  visitDate: new Date().toISOString(),
  diagnosis: "",
  anamnesis: "",
  findings: "",
  mobility: "",
  pain: "",
  goals: "",
  therapy: "",
  progress: "",
  recommendation: "",
  therapistName,
});

export const physioInputFrom = (r: PhysioReport): PhysioReportInput => ({
  patientId: r.patient._id,
  type: r.type,
  visitDate: r.visitDate,
  diagnosis: r.diagnosis,
  anamnesis: r.anamnesis,
  findings: r.findings,
  mobility: r.mobility ?? "",
  pain: r.pain === null || r.pain === undefined ? "" : String(r.pain),
  goals: r.goals,
  therapy: r.therapy,
  progress: r.progress,
  recommendation: r.recommendation,
  therapistName: r.therapistName,
});

// ---------- API ----------
const KEY = ["physioReports"] as const;

export function usePhysioReports(q: { patientId?: string; mine?: boolean; status?: "draft" | "signed" }, enabled = true) {
  return useQuery({
    queryKey: [...KEY, "list", q],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (q.patientId) p.set("patientId", q.patientId);
      if (q.mine) p.set("mine", "1");
      if (q.status) p.set("status", q.status);
      return (await api.get(`/api/physio-reports?${p}`)).data.reports as PhysioReport[];
    },
    enabled,
  });
}

export function usePhysioReport(id: string) {
  return useQuery({
    queryKey: [...KEY, "one", id],
    queryFn: async () => (await api.get(`/api/physio-reports/${id}`)).data.report as PhysioReport,
    enabled: !!id,
  });
}

function useStore() {
  const qc = useQueryClient();
  return (report: PhysioReport) => {
    qc.setQueryData([...KEY, "one", report._id], report);
    qc.invalidateQueries({ queryKey: [...KEY, "list"] });
  };
}

export function useSavePhysioReport() {
  const store = useStore();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: PhysioReportInput }) =>
      (id ? await api.put(`/api/physio-reports/${id}`, input) : await api.post("/api/physio-reports", input)).data.report as PhysioReport,
    onSuccess: store,
  });
}

export function useSignPhysioReport() {
  const store = useStore();
  return useMutation({
    mutationFn: async (id: string) => (await api.post(`/api/physio-reports/${id}/sign`)).data.report as PhysioReport,
    onSuccess: store,
  });
}

export function useDeletePhysioReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => api.delete(`/api/physio-reports/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
