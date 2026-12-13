import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { NAVIGATION } from "@app/navigation";

// Pomoćnik "Pomoć" (API: /api/help): odgovara kako se koristi aplikacija.
// Uz pitanje šaljemo samo ulogu (server je zna) i naziv stranice — nikakve podatke o pacijentu.

export interface HelpTurn {
  role: "user" | "assistant";
  text: string;
}

export function useHelpStatus() {
  return useQuery({
    queryKey: ["help-status"],
    queryFn: async () => ((await api.get("/api/help/status")).data as { enabled: boolean }).enabled,
    staleTime: 30 * 60_000,
  });
}

export async function askHelp(question: string, history: HelpTurn[], page: { path: string; title: string; tab?: string }) {
  const res = await api.post("/api/help/ask", { question, history, page });
  return (res.data as { answer: string }).answer;
}

/** Ocena odgovora (👍/👎) — po lošim ocenama se dopunjava uputstvo pomoćnika */
export async function rateHelp({ question, answer, rating, path }: { question: string; answer: string; rating: "up" | "down"; path: string }) {
  await api.post("/api/help/feedback", { question, answer, rating, page: { path } });
}

/** Naziv stranice za pomoćnika (iz menija, bez imena pacijenta) */
export function pageTitleFor(pathname: string): string {
  if (/^\/patients\/[^/]+\/specifications/.test(pathname)) return "Istorija specifikacija korisnika";
  if (/^\/patients\/[^/]+\/schedule/.test(pathname)) return "Raspored obračunskih perioda korisnika";
  if (/^\/patients\/[^/]+/.test(pathname)) return "Profil korisnika";
  if (pathname.startsWith("/specifications/")) return "Specifikacija";
  if (pathname.startsWith("/reports/")) return "Lekarski izveštaj";
  if (pathname.startsWith("/physio/reports/")) return "Izveštaj fizioterapeuta";
  let best = "";
  let bestLen = -1;
  for (const group of NAVIGATION) {
    for (const item of group.items) {
      const hit = item.to === "/" ? pathname === "/" : pathname === item.to || pathname.startsWith(`${item.to}/`);
      if (hit && item.to.length > bestLen) {
        best = item.label;
        bestLen = item.to.length;
      }
    }
  }
  return best;
}

/** Predlozi pitanja za početak, po ulozi */
export function suggestionsFor(role?: string): string[] {
  switch (role) {
    case "admin":
    case "main-nurse":
      return ["Kako da odobrim unose sestara?", "Kako da dodam kombinaciju u specifikaciju?", "Kako da pošaljem specifikaciju porodici?", "Kako da pozovem novog zaposlenog?"];
    case "nurse":
      return ["Kako da upišem urađenu negu?", "Kako da upišem šta je porodica donela?", "Gde vidim šta je doktor radio?"];
    case "caregiver":
      return ["Kako da upišem urađenu negu?", "Gde vidim šta sam upisala?"];
    case "doctor":
      return ["Kako da napišem i potpišem izveštaj?", "Kako da zakažem kontrolu?"];
    case "social-worker":
      return ["Kako da dodam novog korisnika?", "Kako da popunim obrazac za korisnika?", "Šta znači „Kasni N dana”?"];
    case "physiotherapist":
      return ["Kako da upišem urađenu terapiju?", "Kako da napišem izveštaj?"];
    default:
      return ["Kako da nađem korisnika?"];
  }
}
