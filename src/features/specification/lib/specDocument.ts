// Sadržaj specifikacije za štampu i za pregled na mreži: isti podaci i isti obračun za PDF
// (generateSpecificationPDF) i za javnu stranicu (QR kod / link iz mejla).
import { formatDay } from "@shared/lib/calendarDay";
import type { Facility } from "@entities/facility/facility";
import { fillTitle, type FillVars, type SpecTemplate } from "@entities/spec-template/specTemplate";
import { buildIpsQr } from "./ipsQr";

export interface SpecDocItem {
  formattedName: string;
  /** Cene analiza "420+750+190" — štampaju se sitnije od naziva */
  priceList?: string;
  /** Vanredna fizikalna terapija: posebna tabela */
  physio?: boolean;
  amount: number;
  /** Količina kako se štampa (npr. "300 ml"); bez nje broj komada */
  amountText?: string;
  price: number;
  /** Grupa stavke (npr. "Lekovi — ampule") kad šablon razvrstava stavke po grupama */
  group?: string;
}

/** Sve što je potrebno za dokument. Snimak ovoga (bez loga) čuva se uz link za pregled. */
export interface SpecDocument {
  patientName: string;
  startDate: string;
  endDate: string;
  items: SpecDocItem[];
  debtEUR: number;
  debtRSD: number;
  lodgingEUR: number;
  lodgingRSD: number;
  earlyLodgingEUR?: number;
  earlyLodgingRSD?: number;
  specEUR: number;
  specTotalRSD: number;
  totalRSD: number;
  totalEUR: number;
  nextPeriodLabel: string;
  /** Dug i smeštaj su opcioni: ono što nije uključeno se ne štampa */
  includeDebt?: boolean;
  includeLodging?: boolean;
  includeEarlyLodging?: boolean;
  lodgingOption?: string;
  earlyLodgingOption?: string;
  /** Napomena uz vanstandardni smeštaj (u istom redu) */
  earlyLodgingNote?: string;
  /** Naziv vanstandardnog smeštaja: štampa se tačno ovako */
  earlyLodgingTitle?: string;
  /** Datumi vanstandardnog perioda, npr. "01.10.2026. — 05.10.2026." */
  earlyPeriodLabel?: string;
  facility?: Facility;
  note?: string;
  /** Šablon (Podešavanja → Specifikacija); bez njega podrazumevani */
  template?: SpecTemplate;
}

export interface MoneyRow {
  /** Element šablona (debt, lodging, early, sum, physio, costs, grand) */
  key?: string;
  label: string;
  rsd: number;
  eur: number;
  bold?: boolean;
}

/** Obračun dokumenta: redovi tabela i zbirovi */
export function specModel(doc: SpecDocument) {
  const {
    debtEUR,
    debtRSD,
    lodgingEUR,
    lodgingRSD,
    earlyLodgingEUR = 0,
    earlyLodgingRSD = 0,
    specEUR,
    specTotalRSD,
    totalRSD,
    totalEUR,
    nextPeriodLabel,
    includeDebt = debtEUR > 0,
    includeLodging = lodgingEUR > 0,
    includeEarlyLodging = earlyLodgingEUR > 0,
    earlyLodgingNote = "",
    earlyLodgingTitle = "",
    earlyPeriodLabel = "",
    items,
  } = doc;

  const period = `${formatDay(doc.startDate)} – ${formatDay(doc.endDate)}`;

  // Vanredna fizikalna terapija je deo ukupnog iznosa specifikacije, ali se štampa odvojeno:
  // svoja tabela i svoj red u konačnom obračunu (EUR po istom, nižem kursu)
  const physioItems = items.filter((i) => i.physio);
  const costItems = items.filter((i) => !i.physio);
  const physioRSD = physioItems.reduce((s, i) => s + (Number(i.price) || 0), 0);
  const costsRSD = specTotalRSD - physioRSD;
  const eurPerRSD = specTotalRSD > 0 ? specEUR / specTotalRSD : 0;
  const physioEUR = physioRSD * eurPerRSD;
  const costsEUR = specEUR - physioEUR;

  const earlyTitle = earlyLodgingTitle.trim();
  const earlyLabel = earlyTitle || `Smeštaj za period${earlyPeriodLabel ? ` ${earlyPeriodLabel}` : ""}${earlyLodgingNote ? ` – ${earlyLodgingNote}` : ""}`;

  // Prva tabela: dug, smeštaj i vanstandardni period smeštaja — samo uključeni
  const extraRows: MoneyRow[] = [
    ...(includeDebt ? [{ key: "debt", label: "Dug iz prethodnog perioda", rsd: debtRSD, eur: debtEUR }] : []),
    ...(includeLodging ? [{ key: "lodging", label: `Smeštaj za period ${nextPeriodLabel}`, rsd: lodgingRSD, eur: lodgingEUR }] : []),
    ...(includeEarlyLodging ? [{ key: "early", label: earlyLabel, rsd: earlyLodgingRSD, eur: earlyLodgingEUR }] : []),
  ];
  const extraRSD = extraRows.reduce((s, r) => s + r.rsd, 0);
  const extraEUR = extraRows.reduce((s, r) => s + r.eur, 0);
  if (extraRows.length > 1) extraRows.push({ key: "sum", label: "UKUPNO", rsd: extraRSD, eur: extraEUR, bold: true });

  // Konačan obračun: smeštaj, fizikalna terapija, specifikacija troškova, dug, ukupno
  const finalRows: MoneyRow[] = [
    ...(includeLodging ? [{ key: "lodging", label: "Smeštaj", rsd: lodgingRSD, eur: lodgingEUR }] : []),
    ...(includeEarlyLodging ? [{ key: "early", label: earlyTitle || "Vanstandardni smeštaj", rsd: earlyLodgingRSD, eur: earlyLodgingEUR }] : []),
    ...(physioItems.length > 0 ? [{ key: "physio", label: "Vanredna fizikalna terapija", rsd: physioRSD, eur: physioEUR }] : []),
    { key: "costs", label: "Specifikacija troškova", rsd: costsRSD, eur: costsEUR },
    ...(includeDebt ? [{ key: "debt", label: "Dug iz prethodnog perioda", rsd: debtRSD, eur: debtEUR }] : []),
  ];
  const grandTotal: MoneyRow = { key: "grand", label: "Račun za naplatu (ukupno)", rsd: totalRSD, eur: totalEUR, bold: true };

  return { period, physioItems, costItems, physioRSD, costsRSD, extraRows, finalRows, grandTotal };
}

