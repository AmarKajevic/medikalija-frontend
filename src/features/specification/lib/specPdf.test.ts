import { describe, expect, it, vi } from "vitest";

const captured: { doc?: unknown } = {};
vi.mock("pdfmake/build/pdfmake", () => ({ default: { createPdf: (doc: unknown) => { captured.doc = doc; return { getBlob: async () => new Blob(), print: () => {}, download: () => {} }; } } }));
vi.mock("pdfmake/build/vfs_fonts", () => ({ default: {} }));
vi.mock("@shared/lib/loadImageAsBase64", () => ({ loadImageAsBase64: async () => "" }));
vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:x" });

import { generateSpecificationPDF } from "./generateSpecificationPDF";

const texts = (node: unknown): string[] =>
  node == null ? [] : typeof node === "string" ? [node] : Array.isArray(node) ? node.flatMap(texts) : typeof node === "object" ? Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => (k === "text" && typeof v === "string" ? [v] : texts(v))) : [];

describe("PDF specifikacije: vanredna fizikalna terapija", () => {
  it("posebna tabela iznad specifikacije troškova i poseban red u obračunu", async () => {
    await generateSpecificationPDF({
      mode: "preview",
      patientName: "Milica Jovanović",
      startDate: "2026-09-25T00:00:00Z",
      endDate: "2026-10-24T00:00:00Z",
      items: [
        { formattedName: "Lab. analize - Kks+Crp", priceList: "420+750", amount: 1, price: 1170 },
        { formattedName: "Individualna aktivna fizikalna terapija", amount: 2, price: 2000, physio: true },
      ],
      debtEUR: 0, debtRSD: 0, lodgingEUR: 0, lodgingRSD: 0,
      specEUR: 31.7, specTotalRSD: 3170, totalRSD: 3170, totalEUR: 31.7,
      nextPeriodLabel: "",
      note: "Uplata do 10.",
      facility: { name: "Test dom", subtitle: "", logo: "" } as never,
    });
    const t = texts((captured.doc as { content: unknown }).content);
    const physioTitle = t.indexOf("Vanredna fizikalna terapija za period: 25.09.2026. – 24.10.2026.");
    const costsTitle = t.findIndex((x) => x.startsWith("Specifikacija troškova za period:"));
    expect(physioTitle).toBeGreaterThan(-1);
    expect(physioTitle).toBeLessThan(costsTitle);
    expect(t.indexOf("Individualna aktivna fizikalna terapija")).toBeLessThan(costsTitle);
    expect(t).toContain("Vanredna fizikalna terapija");
    expect(t).toContain("1.170,00"); // specifikacija troškova bez fizikalne
    expect(t).toContain("3.170,00"); // ukupno
    expect(t).toContain("Uplata do 10.");
    // Bez smeštaja konačan obračun nema red smeštaja
    expect(t).not.toContain("Smeštaj");
    if (process.env.SPEC_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.SPEC_PDF_OUT, JSON.stringify(captured.doc));
  });

  it("konačan obračun: smeštaj, fizikalna, specifikacija troškova, dug; naziv vanstandardnog smeštaja tačno kako je napisan", async () => {
    await generateSpecificationPDF({
      mode: "preview",
      patientName: "Milica Jovanović",
      startDate: "2026-09-25T00:00:00Z",
      endDate: "2026-10-24T00:00:00Z",
      items: [
        { formattedName: "Andol", amount: 1, price: 100 },
        { formattedName: "Grupna fizikalna terapija", amount: 1, price: 800, physio: true },
      ],
      debtEUR: 5, debtRSD: 585, lodgingEUR: 900, lodgingRSD: 105300, earlyLodgingEUR: 100, earlyLodgingRSD: 11700,
      includeDebt: true, includeLodging: true, includeEarlyLodging: true,
      earlyLodgingNote: "ne štampa se uz naziv",
      earlyLodgingTitle: "Otkazni rok 15 dana — izlazak za 10 dana",
      specEUR: 9, specTotalRSD: 900, totalRSD: 118485, totalEUR: 1014,
      nextPeriodLabel: "25.10.2026. — 23.11.2026.",
      facility: { name: "Test dom", subtitle: "", logo: "" } as never,
    });
    const t = texts((captured.doc as { content: unknown }).content);
    const final = t.slice(t.indexOf("Konačan obračun"));
    const order = ["Smeštaj", "Otkazni rok 15 dana — izlazak za 10 dana", "Vanredna fizikalna terapija", "Specifikacija troškova", "Dug iz prethodnog perioda", "Račun za naplatu (ukupno)"];
    expect(order.map((l) => final.indexOf(l))).toEqual([...order.map((l) => final.indexOf(l))].sort((a, b) => a - b));
    expect(order.every((l) => final.includes(l))).toBe(true);
    expect(final.some((l) => l.startsWith("Smeštaj za period"))).toBe(false);
    // Prva tabela i dalje ima period smeštaja; naziv vanstandardnog ide bez napomene
    expect(t).toContain("Smeštaj za period 25.10.2026. — 23.11.2026.");
    expect(t.some((l) => l.includes("ne štampa se uz naziv"))).toBe(false);
    if (process.env.SPEC_PDF_OUT2) (await import("node:fs")).writeFileSync(process.env.SPEC_PDF_OUT2, JSON.stringify(captured.doc));
  });
});

