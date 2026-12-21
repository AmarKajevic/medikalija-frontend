import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { defaultParts, type SpecPart } from "./parts";

// Šablon PDF specifikacije (Podešavanja → Specifikacija): raspored delova (redosled i širina —
// delovi se slažu jedan pored drugog dok ima mesta u redu), dodatna polja, naslovi, tekstovi,
// boja i stil. Server (services/specTemplate.ts) je izvor istine i uvek vraća potpun šablon;
// ova kopija podrazumevanih služi za prvi prikaz i testove.

export const SECTION_KEYS = ["header", "qr", "docInfo", "patient", "lodging", "physio", "items", "totals", "note", "payment", "signatures"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
export type CustomKey = `custom-${string}`;

export type SectionWidth = "full" | "twoThirds" | "half" | "third";
export type SectionAlign = "left" | "center" | "right";
export type CustomKind = "text" | "space" | "line";

export interface SpecSection {
  key: SectionKey | CustomKey;
  enabled: boolean;
  /** Naslov u PDF-u; prazno = bez naslova. Podržava polja za zamenu (PLACEHOLDERS) */
  title: string;
  width: SectionWidth;
  align: SectionAlign;
  /** Elementi ugrađenog dela (logo, naziv, kolone, redovi...) redom; vidi parts.ts */
  parts?: SpecPart[];
  /** Samo dodatna polja */
  kind?: CustomKind;
  text?: string;
  boxed?: boolean;
}

export interface SpecStyle {
  header: "line" | "band" | "card" | "plain";
  table: "grid" | "lines" | "striped" | "soft";
  total: "plain" | "highlight" | "callout";
  titles: "plain" | "caps" | "underline" | "bar";
  /** Traka u boji naglaska na vrhu strane */
  stripe: boolean;
}

/**
 * QR kod na specifikaciji je NBS IPS QR za plaćanje: skenira se u aplikaciji banke (iznos, račun i svrha su upisani).
 * Šifra plaćanja i svrha važe i za dugme "Plati" na stranici za pregled (link iz mejla).
 */
export interface SpecQr {
  pay: boolean;
  /** Šifra plaćanja (SF), tri cifre */
  paymentCode: string;
  /** Svrha plaćanja; podržava polja ({korisnik}, {period}...), skraćuje se na 35 znakova */
  purpose: string;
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
  style: SpecStyle;
  groupItems: boolean;
  texts: SpecTemplateTexts;
  shareDays: number;
  qr: SpecQr;
}

export const DEFAULT_SECTION_TITLES: Record<SectionKey, string> = {
  header: "",
  docInfo: "SPECIFIKACIJA TROŠKOVA",
  patient: "",
  lodging: "",
  physio: "Vanredna fizikalna terapija za period: {period}",
  items: "Specifikacija troškova za period: {period}",
  totals: "Konačan obračun",
  note: "Napomena:",
  payment: "Podaci za uplatu",
  qr: "Plaćanje QR kodom",
  signatures: "",
};

const DEFAULT_ALIGN: Partial<Record<SectionKey, SectionAlign>> = { patient: "center", docInfo: "right", qr: "right" };
// Podrazumevano: zaglavlje levo, QR kod u gornjem desnom uglu
const DEFAULT_WIDTH: Partial<Record<SectionKey, SectionWidth>> = { header: "twoThirds", qr: "third" };
const QR_CAPTION = "Skenirajte kod u aplikaciji svoje banke: iznos, račun i svrha uplate se popunjavaju sami.";

const DEFAULT_TEXTS: SpecTemplateTexts = {
  paymentInstructions: "Molimo da uplatu izvršite u roku od 8 dana od prijema specifikacije. U svrsi uplate navedite ime i prezime korisnika i period.",
  legalNote: "",
  footer: "",
  signatureLeft: "Sastavio",
  signatureRight: "Odgovorno lice",
  responsiblePerson: "",
  qrCaption: QR_CAPTION,
};

const builtIn = (key: SectionKey, enabled: boolean): SpecSection => ({
  key,
  enabled,
  title: DEFAULT_SECTION_TITLES[key],
  width: DEFAULT_WIDTH[key] ?? "full",
  align: DEFAULT_ALIGN[key] ?? "left",
  parts: defaultParts(key, DEFAULT_TEXTS),
});

/** Elementi dela; stari šabloni (bez elemenata) dobijaju podrazumevane iz svojih tekstova */
export const partsOf = (t: Pick<SpecTemplate, "texts">, s: SpecSection): SpecPart[] => (s.parts?.length ? s.parts : defaultParts(s.key, t.texts ?? DEFAULT_TEXTS));

export const DEFAULT_STYLE: SpecStyle = { header: "line", table: "grid", total: "highlight", titles: "plain", stripe: false };
export const DEFAULT_QR: SpecQr = { pay: true, paymentCode: "221", purpose: "Smeštaj {korisnik}" };

export const DEFAULT_SPEC_TEMPLATE: SpecTemplate = {
  sections: SECTION_KEYS.map((key) => builtIn(key, key !== "signatures" && key !== "docInfo")),
  accentColor: "#2c712e",
  fontSize: 11,
  style: DEFAULT_STYLE,
  groupItems: false,
  texts: DEFAULT_TEXTS,
  shareDays: 60,
  qr: DEFAULT_QR,
};

export const MAX_CUSTOM = 12;

export const isCustomKey = (key: string): key is CustomKey => key.startsWith("custom-");

/** Opis ugrađenih delova za uređivač šablona; `aligned` = poravnanje ima smisla */
export const SECTION_META: Record<SectionKey, { label: string; short: string; description: string; titlePlaceholder?: string; titled: boolean; aligned?: boolean }> = {
  header: { label: "Zaglavlje ustanove", short: "Zaglavlje", description: "Logo, naziv, adresa, PIB, MB i kontakt iz podataka ustanove.", titled: false, aligned: true },
  docInfo: { label: "Podaci o dokumentu", short: "Dokument", description: "Naslov dokumenta, period, datum izdavanja i iznos za uplatu — obično desno od zaglavlja.", titlePlaceholder: "npr. SPECIFIKACIJA TROŠKOVA", titled: true, aligned: true },
  patient: { label: "Korisnik", short: "Korisnik", description: "Ime i prezime korisnika. Naslov se štampa iznad imena (npr. „SPECIFIKACIJA TROŠKOVA”).", titlePlaceholder: "npr. SPECIFIKACIJA TROŠKOVA", titled: true, aligned: true },
  lodging: { label: "Dug i smeštaj", short: "Dug i smeštaj", description: "Dug iz prethodnog perioda i smeštaj za sledeći period (samo ako su uključeni u obračun).", titlePlaceholder: "bez naslova", titled: true },
  physio: { label: "Vanredna fizikalna terapija", short: "Fizikalna", description: "Posebna tabela, samo kad u periodu ima fizikalne terapije.", titled: true },
  items: { label: "Stavke specifikacije", short: "Stavke", description: "Lekovi, potrošni materijal, analize, usluge i ostali troškovi.", titled: true },
  totals: { label: "Konačan obračun", short: "Obračun", description: "Smeštaj, fizikalna, specifikacija troškova, dug i ukupno za uplatu.", titled: true },
  note: { label: "Napomena", short: "Napomena", description: "Napomena uz specifikaciju (unosi se u specifikaciji korisnika).", titled: true, aligned: true },
  payment: { label: "Podaci za uplatu", short: "Uplata", description: "Tekući račun ustanove, uputstvo za uplatu i pravna napomena.", titled: true, aligned: true },
  qr: { label: "QR kod za plaćanje", short: "QR kod", description: "NBS IPS QR kod: skenira se u aplikaciji banke i uplata je popunjena (račun, iznos, svrha).", titled: true },
  signatures: { label: "Potpisi", short: "Potpisi", description: "Mesta za potpis (npr. „Sastavio” i „Odgovorno lice”).", titled: false },
};

export const CUSTOM_META: Record<CustomKind, { label: string; description: string }> = {
  text: { label: "Tekst", description: "Slobodan tekst sa naslovom; može sadržati polja kao {korisnik} ili {ukupnoRSD}." },
  space: { label: "Prazan prostor", description: "Prazno mesto: gura susedni deo levo ili desno, ili pravi razmak." },
  line: { label: "Linija", description: "Vodoravna linija u boji naglaska." },
};

/** Naziv dela za prikaz u uređivaču */
export function sectionLabel(s: SpecSection): string {
  if (!isCustomKey(s.key)) return SECTION_META[s.key].label;
  const kind = CUSTOM_META[s.kind ?? "text"].label;
  const hint = (s.title || s.text || "").split("\n")[0]!.trim();
  return s.kind === "text" || !s.kind ? (hint ? `${kind}: ${hint.slice(0, 40)}` : kind) : kind;
}

/** Udeo širine reda */
export const WIDTH_FRACTION: Record<SectionWidth, number> = { full: 1, twoThirds: 2 / 3, half: 1 / 2, third: 1 / 3 };
export const WIDTH_LABEL: Record<SectionWidth, string> = { full: "Cela širina", twoThirds: "Dve trećine", half: "Polovina", third: "Trećina" };

/**
 * Slaganje delova u redove: deo staje pored prethodnog dok zbir širina ne pređe ceo red
 * (isto u PDF-u, na stranici za pregled i u uređivaču).
 */
export function layoutRows<T extends { width: SectionWidth }>(items: T[]): T[][] {
  const rows: T[][] = [];
  let used = 1;
  for (const item of items) {
    const w = WIDTH_FRACTION[item.width];
    if (used + w > 1.001) {
      rows.push([item]);
      used = w;
    } else {
      rows[rows.length - 1]!.push(item);
      used += w;
    }
  }
  return rows;
}

/**
 * Redovi kao kolone: deo koji sam ne popunjava red, a iste je širine kao prvi delovi
 * prethodnog reda, ide ispod njih u istu kolonu (npr. "Podaci za uplatu" ispod "Napomene",
 * pored visokog "Obračuna") — bez praznog prostora i bez prelaska na sledeću stranu.
 */
export function columnRows<T extends { width: SectionWidth }>(items: T[]): T[][][] {
  const out: T[][][] = [];
  for (const row of layoutRows(items)) {
    const prev = out[out.length - 1];
    const used = row.reduce((sum, b) => sum + WIDTH_FRACTION[b.width], 0);
    if (prev && used < 0.999 && row.length <= prev.length && row.every((b, i) => b.width === prev[i]![0]!.width && b.width !== "full")) {
      row.forEach((b, i) => prev[i]!.push(b));
      continue;
    }
    out.push(row.map((b) => [b]));
  }
  return out;
}

/** Polja koja se mogu koristiti u naslovima i tekstu dodatnih polja */
export const PLACEHOLDERS: Array<{ token: string; label: string }> = [
  { token: "{korisnik}", label: "ime korisnika" },
  { token: "{period}", label: "period specifikacije" },
  { token: "{sledeciPeriod}", label: "sledeći period smeštaja" },
  { token: "{datum}", label: "datum izdavanja" },
  { token: "{ukupnoRSD}", label: "ukupno za uplatu (RSD)" },
  { token: "{ukupnoEUR}", label: "ukupno za uplatu (EUR)" },
  { token: "{ustanova}", label: "naziv ustanove" },
  { token: "{podnaslov}", label: "podnaslov ustanove" },
  { token: "{adresa}", label: "adresa ustanove" },
  { token: "{mesto}", label: "mesto" },
  { token: "{pib}", label: "PIB" },
  { token: "{mb}", label: "matični broj" },
  { token: "{sifra}", label: "šifra delatnosti" },
  { token: "{telefon}", label: "telefon" },
  { token: "{email}", label: "e-mail ustanove" },
  { token: "{web}", label: "sajt" },
  { token: "{racun}", label: "naziv banke i tekući račun" },
  { token: "{napomena}", label: "napomena iz specifikacije" },
  { token: "{link}", label: "link za pregled na mreži" },
];

export interface FillVars {
  period: string;
  nextPeriod: string;
  patient: string;
  date?: string;
  totalRSD?: string;
  totalEUR?: string;
  facility?: string;
  account?: string;
  subtitle?: string;
  address?: string;
  city?: string;
  taxId?: string;
  regNo?: string;
  activityCode?: string;
  phone?: string;
  email?: string;
  web?: string;
  note?: string;
  link?: string;
}

/** Zamena polja ({period}, {korisnik}, {ukupnoRSD}...) u naslovima i tekstovima */
export function fillTitle(title: string, vars: FillVars) {
  const map: Record<string, string | undefined> = {
    period: vars.period,
    sledeciPeriod: vars.nextPeriod,
    korisnik: vars.patient,
    datum: vars.date,
    ukupnoRSD: vars.totalRSD,
    ukupnoEUR: vars.totalEUR,
    ustanova: vars.facility,
    racun: vars.account,
    podnaslov: vars.subtitle,
    adresa: vars.address,
    mesto: vars.city,
    pib: vars.taxId,
    mb: vars.regNo,
    sifra: vars.activityCode,
    telefon: vars.phone,
    email: vars.email,
    web: vars.web,
    napomena: vars.note,
    link: vars.link,
  };
  return title.replace(/\{(\w+)\}/g, (all, name: string) => map[name] ?? all);
}

/**
 * Tekst elementa: polja zamenjena; prazno ako je neko polje u njemu prazno
 * (npr. "PIB {pib}" bez PIB-a se ne štampa).
 */
export function fillLine(text: string, vars: FillVars): string {
  let missing = false;
  const out = fillTitle(text, vars).trim();
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    const one = fillTitle(m[0], vars);
    if (one === m[0] || !one.trim()) missing = true;
  }
  return missing ? "" : out;
}

