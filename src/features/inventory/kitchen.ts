import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import type { InventoryKind } from "@features/inventory/model";

/** Izdato kuhinji sa stanja doma (ne ide nijednom korisniku u specifikaciju) */
export interface KitchenIssue {
  _id: string;
  kind: InventoryKind;
  item: string;
  name: string;
  amount: number;
  unitPrice: number;
  date: string;
  note?: string;
  createdBy?: { name?: string; lastName?: string } | null;
}

export interface KitchenRange {
  from: string;
  to: string;
}

const KEY = ["kitchenIssues"];

export const useKitchenIssues = (range: KitchenRange) =>
  useQuery({
    queryKey: [...KEY, range.from, range.to],
    queryFn: async () => (await api.get<{ issues: KitchenIssue[] }>("/api/stock-issues", { params: range })).data.issues,
  });

// Menja se stanje leka/materijala: osvežavaju se i spiskovi i stranica stavke
const refreshStock = (qc: ReturnType<typeof useQueryClient>, kind: InventoryKind) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: KEY }),
    qc.invalidateQueries({ queryKey: kind === "medicine" ? ["medicines"] : ["articles"] }),
    qc.invalidateQueries({ queryKey: [kind] }),
  ]);

export const useIssueToKitchen = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { kind: InventoryKind; itemId: string; amount: number; date: string; note: string }) =>
      (await api.post<{ issue: KitchenIssue }>("/api/stock-issues", input)).data,
    onSuccess: (_d, v) => refreshStock(qc, v.kind),
  });
};

export const useCancelKitchenIssue = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (issue: KitchenIssue) => (await api.delete<{ message: string }>(`/api/stock-issues/${issue._id}`)).data,
    onSuccess: (_d, issue) => refreshStock(qc, issue.kind),
  });
};