describe("PDF specifikacije po šablonu", () => {
  const base = {
    patientName: "Milica Jovanović",
    startDate: "2026-09-25T00:00:00Z",
    endDate: "2026-10-24T00:00:00Z",
    items: [
      { formattedName: "Andol", amount: 1, price: 100, group: "Lekovi — tablete, kapsule" },
      { formattedName: "Pelene", amount: 3, price: 300, group: "Potrošni materijal" },
      { formattedName: "Brufen", amount: 1, price: 50, group: "Lekovi — tablete, kapsule" },
    ],
    debtEUR: 0, debtRSD: 0, lodgingEUR: 0, lodgingRSD: 0,
    specEUR: 4.5, specTotalRSD: 450, totalRSD: 450, totalEUR: 4.5,
    nextPeriodLabel: "",
    note: "Napomena uprave",
    facility: { name: "Test dom", bankAccount: "160-123-45", logo: "" } as never,
  };
  const payFacility = { name: "Dom Sunce", city: "Novi Sad", bankAccount: "845-404849-87", logo: "" } as never;
  const qrOf = (node: unknown): string[] =>
    node == null || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(qrOf) : Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => (k === "qr" && typeof v === "string" ? [v] : qrOf(v)));

  it("delovi idu redom iz šablona, isključeni se ne štampaju; naslovi sa {period}", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const sec = { width: "full" as const, align: "left" as const };
    const template = {
      ...DEFAULT_SPEC_TEMPLATE,
      sections: [
        { ...sec, key: "totals" as const, enabled: true, title: "Za uplatu" },
        { ...sec, key: "items" as const, enabled: true, title: "Troškovi ({period})" },
        { ...sec, key: "note" as const, enabled: false, title: "Napomena:" },
        { ...sec, key: "payment" as const, enabled: true, title: "Uplata" },
      ],
      texts: { ...DEFAULT_SPEC_TEMPLATE.texts, legalNote: "Nije u sistemu PDV-a." },
    };
    const t = texts(buildSpecificationDoc({ ...base, template }).content);
    expect(t.indexOf("Za uplatu")).toBeLessThan(t.indexOf("Troškovi (25.09.2026. – 24.10.2026.)"));
    expect(t.indexOf("Troškovi (25.09.2026. – 24.10.2026.)")).toBeLessThan(t.indexOf("Uplata"));
    expect(t).not.toContain("Napomena uprave");
    expect(t).not.toContain("Test dom"); // zaglavlje nije u šablonu
    expect(t.some((x) => x.includes("160-123-45"))).toBe(true);
    expect(t).toContain("Nije u sistemu PDV-a.");
  });

  it("QR kod za plaćanje (NBS IPS) samo kad je račun ustanove ispravan, nikad link za pregled; stavke po grupama", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    // Neispravan račun: nema koda (ni sa linkom za pregled)
    expect(qrOf(buildSpecificationDoc({ ...base, shareUrl: "https://dom.test/s/abc" }).content)).toEqual([]);
    const doc = buildSpecificationDoc({ ...base, facility: payFacility, shareUrl: "https://dom.test/s/abc", template: { ...DEFAULT_SPEC_TEMPLATE, groupItems: true } });
    const [code, ...rest] = qrOf(doc.content);
    expect(rest).toEqual([]);
    expect(code).toMatch(/^K:PR\|V:01\|C:1\|R:845000000040484987\|N:Dom Sunce\r\nNovi Sad\|I:RSD450,00\|SF:221\|S:Smeštaj Milica Jovanović$/);
    expect(texts(doc.content).join(" ")).not.toContain("https://dom.test/s/abc");
    const t = texts(doc.content);
    // Grupe redom kako dolaze, stavke ispod svoje grupe
    expect(t.indexOf("Lekovi — tablete, kapsule")).toBeLessThan(t.indexOf("Andol"));
    expect(t.indexOf("Brufen")).toBeLessThan(t.indexOf("Potrošni materijal"));
    expect(t.indexOf("Potrošni materijal")).toBeLessThan(t.indexOf("Pelene"));
  });

  it("delovi iste širine staju jedan pored drugog; dodatna polja sa poljima za zamenu; stil", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const template = {
      ...DEFAULT_SPEC_TEMPLATE,
      style: { header: "band" as const, table: "striped" as const, total: "highlight" as const, titles: "caps" as const, stripe: false },
      sections: [
        { key: "header" as const, enabled: true, title: "", width: "half" as const, align: "left" as const },
        { key: "custom-a" as const, kind: "text" as const, enabled: true, title: "Račun za {korisnik}", text: "Ukupno: {ukupnoRSD}", width: "half" as const, align: "right" as const, boxed: true },
        { key: "custom-b" as const, kind: "space" as const, enabled: true, title: "", width: "third" as const, align: "left" as const },
        { key: "qr" as const, enabled: true, title: "Pregled", width: "third" as const, align: "left" as const },
        { key: "totals" as const, enabled: true, title: "Obračun", width: "full" as const, align: "left" as const },
      ],
    };
    const doc = buildSpecificationDoc({ ...base, facility: payFacility, template });
    const content = doc.content as Array<{ columns?: Array<{ width: number | string; stack?: unknown[] }> }>;
    // Prvi red: zaglavlje i tekst po pola; drugi: prazno, QR i slobodno mesto desno
    expect(content[0]!.columns!.map((c) => c.width)).toEqual([249, 249]);
    expect(content[1]!.columns).toHaveLength(3);
    expect(content[1]!.columns![2]!.width).toBe("*");
    expect(qrOf(content[1])).toHaveLength(1);
    expect(qrOf(content[1])[0]).toMatch(/^K:PR\|/);
    const t = texts(doc.content);
    expect(t).toContain("RAČUN ZA MILICA JOVANOVIĆ");
    expect(t).toContain("Ukupno: 450,00 RSD");
    expect(t).toContain("OBRAČUN");
    // Istaknut red za uplatu: puna boja naglaska
    expect(JSON.stringify(doc.content)).toContain(`"fillColor":"${DEFAULT_SPEC_TEMPLATE.accentColor}","color":"#ffffff"`);
  });

  it("elementi delova: redosled, sakrivanje, tekst; kolone i redovi tabela po šablonu", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const { defaultParts } = await import("@entities/spec-template/parts");
    const reorder = (key: string, order: string[], patch: Record<string, Record<string, unknown>> = {}) => {
      const parts = defaultParts(key).map((p) => ({ ...p, ...(patch[p.key] ?? {}) }));
      return [...order.map((k) => parts.find((p) => p.key === k)!), ...parts.filter((p) => !order.includes(p.key))];
    };
    const sec = (key: string, parts: ReturnType<typeof reorder>) => ({ key: key as "header", enabled: true, title: "", width: "full" as const, align: "left" as const, parts });
    const template = {
      ...DEFAULT_SPEC_TEMPLATE,
      sections: [
        sec("header", [
          ...reorder("header", ["pib", "name"], { subtitle: { enabled: false }, name: { text: "DOM {ustanova}" }, pib: { inline: false } }),
          { key: "line-abc", enabled: true, text: "Žiro: {racun}", size: "small" as const, bold: false, italic: false, color: "default" as const, inline: false },
        ]),
        sec("items", reorder("items", ["price", "name"], { qty: { enabled: false }, price: { text: "IZNOS" }, total: { text: "Svega" } })),
        sec("totals", reorder("totals", ["grand", "costs"], { grand: { text: "ZA UPLATU" }, debt: { enabled: false } })),
      ],
    };
    const doc = buildSpecificationDoc({ ...base, facility: { name: "Test dom", bankAccount: "160-123-45", logo: "", taxId: "999", subtitle: "Podnaslov" } as never, template });
    const t = texts(doc.content);
    expect(t.indexOf("PIB 999")).toBeLessThan(t.indexOf("DOM Test dom"));
    expect(t).not.toContain("Podnaslov");
    expect(t).toContain("Žiro: 160-123-45");
    // Stavke: iznos pa naziv, bez količine, "Svega" ispred iznosa
    expect(t.indexOf("IZNOS")).toBeLessThan(t.indexOf("NAZIV"));
    expect(t).not.toContain("KOLIČINA");
    expect(t).toContain("Svega");
    // Obračun: prvo ukupno, pa specifikacija troškova
    expect(t.indexOf("ZA UPLATU")).toBeLessThan(t.indexOf("Specifikacija troškova"));
  });

  it("logo je element zaglavlja: štampa se na svom mestu i može se sakriti", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const logo = "data:image/png;base64,AAAA";
    expect(JSON.stringify(buildSpecificationDoc(base, logo).content)).toContain(logo);
    const hidden = {
      ...DEFAULT_SPEC_TEMPLATE,
      sections: DEFAULT_SPEC_TEMPLATE.sections.map((s) => (s.key === "header" ? { ...s, parts: s.parts!.map((p) => (p.key === "logo" ? { ...p, enabled: false } : p)) } : s)),
    };
    expect(JSON.stringify(buildSpecificationDoc({ ...base, template: hidden }, logo).content)).not.toContain(logo);
  });

  it("sačuvan šablon sa starim QR kodom za pregled: novi naslov i tekst, adresa linka se ne štampa", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const old = { size: "small" as const, bold: false, italic: false, color: "default" as const, inline: false, enabled: true };
    const template = {
      ...DEFAULT_SPEC_TEMPLATE,
      sections: [
        {
          key: "qr" as const, enabled: true, title: "Pregled na mreži", width: "full" as const, align: "left" as const,
          parts: [
            { ...old, key: "code", text: "", size: "normal" as const },
            { ...old, key: "caption", text: "Skenirajte kod telefonom: vidite specifikaciju i možete odmah da platite." },
            { ...old, key: "url", text: "{link}" },
          ],
        },
      ],
    };
    const doc = buildSpecificationDoc({ ...base, facility: payFacility, template, shareUrl: "https://dom.test/s/abc" });
    const t = texts(doc.content).join(" ");
    expect(t).toContain("Plaćanje QR kodom");
    expect(t).toContain("aplikaciji svoje banke");
    expect(t).not.toContain("Pregled na mreži");
    expect(t).not.toContain("https://dom.test/s/abc");
    expect(qrOf(doc.content)[0]).toMatch(/^K:PR\|/);
  });

  it("jedan QR kod (za plaćanje, i sa dugmetom Plati); veliki okvir sa iznosom; traka na vrhu strane", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE } = await import("@entities/spec-template/specTemplate");
    const template = { ...DEFAULT_SPEC_TEMPLATE, style: { ...DEFAULT_SPEC_TEMPLATE.style, total: "callout" as const, stripe: true }, qr: { pay: true, paymentCode: "221", purpose: "Smeštaj {korisnik}" } };
    const doc = buildSpecificationDoc({ ...base, facility: payFacility, template, shareUrl: "https://dom.test/s/abc" });
    expect(qrOf(doc.content)).toHaveLength(1);
    expect(qrOf(doc.content)[0]).toContain("|SF:221|");
    const t = texts(doc.content);
    expect(t).not.toContain("NBS IPS QR");
    expect(t).toContain("ZA UPLATU");
    expect(typeof (doc as { background?: unknown }).background).toBe("function");
  });

  it("kompaktni bez napomene: obračun ostaje desno, podaci za uplatu levo u istom redu (ne na drugoj strani)", async () => {
    const { buildSpecificationDoc } = await import("./generateSpecificationPDF");
    const { DEFAULT_SPEC_TEMPLATE, SPEC_PRESETS, applyPreset } = await import("@entities/spec-template/specTemplate");
    const template = applyPreset(DEFAULT_SPEC_TEMPLATE, SPEC_PRESETS.find((p) => p.id === "compact")!);
    const doc = buildSpecificationDoc({ ...base, note: "", template });
    const rows = doc.content as Array<{ columns?: Array<{ stack?: unknown[] }> }>;
    const row = rows.find((r) => r.columns?.some((c) => texts(c.stack ?? []).includes("KONAČAN OBRAČUN")))!;
    expect(row).toBeDefined();
    expect(texts(row.columns![1]!.stack ?? [])).toContain("KONAČAN OBRAČUN");
    expect(texts(row.columns![0]!.stack ?? [])).toContain("PODACI ZA UPLATU");
    expect(texts(doc.content)).not.toContain("NAPOMENA:");
    // Razmak ispod poslednjeg dela ne otvara praznu stranu
    const last = rows[rows.length - 1] as { columns?: Array<{ stack?: Array<{ margin?: number[] }> }>; margin?: number[] };
    const bottoms = [last.margin?.[3] ?? 0, ...(last.columns ?? []).map((c) => c.stack?.[c.stack.length - 1]?.margin?.[3] ?? 0)];
    expect(bottoms.every((m) => m === 0)).toBe(true);
  });

  it("ćirilica: link ispod QR koda ostaje latinicom", async () => {
    const { inScript } = await import("@shared/lib/pdfScript");
    const out = inScript({ stack: [{ text: "Pregled" }, { text: "https://dom.test/s/abc", link: "https://dom.test/s/abc" }] }, "cyrillic");
    expect(out.stack[0]!.text).toBe("Преглед");
    expect(out.stack[1]!.text).toBe("https://dom.test/s/abc");
  });
});
