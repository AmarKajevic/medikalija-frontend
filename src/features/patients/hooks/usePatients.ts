import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getPatients } from "@features/patients/api/getPatients";

/** Kada je korisnik dodat: createdAt, a za stare zapise vreme iz _id (prvih 8 heks cifara = sekunde) */
export const addedAt = (p: { _id: string; createdAt?: string }) =>
  p.createdAt ? Date.parse(p.createdAt) : /^[0-9a-f]{24}$/i.test(p._id) ? parseInt(p._id.slice(0, 8), 16) * 1000 : 0;

/** Poslednji dodati korisnici prvi */
export const newestFirst = <T extends { _id: string; createdAt?: string }>(list: T[]) => [...list].sort((a, b) => addedAt(b) - addedAt(a));

const dossierCollator = new Intl.Collator("sr", { numeric: true, sensitivity: "base" });
/**
 * Po broju dosijea od manjeg ka većem (brojevi se porede kao brojevi: 2 < 10, "SR-2026/9" < "SR-2026/10");
 * korisnici bez broja idu na kraj, poslednji dodati prvi.
 */
export const byDossierNumber = <T extends { _id: string; createdAt?: string; dossierNumber?: string }>(list: T[]) => {
  const num = (p: T) => p.dossierNumber?.trim() ?? "";
  const withNo = list.filter(num).sort((a, b) => dossierCollator.compare(num(a), num(b)));
  return [...withNo, ...newestFirst(list.filter((p) => !num(p)))];
};

export const usePatients = () => {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["patients"],
    // Lista mora da prikaže i korisnika kog je upravo dodao neko drugi (ili sa drugog uređaja):
    // učitava se pri svakom otvaranju, po povratku na prozor i na svaki minut dok je otvorena
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    queryFn: async () => {
      const data = await getPatients();
      // Lista već ima podatke svakog pacijenta: profil iz liste se otvara odmah,
      // bez čekanja na zaseban zahtev (postojeći, sveži podaci se ne prepisuju)
      for (const p of (data?.patients ?? []) as Array<{ _id: string }>) {
        if (!qc.getQueryData(["patient", p._id])) qc.setQueryData(["patient", p._id], p);
      }
      return data;
    },
  });
};
