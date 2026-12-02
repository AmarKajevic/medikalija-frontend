import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";

// Šablon PDF specifikacije (Podešavanja → Specifikacija): redosled i uključenost delova,
// naslovi, tekstovi za račun, boja i veličina slova. Server (services/specTemplate.ts) je izvor
// istine i uvek vraća potpun šablon; ova kopija podrazumevanih služi za prvi prikaz i testove.

export const SECTION_KEYS = ["header", "patient", "lodging", "physio", "items", "totals", "note", "payment", "qr", "signatures"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export interface SpecSection {
  key: SectionKey;
  enabled: boolean;
  /** Naslov u PDF-u; prazno = bez naslova. Podržava {period}, {sledeciPeriod}, {korisnik} */
  title: string;
}

export interface SpecTemplateTexts {
  paymentInstructions: string;
  legalNote: string;
  footer: string;
  signatureLeft: string;
  signatureRight: string;
  responsiblePerson: string;
  qrCaption: string;
}

export interface SpecTemplate {
  sections: SpecSection[];
  accentColor: string;
  fontSize: number;
  headerAlign: "left" | "center";
  groupItems: boolean;
  texts: SpecTemplateTexts;
  shareDays: number;
}

export const DEFAULT_SECTION_TITLES: Record<SectionKey, string> = {
  header: "",
  patient: "",
  lodging: "",
  physio: "Vanredna fizikalna terapija za period: {period}",
  items: "Specifikacija troškova za period: {period}",
  totals: "Konačan obračun",
  note: "Napomena:",
  payment: "Podaci za uplatu",
  qr: "Pregled na mreži",
  signatures: "",
};

export const DEFAULT_SPEC_TEMPLATE: SpecTemplate = {
  sections: SECTION_KEYS.map((key) => ({ key, enabled: key !== "signatures", title: DEFAULT_SECTION_TITLES[key] })),
  accentColor: "#2c712e",
  fontSize: 11,
  headerAlign: "left",
  groupItems: false,
  texts: {
    paymentInstructions: "Molimo da uplatu izvršite u roku od 8 dana od prijema specifikacije. U svrsi uplate navedite ime i prezime korisnika i period.",
    legalNote: "",
    footer: "",
    signatureLeft: "Sastavio",
    signatureRight: "Odgovorno lice",
    responsiblePerson: "",
    qrCaption: "Skenirajte kod telefonom da vidite specifikaciju na mreži.",
  },
  shareDays: 60,
};

/** Opis delova za uređivač šablona */
export const SECTION_META: Record<SectionKey, { label: string; description: string; titlePlaceholder?: string; titled: boolean }> = {
  header: { label: "Zaglavlje ustanove", description: "Logo, naziv, adresa, PIB, MB i kontakt iz podataka ustanove.", titled: false },
  patient: { label: "Korisnik", description: "Ime i prezime korisnika. Naslov se štampa iznad imena (npr. „SPECIFIKACIJA TROŠKOVA”).", titlePlaceholder: "npr. SPECIFIKACIJA TROŠKOVA", titled: true },
  lodging: { label: "Dug i smeštaj", description: "Dug iz prethodnog perioda i smeštaj za sledeći period (samo ako su uključeni u obračun).", titlePlaceholder: "bez naslova", titled: true },
  physio: { label: "Vanredna fizikalna terapija", description: "Posebna tabela, samo kad u periodu ima fizikalne terapije.", titled: true },
  items: { label: "Stavke specifikacije", description: "Lekovi, potrošni materijal, analize, usluge i ostali troškovi.", titled: true },
  totals: { label: "Konačan obračun", description: "Smeštaj, fizikalna, specifikacija troškova, dug i ukupno za uplatu.", titled: true },
  note: { label: "Napomena", description: "Napomena uz specifikaciju (unosi se u specifikaciji korisnika).", titled: true },
  payment: { label: "Podaci za uplatu", description: "Tekući račun ustanove, uputstvo za uplatu i pravna napomena.", titled: true },
  qr: { label: "QR kod", description: "Kod koji otvara specifikaciju na mreži (link važi ograničeno vreme).", titled: true },
  signatures: { label: "Potpisi", description: "Mesta za potpis (npr. „Sastavio” i „Odgovorno lice”).", titled: false },
};

/** Zamena {period}, {sledeciPeriod} i {korisnik} u naslovima */
export function fillTitle(title: string, vars: { period: string; nextPeriod: string; patient: string }) {
  return title.replace(/\{period\}/g, vars.period).replace(/\{sledeciPeriod\}/g, vars.nextPeriod).replace(/\{korisnik\}/g, vars.patient);
}

export const isSectionOn = (t: SpecTemplate, key: SectionKey) => t.sections.some((s) => s.key === key && s.enabled);

const templateKey = ["spec-template"] as const;

export function useSpecTemplate(enabled = true) {
  const query = useQuery({
    queryKey: templateKey,
    queryFn: async () => (await api.get("/api/settings/spec-template")).data.template as SpecTemplate,
    staleTime: 5 * 60_000,
    enabled,
  });
  return { ...query, template: query.data ?? DEFAULT_SPEC_TEMPLATE };
}

export function useSaveSpecTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (template: SpecTemplate) => (await api.put("/api/settings/spec-template", template)).data.template as SpecTemplate,
    onSuccess: (template) => qc.setQueryData(templateKey, template),
  });
}

export function useResetSpecTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.delete("/api/settings/spec-template")).data.template as SpecTemplate,
    onSuccess: (template) => qc.setQueryData(templateKey, template),
  });
}
