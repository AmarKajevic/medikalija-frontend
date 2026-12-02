// features/specification/lib/generateSpecificationPDF.ts
//
// PDF specifikacije po šablonu iz Podešavanja: delovi idu redom koji je administrator izabrao,
// isključeni se ne štampaju; boja naglaska, veličina slova i tekstovi su iz šablona.
// Logo je isključivo iz podataka ustanove (Podešavanja → Ustanova).
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { loadImageAsBase64 } from "@shared/lib/loadImageAsBase64";
import { getScript } from "@shared/lib/script";
import { formatDay } from "@shared/lib/calendarDay";
import { inScript } from "@shared/lib/pdfScript";
import { DEFAULT_FACILITY, facilityContactLine } from "@entities/facility/facility";
import { DEFAULT_SPEC_TEMPLATE, fillTitle, type SectionKey } from "@entities/spec-template/specTemplate";
import { groupItems, specModel, type MoneyRow, type SpecDocItem, type SpecDocument } from "./specDocument";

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

/** Definicija PDF dokumenta (bez učitavanja slika) — odvojeno radi testova i pregleda */
export function buildSpecificationDoc(params: GeneratePDFParams, logoBase64 = ""): TDocumentDefinitions {
  const t = params.template ?? DEFAULT_SPEC_TEMPLATE;
  const facility = { ...DEFAULT_FACILITY, ...params.facility };
  const m = specModel(params);
  const accent = t.accentColor;
  const fs = t.fontSize;
  const vars = { period: m.period, nextPeriod: params.nextPeriodLabel, patient: params.patientName };
  const titleOf = (key: SectionKey) => fillTitle(t.sections.find((s) => s.key === key)?.title ?? "", vars).trim();
  const LINE_GAP = fs + 3; // visina jednog reda teksta
  const colWidths = ["*", 70, 70];

  // Zbijeni redovi tabela, tanke sive linije
  const tableLayout = (hLineWidth: (i: number) => number = () => 0.5) => ({
    hLineWidth,
    vLineWidth: () => 0.5,
    hLineColor: () => "#aaa",
    vLineColor: () => "#aaa",
    paddingTop: () => 1,
    paddingBottom: () => 1,
  });
  // Zaglavlje tabele u boji naglaska (svetla pozadina)
  const head = (text: string, alignment = "left") => ({ text, bold: true, alignment, color: accent, fillColor: accent, fillOpacity: 0.08 });
  const sectionTitle = (text: string, margin: number[] = [0, 0, 0, LINE_GAP]) => ({ text, bold: true, color: accent, margin });

  const moneyRow = (r: MoneyRow) => [
    { text: r.label, bold: !!r.bold },
    { text: money.format(r.rsd), bold: !!r.bold, alignment: "center" },
    { text: money.format(r.eur), bold: !!r.bold, alignment: "center" },
  ];
  // "RSD ili EUR" u jednoj ćeliji: porodica plaća u jednoj ili drugoj valuti
  const moneyHeader = [
    { text: "", fillColor: accent, fillOpacity: 0.08 },
    {
      colSpan: 2,
      fillColor: accent,
      fillOpacity: 0.08,
      columns: [
        { width: "*", text: "RSD", bold: true, alignment: "center", color: accent },
        { width: "auto", text: "ili", color: "#666" },
        { width: "*", text: "EUR", bold: true, alignment: "center", color: accent },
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
        body.push([{ text: g.group, colSpan: 3, bold: true, fontSize: fs - 1, color: "#444", fillColor: "#f4f4f5" }, {}, {}]);
        body.push(...g.items.map(itemRow));
      }
    } else body.push(...list.map(itemRow));
    body.push([{ text: "" }, { text: "Ukupno", bold: true, alignment: "center" }, { text: money.format(total), bold: true, alignment: "center" }]);
    return { table: { widths: colWidths, headerRows: 1, body }, layout: tableLayout(), margin: [0, 0, 0, 15] };
  };

  const contactLine = facilityContactLine(facility);
  const align = t.headerAlign;

  const sections: Record<SectionKey, () => unknown[]> = {
    header: () => [
      {
        stack: [
          logoBase64 ? { image: logoBase64, fit: [170, 60], alignment: align, margin: [0, 0, 0, 4] } : { text: facility.name, style: "facilityName", alignment: align },
          logoBase64 ? { text: facility.name, bold: true, fontSize: fs - 2, alignment: align } : { text: facility.subtitle, fontSize: fs - 2, color: "#555", alignment: align },
          contactLine ? { text: contactLine, fontSize: fs - 3, color: "#666", margin: [0, 2, 0, 0], alignment: align } : { text: "" },
        ],
        margin: [0, 0, 0, 4],
      },
      // Linija u boji naglaska ispod zaglavlja
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: accent }], margin: [0, 0, 0, 8] },
    ],
    patient: () => {
      const title = titleOf("patient");
      return [
        ...(title ? [{ text: title, bold: true, fontSize: fs + 2, color: accent, alignment: "center", margin: [0, 0, 0, 2] }] : []),
        { text: params.patientName, style: "patientName", alignment: "center", margin: [0, 0, 0, 12] },
      ];
    },
    lodging: () => {
      if (!m.extraRows.length) return [];
      const title = titleOf("lodging");
      return [
        ...(title ? [sectionTitle(title, [0, 4, 0, 4])] : []),
        { table: { widths: colWidths, body: [moneyHeader, ...m.extraRows.map(moneyRow)] }, layout: tableLayout(), margin: [0, title ? 0 : 10, 0, 15] },
      ];
    },
    physio: () => {
      if (!m.physioItems.length) return [];
      const title = titleOf("physio");
      return [...(title ? [sectionTitle(title)] : []), itemsTable(m.physioItems, m.physioRSD, false)];
    },
    items: () => {
      const title = titleOf("items");
      return [...(title ? [sectionTitle(title)] : []), itemsTable(m.costItems, m.costsRSD, t.groupItems)];
    },
    totals: () => {
      const title = titleOf("totals");
      const totalAt = 1 + m.finalRows.length;
      return [
        ...(title ? [{ text: title, style: "subheader", color: accent, margin: [0, 10, 0, 5] }] : []),
        {
          table: { widths: colWidths, body: [moneyHeader, ...m.finalRows.map(moneyRow), moneyRow(m.grandTotal)] },
          layout: tableLayout((i: number) => (i === 0 || i === 1 || i === totalAt || i === totalAt + 1 ? 0.5 : 0.2)),
          margin: [0, 0, 0, 15],
        },
      ];
    },
    note: () => {
      const text = (params.note ?? "").trim();
      if (!text) return [];
      const title = titleOf("note");
      return [...(title ? [{ text: title, bold: true, margin: [0, 5, 0, 3] }] : []), { text, fontSize: fs - 1, alignment: "left", margin: [0, 0, 0, 10] }];
    },
    payment: () => {
      const lines = [
        facility.bankAccount ? { text: [{ text: "Tekući račun: ", color: "#555" }, { text: facility.bankAccount, bold: true }, { text: ` · ${facility.name}`, color: "#555" }] } : null,
        t.texts.paymentInstructions ? { text: t.texts.paymentInstructions, margin: [0, 2, 0, 0] } : null,
        t.texts.legalNote ? { text: t.texts.legalNote, italics: true, color: "#555", margin: [0, 2, 0, 0] } : null,
      ].filter(Boolean);
      if (!lines.length) return [];
      const title = titleOf("payment");
      return [{ stack: [...(title ? [{ text: title, bold: true, color: accent, margin: [0, 0, 0, 3] }] : []), ...lines], fontSize: fs - 1, margin: [0, 4, 0, 12] }];
    },
    qr: () => {
      if (!params.shareUrl) return [];
      const title = titleOf("qr");
      return [
        {
          unbreakable: true,
          columns: [
            { qr: params.shareUrl, fit: 84, eccLevel: "M", foreground: "#000000", width: 92 },
            {
              width: "*",
              stack: [
                ...(title ? [{ text: title, bold: true, color: accent }] : []),
                ...(t.texts.qrCaption ? [{ text: t.texts.qrCaption, fontSize: fs - 2, margin: [0, 2, 0, 0] }] : []),
                { text: params.shareUrl, fontSize: fs - 4, color: "#666", margin: [0, 4, 0, 0], link: params.shareUrl },
              ],
              margin: [8, 6, 0, 0],
            },
          ],
          columnGap: 4,
          margin: [0, 4, 0, 12],
        },
      ];
    },
    signatures: () => {
      const sig = (label: string, name = "") => ({
        width: "*",
        stack: [
          { canvas: [{ type: "line", x1: 0, y1: 0, x2: 180, y2: 0, lineWidth: 0.5, lineColor: "#555" }], margin: [0, 28, 0, 2] },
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

  const content = t.sections.filter((s) => s.enabled).flatMap((s) => sections[s.key]());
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
