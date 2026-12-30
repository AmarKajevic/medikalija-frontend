import type { StaffActivity } from "@features/activity/model";

// Termin iz kalendara (oblik GET /api/calendar; celodnevni ima datume "YYYY-MM-DD")
export interface UpcomingEvent {
  id: string;
  title: string;
  allDay: boolean;
  start: string;
  end: string;
  calendar: string;
  patient?: { _id: string; name: string; lastName: string } | null;
}

export interface LowStockMedicine {
  _id: string;
  name: string;
  quantity: number;
  unitsPerPackage: number;
}

export interface PersonalDashboardStats {
  scope: "personal";
  activePatients: number;
  upcomingEvents: UpcomingEvent[];
  unreadNotifications: number;
  /** Moji unosi (poslednjih 30 dana) — isti oblik kao "Aktivnosti osoblja" */
  recentActivity: StaffActivity[];
}

/** Korisnik čija specifikacija ističe za ≤5 dana (ili je istekla) — prioritet na početnoj */
export interface ExpiringSpecification {
  patientId: string;
  name: string;
  lastName: string;
  dossierNumber: string;
  specificationId: string | null;
  startDate: string;
  endDate: string;
  /** 0 = ističe danas; negativno = isteklo pre toliko dana */
  daysLeft: number;
  totalPrice: number;
  itemsCount: number;
}

export interface FacilityDashboardStats {
  scope: "facility";
  patients: {
    active: number;
    discharged: number;
    admittedLast30Days: number;
  };
  staffByRole: { role: string; count: number }[];
  lowStockMedicines: LowStockMedicine[];
  upcomingEvents: UpcomingEvent[];
  unreadNotifications: number;
  /** Isti podaci kao stranica "Aktivnosti osoblja" (poslednjih 7 dana) */
  staffActivity: StaffActivity[];
  expiringSpecifications: ExpiringSpecification[];
  expiryWarningDays: number;
}

export type DashboardStats = PersonalDashboardStats | FacilityDashboardStats;
