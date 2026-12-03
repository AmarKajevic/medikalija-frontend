// features/specification/lib/generateSpecificationPDF.ts
//
// PDF specifikacije po šablonu iz Podešavanja: delovi idu redom koji je administrator izabrao i
// slažu se u redove po širini (npr. zaglavlje levo, podaci o dokumentu desno); isključeni se ne
// štampaju. Boja, stil tabela/zaglavlja/naslova, veličina slova i tekstovi su iz šablona.
// Logo je isključivo iz podataka ustanove (Podešavanja → Ustanova).
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { loadImageAsBase64 } from "@shared/lib/loadImageAsBase64";
import { getScript } from "@shared/lib/script";
import { formatDay } from "@shared/lib/calendarDay";
import { inScript } from "@shared/lib/pdfScript";
import { DEFAULT_FACILITY, facilityContactLine } from "@entities/facility/facility";
import {
  DEFAULT_SPEC_TEMPLATE,
  DEFAULT_STYLE,
  WIDTH_FRACTION,
  fillTitle,
  isCustomKey,
  layoutRows,
  type SectionKey,
  type SpecSection,
} from "@entities/spec-template/specTemplate";
import { fillVarsOf, groupItems, specModel, type MoneyRow, type SpecDocItem, type SpecDocument } from "./specDocument";

export type { SpecDocument } from "./specDocument";

// Iznosi kao u aplikaciji: 5.860,00 (sr-Latn-RS)
const money = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 2 });

(pdfMake as unknown as { vfs: unknown }).vfs = vfsFonts;

export interface GeneratePDFParams extends SpecDocument {
  /** Link za pregled na mreži: crta se kao QR kod (deo "QR kod" u šablonu) */
  shareUrl?: string;
  /**
   * "download" preuzima, "print" otvara štampu, "preview" vraća adresu PDF-a (blob:) za pregled,
   * "base64" vraća sadržaj PDF-a (za slanje mejlom)
   */
  mode?: "download" | "print" | "preview" | "base64";
}

export const specFileName = (patientName: string, startDate: string, endDate: string) =>
  `specifikacija-${patientName}-${`${formatDay(startDate)} – ${formatDay(endDate)}`.replace(/[^a-z0-9]/gi, "_")}.pdf`;

const PAGE_WIDTH = 515; // A4 bez margina (595 − 2·40)
const COLUMN_GAP = 16;

