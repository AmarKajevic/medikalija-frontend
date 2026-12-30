import { ReactNode } from "react";
import { LuActivity, LuBedDouble, LuBoxes, LuCalendarDays, LuClipboardCheck, LuClipboardList, LuFlaskConical, LuFolderOpen, LuHandHeart, LuHeartHandshake, LuNotebookPen, LuPackage, LuPencil, LuPill, LuReceipt, LuSettings, LuShirt, LuSparkles, LuStethoscope, LuUserCog, LuUsers } from "react-icons/lu";
import type { BadgeColor } from "@shared/ui/badge/Badge";

// Aktivnosti osoblja (GET /api/activity): isti prikaz na stranici "Aktivnosti osoblja" i na početnoj
// Radnje iz zapisnika (sve ostalo što osoblje uradi) imaju vrstu po oblasti
export type LogKind = "patients" | "dossier" | "billing" | "inventory" | "entries" | "reports" | "calendar" | "catalog" | "staff" | "settings" | "other";
export type Kind = "note" | "medicine" | "article" | "care" | "physio" | "analysis" | "social" | "medical" | "physioReport" | LogKind;
export type Status = "pending" | "processing" | "accepted" | "rejected" | "logged" | "direct" | "note" | "log";

export interface StaffActivity {
  id: string;
  kind: Kind;
  at: string;
  performedAt?: string;
  patient: { _id: string; name: string; lastName: string } | null;
  by: { _id: string; name: string; lastName: string; role: string } | null;
  title: string;
  detail: string;
  status: Status;
  /** Oblast radnje (npr. "Analize" kad je menjan cenovnik analiza) — prikazuje se kao vrsta */
  area?: string;
}

export const KIND: Record<Kind, { label: string; icon: ReactNode }> = {
  note: { label: "Učinak rada", icon: <LuNotebookPen /> },
  medicine: { label: "Lek", icon: <LuPill /> },
  article: { label: "Potrošni materijal", icon: <LuPackage /> },
  care: { label: "Nega", icon: <LuHeartHandshake /> },
  physio: { label: "Fizikalna terapija", icon: <LuActivity /> },
  analysis: { label: "Analize", icon: <LuFlaskConical /> },
  social: { label: "Socijalna beleška", icon: <LuHandHeart /> },
  medical: { label: "Lekarski izveštaj", icon: <LuStethoscope /> },
  physioReport: { label: "Izveštaj fizioterapeuta", icon: <LuActivity /> },
  patients: { label: "Korisnici", icon: <LuUsers /> },
  dossier: { label: "Dosije i karton", icon: <LuFolderOpen /> },
  billing: { label: "Specifikacija", icon: <LuReceipt /> },
  inventory: { label: "Zalihe", icon: <LuBoxes /> },
  entries: { label: "Odobravanje", icon: <LuClipboardCheck /> },
  reports: { label: "Lekarski izveštaj", icon: <LuStethoscope /> },
  calendar: { label: "Kalendar", icon: <LuCalendarDays /> },
  catalog: { label: "Šabloni i cene", icon: <LuClipboardList /> },
  staff: { label: "Osoblje", icon: <LuUserCog /> },
  settings: { label: "Podešavanja", icon: <LuSettings /> },
  other: { label: "Izmena", icon: <LuPencil /> },
};

// Nepoznata vrsta (npr. nova na serveru) se prikazuje kao opšta izmena
export const kindOf = (k: string) => KIND[k as Kind] ?? KIND.other;

// Oblast iz zapisnika (cenovnik analiza, perionica...) ima prednost nad opštom vrstom ("Šabloni i cene")
const AREA_ICON: Record<string, ReactNode> = {
  Analize: <LuFlaskConical />,
  Nega: <LuHeartHandshake />,
  "Fizikalna terapija": <LuActivity />,
  "Dodatne fizikalne terapije": <LuActivity />,
  "Učinak rada": <LuNotebookPen />,
  Smeštaj: <LuBedDouble />,
  "Perionica veša": <LuShirt />,
  "Higijenski paket": <LuSparkles />,
  Kalendar: <LuCalendarDays />,
};
export const shownKind = (a: Pick<StaffActivity, "kind" | "area">) => (a.area ? { label: a.area, icon: AREA_ICON[a.area] ?? kindOf(a.kind).icon } : kindOf(a.kind));

export const STATUS: Record<Status, { label: string; color: BadgeColor } | null> = {
  pending: { label: "Čeka odobrenje", color: "warning" },
  processing: { label: "Čeka odobrenje", color: "warning" },
  accepted: { label: "U specifikaciji", color: "success" },
  rejected: { label: "Odbijeno", color: "error" },
  logged: { label: "Zabeleženo · ne naplaćuje se", color: "light" },
  direct: { label: "Uprava · u specifikaciji", color: "info" },
  note: null,
  log: null,
};

export const stamp = (iso: string) => new Date(iso).toLocaleString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const fullName = (p: { name: string; lastName?: string } | null) => (p ? `${p.name} ${p.lastName ?? ""}`.trim() : "Nepoznato");
