// PDF izveštaja fizioterapeuta (logo gore levo, kao lekarski izveštaj). Učitava se tek na zahtev.
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { loadImageAsBase64 } from "@shared/lib/loadImageAsBase64";
import { getScript } from "@shared/lib/script";
import { inScript } from "@shared/lib/pdfScript";
import { DEFAULT_FACILITY, type Facility, facilityContactLine } from "@entities/facility/facility";
import { mobilityLabel, PhysioReport, physioReportTitle, physioSigner } from "@features/physio-reports/model";
import logoUrl from "../../../../public/images/logo/logo-medikalija.webp";

(pdfMake as unknown as { vfs: unknown }).vfs = vfsFonts;

const dateTime = (iso: string) => new Date(iso).toLocaleString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const dateOnly = (iso: string) => new Date(iso).toLocaleDateString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric" });
const person = (p?: { name: string; lastName: string }) => (p ? `${p.name} ${p.lastName}` : "");

function section(title: string, body: string | undefined): Content[] {
  if (!body?.trim()) return [];
  return [
    { text: title.toUpperCase(), style: "label", margin: [0, 10, 0, 3] },
    { text: body, style: "body" },
  ];
}

/** "preview" vraća adresu PDF-a (blob:) za pregled pre štampe */
export async function generatePhysioReportPDF(report: PhysioReport, facility: Facility, mode: "download" | "print" | "preview" = "download"): Promise<string | undefined> {
  const logoSource = facility.logo || (facility.name === DEFAULT_FACILITY.name ? logoUrl : "");
  const logo = logoSource ? await loadImageAsBase64(logoSource).catch(() => "") : "";
  const draft = report.status !== "signed";
  const contact = facilityContactLine(facility);
  const status = [report.mobility ? `Pokretljivost: ${mobilityLabel(report.mobility)}` : "", report.pain !== null && report.pain !== undefined ? `Bol (0–10): ${report.pain}` : ""].filter(Boolean).join("   ·   ");

  const content: Content[] = [
    {
      columns: [
        logo ? { image: logo, fit: [150, 60], width: 160 } : { text: "", width: 0 },
        {
          width: "*",
          stack: [
            { text: facility.name, bold: true, fontSize: 12 },
            ...(facility.subtitle ? [{ text: facility.subtitle, fontSize: 9, color: "#555" }] : []),
            ...(contact ? [{ text: contact, fontSize: 8, color: "#666", margin: [0, 2, 0, 0] as [number, number, number, number] }] : []),
          ],
        },
      ],
      columnGap: 10,
    },
    { canvas: [{ type: "line", x1: 0, y1: 6, x2: 515, y2: 6, lineWidth: 0.5, lineColor: "#999" }], margin: [0, 4, 0, 10] },
    { text: `${physioReportTitle(report.type)}${draft ? " — NACRT" : ""}`.toUpperCase(), style: "title" },
    {
      columns: [
        { stack: [{ text: "Korisnik", style: "label" }, { text: person(report.patient), bold: true }, ...(report.patient.dateOfBirth ? [{ text: `rođ. ${dateOnly(report.patient.dateOfBirth)}`, fontSize: 9 }] : [])] },
        { stack: [{ text: "Datum", style: "label" }, { text: dateTime(report.visitDate) }], alignment: "right" },
      ],
      margin: [0, 8, 0, 4],
    },
    ...section("Dijagnoza / razlog terapije", report.diagnosis),
    ...section("Anamneza", report.anamnesis),
    ...section("Funkcionalni status", report.findings),
    ...(status ? [{ text: status, style: "body", margin: [0, report.findings?.trim() ? 3 : 10, 0, 0] } as Content] : []),
    ...section("Ciljevi terapije", report.goals),
    ...section("Sprovedena terapija", report.therapy),
    ...section("Tok i rezultat", report.progress),
    ...section("Preporuka", report.recommendation),
    {
      columns: [
        { text: "" },
        {
          width: 200,
          stack: [
            { text: draft ? "Nacrt — nije potpisan" : `Potpisano ${report.signedAt ? dateTime(report.signedAt) : ""}`, fontSize: 8, color: "#666" },
            { text: "Fizioterapeut", fontSize: 8, color: "#666", margin: [0, 8, 0, 0] },
            { text: physioSigner(report), bold: true, margin: [0, 16, 0, 0] },
            { canvas: [{ type: "line", x1: 0, y1: 2, x2: 200, y2: 2, lineWidth: 0.5 }] },
            { text: "potpis", fontSize: 7, color: "#888", margin: [0, 2, 0, 0] },
          ],
        },
      ],
      margin: [0, 30, 0, 0],
    },
  ];

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [40, 40, 40, 50],
    ...(draft ? { watermark: { text: "NACRT", color: "#bbb", opacity: 0.25, bold: true } } : {}),
    content,
    footer: (page, pages) => ({ text: `${facility.name} · ${person(report.patient)} · strana ${page}/${pages}`, fontSize: 7, color: "#888", alignment: "center", margin: [40, 20, 40, 0] }),
    styles: {
      title: { fontSize: 14, bold: true, alignment: "center", margin: [0, 0, 0, 4] },
      label: { fontSize: 8, bold: true, color: "#666" },
      body: { fontSize: 10, lineHeight: 1.25 },
    },
    defaultStyle: { fontSize: 10 },
  };

  const pdf = pdfMake.createPdf(inScript(doc, getScript()));
  if (mode === "preview") return URL.createObjectURL(await pdf.getBlob());
  const fileName = `fizioterapija-${person(report.patient).replace(/\s+/g, "-")}-${dateOnly(report.visitDate).replace(/\./g, "-")}.pdf`;
  if (mode === "print") pdf.print();
  else pdf.download(fileName);
  return undefined;
}
