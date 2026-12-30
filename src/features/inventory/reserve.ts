import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";

// Rezerva lekova (uprava): lekovi skinuti sa stanja koji se mogu vratiti pacijentu ili domu.
// Koriste je stranica "Rezerva lekova" i kartica "Zalihe" na profilu korisnika.
export interface ReserveItem {
  _id: string;
  name: string;
  amount: number;
  source: "home" | "family";
  /** Lek (podrazumevano, i stari zapisi) ili potrošni materijal */
  kind?: "medicine" | "article";
  patient?: string;
  pricePerUnit?: number;
  createdAt: string;
}

export const useReserve = (enabled = true) =>
  useQuery({
    queryKey: ["reserve"],
    queryFn: async (): Promise<ReserveItem[]> => (await api.get("/api/medicine-reserve")).data.reserve ?? [],
    enabled,
  });

const useRefreshReserve = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["reserve"] });
    qc.invalidateQueries({ queryKey: ["medicines"] });
    qc.invalidateQueries({ queryKey: ["familyStockMedicines"] });
    qc.invalidateQueries({ queryKey: ["patientStock"] });
    qc.invalidateQueries({ queryKey: ["patientStockArticles"] });
    qc.invalidateQueries({ queryKey: ["articles"] });
  };
};

export const useReturnFromReserve = () => {
  const refresh = useRefreshReserve();
  return useMutation({
    mutationFn: (v: { reserveId: string; amount: number; destination: "home" | "family" }) => api.post("/api/medicine-reserve/return", v),
    onSuccess: refresh,
  });
};

export const useDeleteReserve = () => {
  const refresh = useRefreshReserve();
  return useMutation({ mutationFn: (id: string) => api.delete(`/api/medicine-reserve/${id}`), onSuccess: refresh });
};