/** Definicija PDF dokumenta (bez učitavanja slika) — odvojeno radi testova i pregleda */
export function buildSpecificationDoc(params: GeneratePDFParams, logoBase64 = ""): TDocumentDefinitions {
  const t = params.template ?? DEFAULT_SPEC_TEMPLATE;
  const style = { ...DEFAULT_STYLE, ...t.style };
  const facility = { ...DEFAULT_FACILITY, ...params.facility };
  const m = specModel(params);
  const accent = t.accentColor;
  const fs = t.fontSize;
  const vars = fillVarsOf(params, m.period, facility);
  const fill = (text: string) => fillTitle(text, vars).trim();
  const LINE_GAP = fs + 3; // visina jednog reda teksta
  const colWidths = ["*", 70, 70];
  const striped = style.table === "striped";

  // Tabele po stilu: sve linije, samo vodoravne ili senčeni redovi bez linija
  const tableLayout = (hLineWidth: (i: number, node: { table: { body: unknown[] } }) => number = () => 0.5) => {
    if (style.table === "lines")
      return {
        hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 ? 0 : i === 1 ? 1 : i === node.table.body.length ? 0.8 : 0.4),
        vLineWidth: () => 0,
        hLineColor: (i: number) => (i === 1 ? accent : "#bbb"),
        paddingTop: () => 2,
        paddingBottom: () => 2,
        paddingLeft: () => 2,
        paddingRight: () => 2,
      };
    if (striped)
      return {
        hLineWidth: () => 0,
        vLineWidth: () => 0,
        fillColor: (i: number) => (i > 0 && i % 2 === 0 ? "#f3f4f6" : null),
        paddingTop: () => 3,
        paddingBottom: () => 3,
        paddingLeft: () => 5,
        paddingRight: () => 5,
      };
    return { hLineWidth, vLineWidth: () => 0.5, hLineColor: () => "#aaa", vLineColor: () => "#aaa", paddingTop: () => 1, paddingBottom: () => 1 };
  };
  // Zaglavlje tabele u boji naglaska: svetla pozadina ili (senčene tabele) puna boja i beli tekst
  const headFill = striped ? { fillColor: accent } : style.table === "lines" ? {} : { fillColor: accent, fillOpacity: 0.08 };
  const headColor = striped ? "#ffffff" : accent;
  const head = (text: string, alignment = "left") => ({ text, bold: true, alignment, color: headColor, ...headFill });

  const sectionTitle = (text: string, w: number, margin: number[] = [0, 0, 0, LINE_GAP]) => {
    if (style.titles === "caps") return { text: text.toUpperCase(), bold: true, color: accent, fontSize: fs - 1, characterSpacing: 0.6, margin };
    if (style.titles === "underline")
      return {
        stack: [
          { text, bold: true, color: accent },
          { canvas: [{ type: "line", x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 0.8, lineColor: accent }], margin: [0, 2, 0, 0] },
        ],
        margin,
      };
    return { text, bold: true, color: accent, margin };
  };

  const moneyRow = (r: MoneyRow, highlight = false) => {
    const hl = highlight ? { fillColor: accent, color: "#ffffff" } : {};
    return [
      { text: r.label, bold: !!r.bold, ...hl },
      { text: money.format(r.rsd), bold: !!r.bold, alignment: "center", ...hl },
      { text: money.format(r.eur), bold: !!r.bold, alignment: "center", ...hl },
    ];
  };
  // "RSD ili EUR" u jednoj ćeliji: porodica plaća u jednoj ili drugoj valuti
  const moneyHeader = [
    { text: "", ...headFill },
    {
      colSpan: 2,
      ...headFill,
      columns: [
        { width: "*", text: "RSD", bold: true, alignment: "center", color: headColor },
        { width: "auto", text: "ili", color: striped ? "#ffffff" : "#666" },
        { width: "*", text: "EUR", bold: true, alignment: "center", color: headColor },
      ],
    },
    {},
  ];

  const itemRow = (item: SpecDocItem) => [
    // Cene analiza (cifre) su sitnije, da ne izgledaju veće od slova naziva
    item.priceList ? { text: [{ text: item.formattedName }, { text: ` = ${item.priceList}`, fontSize: fs - 2 }] } : { text: item.formattedName },
    { text: item.amountText ?? qtyFmt.format(item.amount), alignment: "center" },
    { text: money.format(item.price), alignment: "center" },
  ];
  const itemsTable = (list: SpecDocItem[], total: number, grouped: boolean) => {
    const body: unknown[] = [[head("NAZIV"), head("KOLIČINA", "center"), head("RSD", "center")]];
    if (grouped) {
      for (const g of groupItems(list)) {
        body.push([{ text: g.group, colSpan: 3, bold: true, fontSize: fs - 1, color: "#444", fillColor: striped ? "#e5e7eb" : "#f4f4f5" }, {}, {}]);
        body.push(...g.items.map(itemRow));
      }
    } else body.push(...list.map(itemRow));
    body.push([{ text: "" }, { text: "Ukupno", bold: true, alignment: "center" }, { text: money.format(total), bold: true, alignment: "center" }]);
    return { table: { widths: colWidths, headerRows: 1, body }, layout: tableLayout(), margin: [0, 0, 0, 15] };
  };

  const contactLine = facilityContactLine(facility);

  type Builder = (s: SpecSection, w: number) => unknown[];
  const sections: Record<SectionKey, Builder> = {
    header: (s, w) => {
      const align = s.align;
      const band = style.header === "band";
      const ink = band ? { color: "#ffffff" } : {};
      const stack = [
        logoBase64 ? { image: logoBase64, fit: [Math.min(170, w - 20), 60], alignment: align, margin: [0, 0, 0, 4] } : { text: facility.name, style: "facilityName", alignment: align, ...ink },
        logoBase64 ? { text: facility.name, bold: true, fontSize: fs - 2, alignment: align, ...ink } : { text: facility.subtitle, fontSize: fs - 2, color: band ? "#ffffff" : "#555", alignment: align },
        contactLine ? { text: contactLine, fontSize: fs - 3, color: band ? "#ffffff" : "#666", margin: [0, 2, 0, 0], alignment: align } : { text: "" },
      ];
      if (band)
        return [{ table: { widths: ["*"], body: [[{ stack, fillColor: accent, margin: [8, 8, 8, 8] }]] }, layout: "noBorders", margin: [0, 0, 0, 10] }];
      return [
        { stack, margin: [0, 0, 0, 4] },
        // Linija u boji naglaska ispod zaglavlja
        style.header === "line" ? { canvas: [{ type: "line", x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 1, lineColor: accent }], margin: [0, 0, 0, 8] } : { text: "", margin: [0, 0, 0, 6] },
      ];
    },
    docInfo: (s) => {
      const title = fill(s.title);
      const line = (label: string, value: string, bold = false) => ({ text: [{ text: `${label}: `, color: "#555" }, { text: value, bold }], fontSize: fs - 1 });
      return [
        {
          stack: [
            ...(title ? [{ text: title, bold: true, fontSize: fs + 3, color: accent, margin: [0, 0, 0, 4] }] : []),
            line("Period", m.period),
            line("Datum izdavanja", vars.date ?? ""),
            line("Za uplatu", `${vars.totalRSD} / ${vars.totalEUR}`, true),
          ],
          alignment: s.align,
          margin: [0, 0, 0, 10],
        },
      ];
    },
    patient: (s) => {
      const title = fill(s.title);
      return [
        ...(title ? [{ text: title, bold: true, fontSize: fs + 2, color: accent, alignment: s.align, margin: [0, 0, 0, 2] }] : []),
        { text: params.patientName, style: "patientName", alignment: s.align, margin: [0, 0, 0, 12] },
      ];
    },
    lodging: (s, w) => {
      if (!m.extraRows.length) return [];
      const title = fill(s.title);
      return [
        ...(title ? [sectionTitle(title, w, [0, 4, 0, 4])] : []),
        { table: { widths: colWidths, body: [moneyHeader, ...m.extraRows.map((r) => moneyRow(r))] }, layout: tableLayout(), margin: [0, title ? 0 : 10, 0, 15] },
      ];
    },
    physio: (s, w) => {
      if (!m.physioItems.length) return [];
      const title = fill(s.title);
      return [...(title ? [sectionTitle(title, w)] : []), itemsTable(m.physioItems, m.physioRSD, false)];
    },
    items: (s, w) => {
      const title = fill(s.title);
      return [...(title ? [sectionTitle(title, w)] : []), itemsTable(m.costItems, m.costsRSD, t.groupItems)];
    },
    totals: (s, w) => {
      const title = fill(s.title);
      const totalAt = 1 + m.finalRows.length;
      return [
        ...(title ? [sectionTitle(title, w, [0, 10, 0, 5])] : []),
        {
          table: { widths: colWidths, body: [moneyHeader, ...m.finalRows.map((r) => moneyRow(r)), moneyRow(m.grandTotal, style.total === "highlight")] },
          layout: tableLayout((i: number) => (i === 0 || i === 1 || i === totalAt || i === totalAt + 1 ? 0.5 : 0.2)),
          margin: [0, 0, 0, 15],
        },
      ];
    },
    note: (s, w) => {
      const text = (params.note ?? "").trim();
      if (!text) return [];
      const title = fill(s.title);
      return [{ stack: [...(title ? [sectionTitle(title, w, [0, 5, 0, 3])] : []), { text, fontSize: fs - 1 }], alignment: s.align, margin: [0, 0, 0, 10] }];
    },
    payment: (s, w) => {
      const lines = [
        facility.bankAccount ? { text: [{ text: "Tekući račun: ", color: "#555" }, { text: facility.bankAccount, bold: true }, { text: ` · ${facility.name}`, color: "#555" }] } : null,
        t.texts.paymentInstructions ? { text: t.texts.paymentInstructions, margin: [0, 2, 0, 0] } : null,
        t.texts.legalNote ? { text: t.texts.legalNote, italics: true, color: "#555", margin: [0, 2, 0, 0] } : null,
      ].filter(Boolean);
      if (!lines.length) return [];
      const title = fill(s.title);
      return [{ stack: [...(title ? [sectionTitle(title, w, [0, 0, 0, 3])] : []), ...lines], fontSize: fs - 1, alignment: s.align, margin: [0, 4, 0, 12] }];
    },
    qr: (s, w) => {
      if (!params.shareUrl) return [];
      const title = fill(s.title);
      const caption = [
        ...(title ? [{ text: title, bold: true, color: accent }] : []),
        ...(t.texts.qrCaption ? [{ text: t.texts.qrCaption, fontSize: fs - 2, margin: [0, 2, 0, 0] }] : []),
        { text: params.shareUrl, fontSize: fs - 4, color: "#666", margin: [0, 4, 0, 0], link: params.shareUrl },
      ];
      // Usko mesto: kod iznad teksta
      if (w < 260)
        return [{ unbreakable: true, stack: [{ qr: params.shareUrl, fit: 84, eccLevel: "M", foreground: "#000000", alignment: s.align }, ...caption], alignment: s.align, margin: [0, 4, 0, 12] }];
      return [
        {
          unbreakable: true,
          columns: [
            { qr: params.shareUrl, fit: 84, eccLevel: "M", foreground: "#000000", width: 92 },
            { width: "*", stack: caption, margin: [8, 6, 0, 0] },
          ],
          columnGap: 4,
          margin: [0, 4, 0, 12],
        },
      ];
    },
    signatures: (_s, w) => {
      const lineW = Math.max(60, Math.min(180, (w - 40) / 2));
      const sig = (label: string, name = "") => ({
        width: "*",
        stack: [
          { canvas: [{ type: "line", x1: 0, y1: 0, x2: lineW, y2: 0, lineWidth: 0.5, lineColor: "#555" }], margin: [0, 28, 0, 2] },
          { text: label, fontSize: fs - 2, color: "#555" },
          ...(name ? [{ text: name, fontSize: fs - 2 }] : []),
        ],
      });
      const left = t.texts.signatureLeft;
      const right = t.texts.signatureRight;
      if (!left && !right) return [];
      return [{ unbreakable: true, columns: [left ? sig(left) : { width: "*", text: "" }, right ? sig(right, t.texts.responsiblePerson) : { width: "*", text: "" }], columnGap: 40, margin: [0, 10, 0, 10] }];
    },
  };

  // Dodatna polja: tekst (sa poljima za zamenu), prazan prostor, linija
  const custom: Builder = (s, w) => {
    if (s.kind === "space") return [{ text: " ", margin: [0, 0, 0, LINE_GAP] }];
    if (s.kind === "line") return [{ canvas: [{ type: "line", x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 0.8, lineColor: accent }], margin: [0, 4, 0, 10] }];
    const title = fill(s.title);
    const text = fill(s.text ?? "");
    if (!title && !text) return [];
    const stack = [...(title ? [sectionTitle(title, s.boxed ? w - 16 : w, [0, 0, 0, 3])] : []), ...(text ? [{ text, fontSize: fs - 1 }] : [])];
    if (s.boxed)
      return [
        {
          table: { widths: ["*"], body: [[{ stack, alignment: s.align, fillColor: accent, fillOpacity: 0.06, margin: [6, 5, 6, 5] }]] },
          layout: { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: () => accent, vLineColor: () => accent },
          margin: [0, 0, 0, 10],
        },
      ];
    return [{ stack, alignment: s.align, margin: [0, 0, 0, 10] }];
  };

  // Raspored: delovi bez sadržaja (npr. fizikalna bez stavki) se preskaču, ostali se slažu u
  // redove po širini; red koji nije pun ostavlja prazno mesto desno
  const blocks = t.sections
    .filter((s) => s.enabled)
    .map((s) => ({ s, width: s.width ?? "full", build: isCustomKey(s.key) ? custom : sections[s.key as SectionKey] }))
    .filter((b) => b.build && b.build(b.s, PAGE_WIDTH).length > 0);

  const content: unknown[] = [];
  for (const row of layoutRows(blocks)) {
    if (row.length === 1 && row[0]!.width === "full") {
      content.push(...row[0]!.build(row[0]!.s, PAGE_WIDTH));
      continue;
    }
    const used = row.reduce((sum, b) => sum + WIDTH_FRACTION[b.width], 0);
    const count = row.length + (used < 0.999 ? 1 : 0);
    const avail = PAGE_WIDTH - COLUMN_GAP * (count - 1);
    const columns: unknown[] = row.map((b) => {
      const w = Math.floor(WIDTH_FRACTION[b.width] * avail);
      return { width: w, stack: b.build(b.s, w) };
    });
    if (used < 0.999) columns.push({ width: "*", text: "" });
    content.push({ columns, columnGap: COLUMN_GAP });
  }
  const footerText = t.texts.footer || (facility.bankAccount ? `Uplata na račun: ${facility.bankAccount} · ${facility.name}` : "");

  // pdfmake tipovi zahtevaju literalne tipove za svaku ćeliju; struktura je proverena ručno
  return {
    pageSize: "A4",
    pageMargins: [40, 50, 40, 50],
    content: content as Content[],
    // Podnožje je funkcija (broj strane), pa se pismo primenjuje ovde
    footer: (page: number, pages: number) =>
      inScript(
        {
          columns: [
            { text: footerText, fontSize: 8, color: "#666", alignment: "left", width: "*" },
            ...(pages > 1 ? [{ text: `Strana ${page} od ${pages}`, fontSize: 8, color: "#666", alignment: "right", width: 80 }] : []),
          ],
          margin: [40, 20, 40, 0],
        },
        getScript()
      ),
    defaultStyle: { fontSize: fs },
    styles: {
      facilityName: { fontSize: fs + 2, bold: true },
      patientName: { fontSize: fs + 3, bold: true },
      subheader: { fontSize: fs + 1, bold: true },
    },
    info: { title: `Specifikacija troškova – ${params.patientName}`, creator: facility.name },
  } as unknown as TDocumentDefinitions;
}

/** Logo ustanove kao PNG (pdfmake ne podržava WebP) */
async function logoOf(params: GeneratePDFParams): Promise<string> {
  const logo = params.facility?.logo;
  if (!logo) return "";
  try {
    return await loadImageAsBase64(logo);
  } catch {
    console.warn("Logo nije učitan");
    return "";
  }
}

export const generateSpecificationPDF = async (params: GeneratePDFParams): Promise<string | undefined> => {
  const { mode = "download" } = params;
  const doc = buildSpecificationDoc(params, await logoOf(params));
  const pdf = pdfMake.createPdf(inScript(doc, getScript()));
  if (mode === "preview") return URL.createObjectURL(await pdf.getBlob());
  if (mode === "base64") return pdf.getBase64();
  if (mode === "print") pdf.print();
  else pdf.download(specFileName(params.patientName, params.startDate, params.endDate));
};
