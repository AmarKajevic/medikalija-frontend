export type SpecificationItemCategory = "medicine" | "articles" | "combination" | "bundle" | "professional" | "care" | "physio" | "extra";

export type SpecificationItem = {
  _id: string;
  name: string;
  category?: SpecificationItemCategory | string;
  formattedName?: string;
  amount: number;
  price: number;
  date?: string;
  analyses?: Array<{ _id: string; name: string; price: number }>;
  /** Lekovi: grupa (oral, parenteral, ointment, gel, syrup, solution, suppository) */
  form?: string;
  /** Zapremina komada (ml) leka/potrošnog materijala: količina 0,3 = 300 ml */
  volume?: number | null;
  entries?: Array<{ _id: string; homeAmount?: number; familyAmount?: number; price?: number; date?: string }>;
};

export type Specification = {
  _id: string;
  patientName: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
  extraCosts?: number;
  isActive?: boolean;
  /** Vanstandardni period: ručni datumi van redovnog niza perioda */
  nonStandard?: boolean;
  items: SpecificationItem[];
  /** Napomena uprave — štampa se ispod tabela specifikacije */
  note?: string;
  /** Lista perioda (istorija) šalje samo broj stavki, bez stavki */
  itemsCount?: number;
  billing?: {
    lowerExchangeRate: number;
    middleExchangeRate: number;
    includeDebt?: boolean;
    includeLodging?: boolean;
    previousDebtEUR: number;
    previousDebtRSD: number;
    nextLodgingEUR: number;
    nextLodgingRSD: number;
    nextLodgingOption?: string;
    earlyLodgingOption?: string;
    /** Napomena uz vanstandardni smeštaj (štampa se u istom redu) */
    earlyLodgingNote?: string;
    /** Naziv vanstandardnog smeštaja — štampa se tačno ovako umesto "Smeštaj za period …" */
    earlyLodgingTitle?: string;
    includeEarlyLodging?: boolean;
    earlyLodgingEUR?: number;
    earlyLodgingRSD?: number;
    specEUR: number;
    totalRSD: number;
    totalEUR: number;
    nextPeriodStart: string;
    nextPeriodEnd: string;
  };
  patientId?: string;
};

// Odgovor /api/medicine/use i /api/articles/use
export type ConsumeResponse = {
  success: boolean;
  message: string;
  familyUsed: number;
  homeUsed: number;
  specification: Specification | null;
};
