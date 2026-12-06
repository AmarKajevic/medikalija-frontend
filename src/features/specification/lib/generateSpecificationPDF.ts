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
import { DEFAULT_FACILITY } from "@entities/facility/facility";
import {
  DEFAULT_QR,
  DEFAULT_SPEC_TEMPLATE,
  DEFAULT_STYLE,
  WIDTH_FRACTION,
  fillTitle,
  isCustomKey,
  layoutRows,
  partsOf,
  type SectionKey,
  type SpecSection,
} from "@entities/spec-template/specTemplate";
import { partGroupOf, type PartColor, type PartSize, type SpecPart } from "@entities/spec-template/parts";
import { itemsTotalPart, orWord, resolveColumns, resolveLines, resolveRows, type ResolvedColumn, type ResolvedLine } from "./specParts";
import { fillVarsOf, paymentQrOf, groupItems, specModel, type MoneyRow, type SpecDocItem, type SpecDocument } from "./specDocument";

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
/** Najmanja strana QR koda za plaćanje (pt): ~3,2 cm, kako NBS preporučuje za štampu */
const PAY_QR_MIN = 92;
const COLUMN_GAP = 16;

/** Definicija PDF dokumenta (bez učitavanja slika) — odvojeno radi testova i pregleda */
export function buildSpecificationDoc(params: GeneratePDFParams, logoBase64 = ""): TDocumentDefinitions {
  const t = params.template ?? DEFAULT_SPEC_TEMPLATE;
  const style = { ...DEFAULT_STYLE, ...t.style };
  const facility = { ...DEFAULT_FACILITY, ...params.facility };
  const m = specModel(params);
  const accent = t.accentColor;
  const fs = t.fontSize;
  const vars = fillVarsOf(params, m.period, facility, params.shareUrl);
  const fill = (text: string) => fillTitle(text, vars).trim();
  const LINE_GAP = fs + 3; // visina jednog reda teksta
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
    if (style.table === "soft")
      return {
        hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === node.table.body.length ? 0 : 0.5),
        vLineWidth: () => 0,
        hLineColor: () => "#e5e7eb",
        paddingTop: () => 3,
        paddingBottom: () => 3,
        paddingLeft: () => 5,
        paddingRight: () => 5,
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
  const headFill = striped ? { fillColor: accent } : style.table === "lines" ? {} : { fillColor: accent, fillOpacity: style.table === "soft" ? 0.13 : 0.08 };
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
    if (style.titles === "bar")
      return {
        table: { widths: ["*"], body: [[{ text, bold: true, color: accent, margin: [6, 1, 0, 1] }]] },
        layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 3 : 0), vLineColor: () => accent, paddingLeft: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
        margin,
      };
    return { text, bold: true, color: accent, margin };
  };

  const SIZE_PT: Record<PartSize, number> = { small: fs - 2, normal: fs, large: fs + 3 };
  const inkOf = (c: PartColor, onBand = false) => (onBand ? "#ffffff" : c === "accent" ? accent : c === "muted" ? "#666666" : undefined);
  const partsFor = (s: SpecSection) => partsOf(t, s);

  /** Jedan red teksta (ili logo) kao pdfmake čvor */
  const lineNode = (s: SpecSection, l: ResolvedLine, w: number, onBand = false): unknown => {
    if (l.kind === "logo") {
      if (!logoBase64) return null;
      const h = { small: 40, normal: 60, large: 85 }[l.size];
      return { image: logoBase64, fit: [Math.min(h * 3, w), h], alignment: s.align, margin: [0, 0, 0, 4] };
    }
    if (l.kind !== "text") return null; // QR kodovi: u svom delu
    const runs: unknown[] = [];
    l.runs.forEach((r, i) => {
      if (i > 0) runs.push({ text: " · ", color: onBand ? "#ffffff" : "#888888", fontSize: SIZE_PT[r.size] });
      runs.push({ text: r.text, fontSize: SIZE_PT[r.size], bold: r.bold, italics: r.italic, color: inkOf(r.color, onBand), ...(r.key === "url" && vars.link ? { link: vars.link } : {}) });
    });
    return { text: runs, alignment: s.align, margin: [0, 0, 0, 1] };
  };
  /** Redovi teksta dela (logo na svom mestu) */
  const lineNodes = (s: SpecSection, w: number, opts: { onBand?: boolean } = {}) =>
    resolveLines(s.key, partsFor(s), vars)
      .map((l) => lineNode(s, l, w, opts.onBand))
      .filter(Boolean) as unknown[];

  const qrSize = { small: 64, normal: 84, large: 110 } as const;
  const qrNode = (value: string, fit: number, align: string) => ({ qr: value, fit, eccLevel: "M", foreground: "#000000", alignment: align, margin: [0, 0, 0, 2] });
  const qrSettings = { ...DEFAULT_QR, ...t.qr };
  const pay = qrSettings.mode !== "link" ? paymentQrOf(params, facility, qrSettings, m.period) : null;

  const moneyRow = (r: MoneyRow, cols: ResolvedColumn[], highlight = false) => {
    const hl = highlight ? { fillColor: accent, color: "#ffffff" } : {};
    return cols.map((c) =>
      c.key === "label"
        ? { text: r.label, bold: !!r.bold, ...hl }
        : { text: money.format(c.key === "rsd" ? r.rsd : r.eur), bold: !!r.bold, alignment: "center", ...hl }
    );
  };
  // Zaglavlje tabele obračuna; "RSD ili EUR" u jednoj ćeliji kad su valute jedna do druge
  const moneyHeader = (cols: ResolvedColumn[], or: string) => {
    const cells: unknown[] = [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]!;
      const next = cols[i + 1];
      const pair = or && c.key !== "label" && next && next.key !== "label";
      if (pair) {
        cells.push(
          {
            colSpan: 2,
            ...headFill,
            columns: [
              { width: "*", text: c.label, bold: true, alignment: "center", color: headColor },
              { width: "auto", text: or, color: striped ? "#ffffff" : "#666" },
              { width: "*", text: next.label, bold: true, alignment: "center", color: headColor },
            ],
          },
          {}
        );
        i++;
      } else cells.push({ ...head(c.label, c.key === "label" ? "left" : "center") });
    }
    return cells;
  };
  const moneyTable = (s: SpecSection, rows: MoneyRow[], highlightKey?: string) => {
    const parts = partsFor(s);
    const cols = resolveColumns(s.key, parts, vars);
    const list = resolveRows(s.key, parts, rows, vars);
    const at = list.findIndex((r) => r.key === highlightKey);
    return {
      table: { widths: cols.map((c) => (c.key === "label" ? "*" : 70)), body: [moneyHeader(cols, orWord(parts)), ...list.map((r, i) => moneyRow(r, cols, i === at && style.total === "highlight"))] },
      layout: tableLayout((i: number) => (i <= 1 || (at >= 0 && (i === at + 1 || i === at + 2)) ? 0.5 : 0.2)),
    };
  };

  const itemsTable = (s: SpecSection, list: SpecDocItem[], total: number, grouped: boolean) => {
    const parts = partsFor(s);
    const cols = resolveColumns(s.key, parts, vars);
    const cell = (item: SpecDocItem, key: string) =>
      key === "name"
        ? // Cene analiza (cifre) su sitnije, da ne izgledaju veće od slova naziva
          item.priceList
          ? { text: [{ text: item.formattedName }, { text: ` = ${item.priceList}`, fontSize: fs - 2 }] }
          : { text: item.formattedName }
        : key === "qty"
          ? { text: item.amountText ?? qtyFmt.format(item.amount), alignment: "center" }
          : { text: money.format(item.price), alignment: "center" };
    const row = (item: SpecDocItem) => cols.map((c) => cell(item, c.key));
    const body: unknown[] = [cols.map((c) => head(c.label, c.key === "name" ? "left" : "center"))];
    if (grouped) {
      for (const g of groupItems(list)) {
        body.push([{ text: g.group, colSpan: cols.length, bold: true, fontSize: fs - 1, color: "#444", fillColor: striped ? "#e5e7eb" : "#f4f4f5" }, ...cols.slice(1).map(() => ({}))]);
        body.push(...g.items.map(row));
      }
    } else body.push(...list.map(row));
    const totalPart = itemsTotalPart(parts);
    if (totalPart) {
      const priceAt = cols.findIndex((c) => c.key === "price");
      const labelAt = priceAt > 0 ? priceAt - 1 : cols.length - 1 === priceAt ? 0 : cols.length - 1;
      body.push(
        cols.map((c, i) =>
          i === priceAt
            ? { text: money.format(total), bold: true, alignment: "center" }
            : i === labelAt
              ? { text: fillTitle(totalPart.text, vars), bold: totalPart.bold, alignment: c.key === "name" ? "left" : "center" }
              : { text: "" }
        )
      );
    }
    return { table: { widths: cols.map((c) => (c.key === "name" ? "*" : 70)), headerRows: 1, body }, layout: tableLayout(), margin: [0, 0, 0, 15] };
  };

  type Builder = (s: SpecSection, w: number) => unknown[];
  const titled = (s: SpecSection, w: number, margin?: number[]) => {
    const title = fill(s.title);
    return title ? [sectionTitle(title, w, margin)] : [];
  };
  const sections: Record<SectionKey, Builder> = {
    header: (s, w) => {
      const band = style.header === "band";
      const stack = lineNodes(s, w - (band ? 16 : 0), { onBand: band });
      if (!stack.length) return [];
      if (band) return [{ table: { widths: ["*"], body: [[{ stack, fillColor: accent, margin: [8, 8, 8, 8] }]] }, layout: "noBorders", margin: [0, 0, 0, 10] }];
      if (style.header === "card")
        return [
          {
            table: { widths: ["*"], body: [[{ stack, fillColor: accent, fillOpacity: 0.07, margin: [8, 7, 8, 7] }]] },
            layout: { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: () => accent, vLineColor: () => accent },
            margin: [0, 0, 0, 10],
          },
        ];
      return [
        { stack, margin: [0, 0, 0, 4] },
        // Linija u boji naglaska ispod zaglavlja
        style.header === "line" ? { canvas: [{ type: "line", x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 1, lineColor: accent }], margin: [0, 0, 0, 8] } : { text: "", margin: [0, 0, 0, 6] },
      ];
    },
    docInfo: (s, w) => {
      const title = fill(s.title);
      const lines = lineNodes(s, w);
      if (!title && !lines.length) return [];
      return [{ stack: [...(title ? [{ text: title, bold: true, fontSize: fs + 3, color: accent, margin: [0, 0, 0, 4] }] : []), ...lines], alignment: s.align, margin: [0, 0, 0, 10] }];
    },
    patient: (s, w) => {
      const title = fill(s.title);
      const lines = lineNodes(s, w);
      return [
        ...(title ? [{ text: title, bold: true, fontSize: fs + 2, color: accent, alignment: s.align, margin: [0, 0, 0, 2] }] : []),
        ...(lines.length ? [{ stack: lines, margin: [0, 0, 0, 12] }] : []),
      ];
    },
    lodging: (s, w) => {
      if (!m.extraRows.length) return [];
      const title = fill(s.title);
      return [...(title ? [sectionTitle(title, w, [0, 4, 0, 4])] : []), { ...moneyTable(s, m.extraRows), margin: [0, title ? 0 : 10, 0, 15] }];
    },
    physio: (s, w) => {
      if (!m.physioItems.length) return [];
      return [...titled(s, w), itemsTable(s, m.physioItems, m.physioRSD, false)];
    },
    items: (s, w) => [...titled(s, w), itemsTable(s, m.costItems, m.costsRSD, t.groupItems)],
    totals: (s, w) => [
      ...titled(s, w, [0, 10, 0, 5]),
      { ...moneyTable(s, [...m.finalRows, m.grandTotal], "grand"), margin: [0, 0, 0, style.total === "callout" ? 6 : 15] },
      // Veliki okvir sa iznosom za uplatu
      ...(style.total === "callout"
        ? [
            {
              unbreakable: true,
              table: {
                widths: ["*", "auto"],
                body: [
                  [
                    { text: "ZA UPLATU", bold: true, color: "#ffffff", fontSize: fs, characterSpacing: 0.8, fillColor: accent, margin: [8, 8, 0, 6] },
                    {
                      stack: [
                        { text: vars.totalRSD ?? "", bold: true, fontSize: fs + 5, color: "#ffffff", alignment: "right" },
                        { text: `ili ${vars.totalEUR ?? ""}`, fontSize: fs - 1, color: "#ffffff", alignment: "right" },
                      ],
                      fillColor: accent,
                      margin: [0, 6, 8, 6],
                    },
                  ],
                ],
              },
              layout: "noBorders",
              margin: [0, 0, 0, 15],
            },
          ]
        : []),
    ],
    note: (s, w) => {
      const lines = lineNodes(s, w);
      if (!lines.length || !vars.note) return [];
      return [{ stack: [...titled(s, w, [0, 5, 0, 3]), ...lines], alignment: s.align, margin: [0, 0, 0, 10] }];
    },
    payment: (s, w) => {
      const lines = lineNodes(s, w);
      if (!lines.length) return [];
      return [{ stack: [...titled(s, w, [0, 0, 0, 3]), ...lines], alignment: s.align, margin: [0, 4, 0, 12] }];
    },
    qr: (s, w) => {
      // Dve grupe: kod za pregled (+ tekst i adresa) i kod za plaćanje (+ oznaka NBS IPS QR i tekst)
      const showLink = qrSettings.mode !== "payment" && !!params.shareUrl;
      const showPay = !!pay?.ok;
      const groups: Array<{ id: "link" | "pay"; lines: ResolvedLine[] }> = [];
      const into = (id: "link" | "pay", l: ResolvedLine) => {
        if ((id === "link" && !showLink) || (id === "pay" && !showPay)) return;
        let g = groups.find((x) => x.id === id);
        if (!g) groups.push((g = { id, lines: [] }));
        g.lines.push(l);
      };
      for (const l of resolveLines(s.key, partsFor(s), vars)) {
        if (l.kind === "code") into("link", l);
        else if (l.kind === "pay") into("pay", l);
        else if (l.kind === "text") into(l.runs.some((r) => r.key === "payCaption") ? "pay" : "link", l);
      }
      // Grupa bez koda (kod sakriven) se ne štampa
      const withCode = groups.filter((g) => g.lines.some((l) => l.kind === "code" || l.kind === "pay"));
      if (!withCode.length) return [];
      // Dva koda jedan pored drugog samo kad ima mesta; inače jedan ispod drugog
      const sideBySide = withCode.length > 1 && w >= 300;
      const colW = sideBySide ? (w - 12) / 2 : w;
      // Kod za plaćanje: najmanje ~3,2 cm (moduli od 2 pt), da ga aplikacije banaka pouzdano čitaju
      const codeFit = (size: PartSize, payCode = false) => (payCode ? Math.max(PAY_QR_MIN, qrSize[size] + 16) : Math.min(qrSize[size], Math.max(56, colW - 8)));
      const codeOf = (g: (typeof withCode)[number], l: ResolvedLine & { size: PartSize }) =>
        g.id === "pay"
          ? { stack: [qrNode(pay!.ok ? pay!.text : "", codeFit(l.size, true), s.align), { text: "NBS IPS QR", fontSize: 6.5, bold: true, characterSpacing: 0.4, color: "#333", alignment: s.align, margin: [0, 0, 0, 3] }] }
          : qrNode(params.shareUrl!, codeFit(l.size), s.align);
      const groupNode = (g: (typeof withCode)[number]) => {
        const codeAt = g.lines.findIndex((l) => l.kind === "code" || l.kind === "pay");
        const code = g.lines[codeAt] as ResolvedLine & { size: PartSize };
        // Na uskom mestu sa dva koda adresa linka se ne štampa (preduga je)
        const lines = g.lines.filter((l) => !(withCode.length > 1 && !sideBySide && l.kind === "text" && l.runs.every((r) => r.key === "url")));
        const at = lines.indexOf(code);
        const text = lines.filter((_, i) => i !== at).map((l) => lineNode(s, l, colW - qrSize[code.size] - 12)).filter(Boolean);
        // Jedna grupa na širokom mestu: kod levo ili desno od teksta
        if (withCode.length === 1 && w >= 260 && text.length && (at === 0 || at === lines.length - 1)) {
          const codeCol = { ...codeOf(g, code), width: codeFit(code.size, g.id === "pay") + 8 };
          const textCol = { width: "*", stack: text, margin: at === 0 ? [8, 6, 0, 0] : [0, 6, 8, 0] };
          return { columns: at === 0 ? [codeCol, textCol] : [textCol, codeCol], columnGap: 4 };
        }
        return { stack: lines.map((l, i) => (i === at ? codeOf(g, code) : lineNode(s, l, colW))).filter(Boolean), alignment: s.align, margin: [0, 0, 0, 6] };
      };
      const body = sideBySide ? { columns: withCode.map((g) => ({ width: "*", ...groupNode(g) })), columnGap: 12 } : { stack: withCode.map(groupNode) };
      return [{ unbreakable: true, stack: [...titled(s, w, [0, 0, 0, 3]), body], alignment: s.align, margin: [0, 4, 0, 12] }];
    },
    signatures: (s, w) => {
      const sigs = partsFor(s).filter((p) => p.enabled && partGroupOf(s.key, p.key) === "signature" && fill(p.text));
      if (!sigs.length) return [];
      const gap = 30;
      const lineW = Math.max(60, Math.min(180, (w - gap * (sigs.length - 1)) / sigs.length));
      const sig = (p: SpecPart) => {
        const [label, ...names] = fill(p.text).split("\n");
        return {
          width: "*",
          stack: [
            { canvas: [{ type: "line", x1: 0, y1: 0, x2: lineW, y2: 0, lineWidth: 0.5, lineColor: "#555" }], margin: [0, 28, 0, 2] },
            { text: label, fontSize: SIZE_PT[p.size] - 2, color: inkOf(p.color) ?? "#555", bold: p.bold, italics: p.italic },
            ...names.filter((n) => n.trim()).map((n) => ({ text: n.trim(), fontSize: SIZE_PT[p.size] - 2 })),
          ],
        };
      };
      return [{ unbreakable: true, columns: sigs.map(sig), columnGap: gap, margin: [0, 10, 0, 10] }];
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
    // Traka u boji naglaska na vrhu svake strane
    ...(style.stripe ? { background: () => ({ canvas: [{ type: "rect", x: 0, y: 0, w: 595.28, h: 10, color: accent }] }) } : {}),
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