/** Stavke razvrstane po grupama (redosled grupa kako dolaze; stavke su već sortirane) */
export function groupItems(items: SpecDocItem[]): Array<{ group: string; items: SpecDocItem[] }> {
  const groups: Array<{ group: string; items: SpecDocItem[] }> = [];
  for (const item of items) {
    const name = item.group || "Ostalo";
    const g = groups.find((x) => x.group === name);
    if (g) g.items.push(item);
    else groups.push({ group: name, items: [item] });
  }
  return groups;
}

/** Snimak za link: bez loga (velik je i čita se iz podešavanja) */
export function snapshotOf(doc: SpecDocument): SpecDocument {
  const { facility, ...rest } = doc;
  return { ...rest, ...(facility ? { facility: { ...facility, logo: "" } } : {}) };
}

/** Datum trenutka po lokalnom vremenu kao 03.12.2026. (datum izdavanja, datum uplate) */
export function todayLabel(d = new Date()): string {
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;
}

const fmt2 = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Tekući račun za ispis: naziv banke i račun jedno pored drugog ("Banca Intesa 160-…") */
export const accountLine = (facility: Partial<Facility>) =>
  [facility.bankName, facility.bankAccount].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");

/** Vrednosti polja za zamenu ({korisnik}, {ukupnoRSD}...) — iste za PDF i pregled na mreži */
export function fillVarsOf(doc: SpecDocument, period: string, facility: Partial<Facility>, link?: string): FillVars {
  return {
    period,
    nextPeriod: doc.nextPeriodLabel,
    patient: doc.patientName,
    date: todayLabel(),
    totalRSD: `${fmt2.format(Number(doc.totalRSD) || 0)} RSD`,
    totalEUR: `${fmt2.format(Number(doc.totalEUR) || 0)} €`,
    facility: facility.name ?? "",
    account: accountLine(facility),
    subtitle: facility.subtitle ?? "",
    address: facility.address ?? "",
    city: facility.city ?? "",
    taxId: facility.taxId ?? "",
    regNo: facility.registrationNumber ?? "",
    activityCode: facility.activityCode ?? "",
    phone: facility.phone ?? "",
    email: facility.email ?? "",
    web: facility.website ?? "",
    note: (doc.note ?? "").trim(),
    link: link ?? "",
  };
}

/** Sadržaj NBS IPS QR koda za plaćanje ovog dokumenta (ili razlog zašto ne može) */
export function paymentQrOf(doc: SpecDocument, facility: Partial<Facility>, qr: { paymentCode: string; purpose: string }, period: string) {
  const vars = fillVarsOf(doc, period, facility);
  return buildIpsQr({
    account: facility.bankAccount ?? "",
    name: facility.name ?? "",
    place: facility.city ?? "",
    amountRSD: Number(doc.totalRSD) || 0,
    code: qr.paymentCode,
    purpose: fillTitle(qr.purpose, vars),
  });
}
