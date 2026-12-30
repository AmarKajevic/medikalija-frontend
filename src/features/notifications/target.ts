import { paths } from "@app/paths";
import type { AppNotification } from "./hooks";

const AREA: Record<string, string> = {
  medicine: paths.medicines,
  article: paths.articles,
  calendar: paths.calendar,
};

/** Kuda vodi klik na obaveštenje: profil korisnika, pa stranica oblasti (lekovi, kalendar...) */
export const notificationTarget = (n: AppNotification): string | undefined => (n.patientId ? paths.patient(n.patientId) : AREA[n.type]);
