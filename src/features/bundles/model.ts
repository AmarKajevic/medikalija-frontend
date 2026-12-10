import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { refreshAfterSpecChange } from "@features/specification/lib/queries";
import type { Specification } from "@features/specification/types/types";

// Kombinacije stavki: admin unapred složi lekove, potrošni materijal, analize, stručne usluge i
// druge troškove; uprava kombinaciju jednim klikom dodaje u specifikaciju (jedna stavka „A + B + C”,
// lekovi i materijal prvo sa porodičnog stanja).

export type BundleKind = "medicine" | "article" | "analysis" | "professional" | "extra";

export const BUNDLE_KINDS: Array<{ value: BundleKind; label: string; unit: string; whole?: boolean }> = [
  { value: "medicine", label: "Lek", unit: "kom." },
  { value: "article", label: "Potrošni materijal", unit: "kom." },
  { value: "analysis", label: "Analize", unit: "put", whole: true },
  { value: "professional", label: "Stručna usluga", unit: "put", whole: true },
  { value: "extra", label: "Drugi trošak", unit: "put", whole: true },
];
export const bundleKindLabel = (k: BundleKind) => BUNDLE_KINDS.find((x) => x.value === k)?.label ?? k;

export interface BundleItem {
  kind: BundleKind;
  ref: string;
  name: string;
  amount: number;
}

export interface Bundle {
  _id: string;
  name: string;
  note: string;
  items: BundleItem[];
  active: boolean;
}

export interface Choice {
  _id: string;
  name: string;
  /** Cena za 1 (RSD) */
  price: number;
  /** Lekovi i materijal: stanje doma */
  stock?: number;
}
export type Choices = Record<BundleKind, Choice[]>;

const KEY = ["bundles"] as const;

export function useBundles({ all = false, enabled = true } = {}) {
  return useQuery({
    queryKey: [...KEY, "list", all],
    queryFn: async () => (await api.get(`/api/bundles${all ? "?all=1" : ""}`)).data.bundles as Bundle[],
    enabled,
  });
}

/** Lekovi, materijal, analize, usluge i troškovi sa cenama — za sastavljanje i za prikaz cene */
export function useBundleChoices(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "choices"],
    queryFn: async () => (await api.get("/api/bundles/choices")).data.choices as Choices,
    enabled,
    staleTime: 30_000,
  });
}

/** Trenutna cena kombinacije (po cenovniku); null = neka stavka više ne postoji */
export function bundleTotal(items: BundleItem[], choices: Choices | undefined): number | null {
  if (!choices) return null;
  let total = 0;
  for (const it of items) {
    const c = choices[it.kind]?.find((x) => x._id === it.ref);
    if (!c) return null;
    total += c.price * it.amount;
  }
  return Math.round(total * 100) / 100;
}

export type BundleInput = Pick<Bundle, "name" | "note" | "items"> & { active?: boolean };

export function useSaveBundle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: BundleInput & { id?: string }) =>
      (id ? (await api.put(`/api/bundles/${id}`, body)).data : (await api.post("/api/bundles", body)).data) as { bundle: Bundle; message: string },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteBundle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/api/bundles/${id}`)).data as { message: string },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useChargeBundle(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, specificationId }: { id: string; specificationId?: string }) =>
      (await api.post(`/api/bundles/${id}/charge`, { patientId, specificationId })).data as { specification: Specification; partial: boolean; message: string },
    onSuccess: (res) => {
      refreshAfterSpecChange(qc, patientId, res.specification);
      void qc.invalidateQueries({ queryKey: [...KEY, "choices"] });
    },
  });
}