export const isSectionOn = (t: SpecTemplate, key: SectionKey) => t.sections.some((s) => s.key === key && s.enabled);

/** Gotovi šabloni: menjaju raspored, boju i stil; tekstovi i dodatna polja ostaju */
export interface SpecPreset {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  fontSize: number;
  style: SpecStyle;
  groupItems: boolean;
  /** Ugrađeni delovi redom; oni kojih nema su isključeni */
  layout: Array<{ key: SectionKey; width?: SectionWidth; align?: SectionAlign; title?: string }>;
  /** Izgled pojedinih elemenata (npr. krupniji naziv ustanove) */
  parts?: Partial<Record<SectionKey, Record<string, Partial<SpecPart>>>>;
}

export const SPEC_PRESETS: SpecPreset[] = [
  {
    id: "classic",
    name: "Klasični",
    description: "Uredan i poznat: linija ispod zaglavlja, tabele sa linijama, QR kod gore desno.",
    accentColor: "#2c712e",
    fontSize: 11,
    style: { header: "line", table: "grid", total: "highlight", titles: "plain", stripe: false },
    groupItems: false,
    layout: [
      { key: "header", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
      { key: "patient", align: "center" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "totals" },
      { key: "note" },
      { key: "payment" },
    ],
  },
  {
    id: "modern",
    name: "Moderni",
    description: "Zaglavlje u traci boje, podaci o računu desno, veliki okvir sa iznosom za uplatu.",
    accentColor: "#1d4ed8",
    fontSize: 10,
    style: { header: "band", table: "soft", total: "callout", titles: "caps", stripe: false },
    groupItems: true,
    layout: [
      { key: "header", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
      { key: "patient", width: "half", align: "left" },
      { key: "docInfo", width: "half", align: "right" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "totals" },
      { key: "payment" },
      { key: "note" },
    ],
  },
  {
    id: "elegant",
    name: "Elegantni",
    description: "Tamnoplava traka na vrhu, zaglavlje na sredini, podvučeni naslovi, potpisi.",
    accentColor: "#1e3a5f",
    fontSize: 11,
    style: { header: "plain", table: "lines", total: "callout", titles: "underline", stripe: true },
    groupItems: false,
    layout: [
      { key: "header", align: "center" },
      { key: "patient", width: "half", align: "left" },
      { key: "docInfo", width: "half", align: "right" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "totals" },
      { key: "note" },
      { key: "payment", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
      { key: "signatures" },
    ],
    parts: { header: { name: { size: "large", color: "accent" } } },
  },
  {
    id: "fresh",
    name: "Sveži",
    description: "Tirkizna traka, zaglavlje u svetloj kartici, senčeni redovi, uplata i QR kod jedno pored drugog.",
    accentColor: "#0f766e",
    fontSize: 10,
    style: { header: "card", table: "striped", total: "callout", titles: "bar", stripe: true },
    groupItems: true,
    layout: [
      { key: "header", width: "twoThirds", align: "left" },
      { key: "docInfo", width: "third", align: "right" },
      { key: "patient", align: "left" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "totals" },
      { key: "note" },
      { key: "payment", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
    ],
  },
  {
    id: "large",
    name: "Krupna slova",
    description: "Za lakše čitanje: veća slova, jak kontrast, sve jedno ispod drugog.",
    accentColor: "#111827",
    fontSize: 13,
    style: { header: "line", table: "grid", total: "callout", titles: "caps", stripe: false },
    groupItems: false,
    layout: [
      { key: "header", align: "left" },
      { key: "patient", align: "left" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "totals" },
      { key: "note" },
      { key: "payment", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
    ],
  },
  {
    id: "compact",
    name: "Kompaktni",
    description: "Što više na jednoj strani: sitnija slova, napomena i uplata pored obračuna.",
    accentColor: "#b45309",
    fontSize: 9,
    style: { header: "line", table: "lines", total: "highlight", titles: "caps", stripe: true },
    groupItems: true,
    layout: [
      { key: "header", width: "twoThirds", align: "left" },
      { key: "qr", width: "third", align: "right" },
      { key: "patient", align: "left" },
      { key: "lodging" },
      { key: "physio" },
      { key: "items" },
      { key: "note", width: "half", align: "left" },
      { key: "totals", width: "half" },
      // Ispod napomene (ista kolona), pored obračuna: sve na jednoj strani
      { key: "payment", width: "half", align: "left" },
    ],
  },
];

/**
 * Primena gotovog šablona: ugrađeni delovi po rasporedu šablona (naslovi i tekstovi ostaju
 * korisnikovi), dodatna polja ostaju odmah posle dela iza kog su bila.
 */
export function applyPreset(current: SpecTemplate, preset: SpecPreset): SpecTemplate {
  const byKey = new Map(current.sections.map((s) => [s.key, s]));
  const after = new Map<string, SpecSection[]>();
  let anchor = "";
  for (const s of current.sections) {
    if (isCustomKey(s.key)) after.set(anchor, [...(after.get(anchor) ?? []), s]);
    else anchor = s.key;
  }
  const used = new Set<string>();
  const built = (key: SectionKey, enabled: boolean, p?: SpecPreset["layout"][number]): SpecSection => {
    const old = byKey.get(key) ?? builtIn(key, enabled);
    used.add(key);
    const tweaks = preset.parts?.[key];
    const parts = partsOf(current, old).map((x) => {
      const d = defaultParts(key).find((y) => y.key === x.key);
      // Izgled elementa: iz šablona, inače podrazumevani (tekst ostaje korisnikov)
      const look = { size: d?.size ?? x.size, bold: d?.bold ?? x.bold, color: d?.color ?? x.color };
      return { ...x, ...look, ...(tweaks?.[x.key] ?? {}) };
    });
    return { ...old, enabled, width: p?.width ?? "full", align: p?.align ?? DEFAULT_ALIGN[key] ?? "left", parts, ...(p?.title !== undefined ? { title: p.title } : {}) };
  };
  const out: SpecSection[] = [...(after.get("") ?? [])];
  const push = (s: SpecSection) => out.push(s, ...(after.get(s.key) ?? []));
  for (const p of preset.layout) push(built(p.key, true, p));
  for (const key of SECTION_KEYS) if (!used.has(key)) push(built(key, false));
  return { ...current, sections: out, accentColor: preset.accentColor, fontSize: preset.fontSize, style: preset.style, groupItems: preset.groupItems };
}

/**
 * Raniji QR kod je otvarao pregled na mreži; sada je to QR kod za plaćanje. Sačuvani šabloni sa
 * starim podrazumevanim tekstovima dobijaju nove, a red sa adresom linka se sakriva.
 */
const OLD_QR_TITLE = "Pregled na mreži";
const OLD_QR_CAPTION = "Skenirajte kod telefonom: vidite specifikaciju i možete odmah da platite.";
export function withPaymentQr<T extends Pick<SpecTemplate, "sections"> & { texts?: SpecTemplateTexts }>(t: T): T {
  const caption = (text: string) => (text.trim() === OLD_QR_CAPTION ? QR_CAPTION : text);
  return {
    ...t,
    ...(t.texts ? { texts: { ...t.texts, qrCaption: caption(t.texts.qrCaption ?? "") } } : {}),
    sections: t.sections.map((s) =>
      s.key !== "qr"
        ? s
        : {
            ...s,
            title: s.title === OLD_QR_TITLE ? DEFAULT_SECTION_TITLES.qr : s.title,
            parts: s.parts?.map((p) => (p.key === "caption" ? { ...p, text: caption(p.text) } : p.key === "url" && p.text.trim() === "{link}" ? { ...p, enabled: false } : p)),
          },
    ),
  };
}

const templateKey = ["spec-template"] as const;

export function useSpecTemplate(enabled = true) {
  const query = useQuery({
    queryKey: templateKey,
    queryFn: async () => withPaymentQr((await api.get("/api/settings/spec-template")).data.template as SpecTemplate),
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
