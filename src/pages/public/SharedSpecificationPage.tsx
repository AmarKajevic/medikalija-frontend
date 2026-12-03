import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { LuDownload, LuLink2Off } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { getErrorMessage, notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { formatEUR, formatRSD, formatQty } from "@shared/lib/format";
import { DEFAULT_FACILITY, facilityContactLine, useFacility } from "@entities/facility/facility";
import {
  DEFAULT_SPEC_TEMPLATE,
  DEFAULT_STYLE,
  fillTitle,
  isCustomKey,
  isSectionOn,
  layoutRows,
  type SectionKey,
  type SpecSection,
} from "@entities/spec-template/specTemplate";
import { fetchSharedSpec } from "@features/specification/lib/share";
import { fillVarsOf, groupItems, specModel, type MoneyRow, type SpecDocItem } from "@features/specification/lib/specDocument";

// Širina dela na većem ekranu (na telefonu su svi delovi jedan ispod drugog)
const SPAN = { full: "sm:col-span-6", twoThirds: "sm:col-span-4", half: "sm:col-span-3", third: "sm:col-span-2" } as const;
const TEXT_ALIGN = { left: "text-left", center: "text-center", right: "sm:text-right" } as const;

// Javni pregled specifikacije (QR kod u PDF-u / link iz mejla), bez prijave.
// Prikazuje snimak dokumenta onakav kakav je odštampan; prilagođen telefonu.
export default function SharedSpecificationPage() {
  const { token = "" } = useParams();
  const { facility: liveFacility } = useFacility();
  const [downloading, setDownloading] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ["shared-spec", token], queryFn: () => fetchSharedSpec(token), retry: false });

  // Stranica sa ličnim podacima: ne indeksira se i adresa se ne šalje drugim sajtovima
  useEffect(() => {
    const metas = [
      Object.assign(document.createElement("meta"), { name: "robots", content: "noindex, nofollow" }),
      Object.assign(document.createElement("meta"), { name: "referrer", content: "no-referrer" }),
    ];
    metas.forEach((m) => document.head.appendChild(m));
    return () => metas.forEach((m) => m.remove());
  }, []);

  if (isLoading) return <PageLoader />;
  if (error || !data) {
    return (
      <Shell>
        <div className="rounded-2xl bg-white p-8 text-center shadow-theme-sm dark:bg-gray-900">
          <LuLink2Off className="mx-auto h-10 w-10 text-gray-400" />
          <h1 className="mt-3 text-lg font-semibold text-gray-900 dark:text-white">Specifikacija nije dostupna</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{getErrorMessage(error, "Link nije ispravan.")}</p>
        </div>
      </Shell>
    );
  }

  const doc = data.snapshot;
  const t = doc.template ?? DEFAULT_SPEC_TEMPLATE;
  // Podaci ustanove iz snimka; logo iz trenutnih podešavanja
  const facility = { ...DEFAULT_FACILITY, ...doc.facility, logo: liveFacility.logo };
  const m = specModel(doc);
  const vars = fillVarsOf(doc, m.period, facility);
  const fill = (text: string) => fillTitle(text, vars).trim();
  const titleOf = (key: SectionKey) => fill(t.sections.find((s) => s.key === key)?.title ?? "");
  const accent = t.accentColor;
  const style = { ...DEFAULT_STYLE, ...t.style };
  const contact = facilityContactLine(facility);

  const download = async () => {
    setDownloading(true);
    try {
      const { generateSpecificationPDF } = await import("@features/specification/lib/generateSpecificationPDF");
      await generateSpecificationPDF({ ...doc, facility, mode: "download", shareUrl: isSectionOn(t, "qr") ? window.location.href : undefined });
    } catch (err) {
      notify.error(err, "PDF nije napravljen.");
    } finally {
      setDownloading(false);
    }
  };

  const Title = ({ k }: { k: SectionKey }) => {
    const text = titleOf(k);
    return text ? <h2 className="mb-2 text-sm font-semibold" style={{ color: accent }}>{text}</h2> : null;
  };

  const band = style.header === "band";
  const blocks: Partial<Record<SectionKey, (s: SpecSection) => React.ReactNode>> = {
    header: (s) => (
      <div className={`${TEXT_ALIGN[s.align]} ${band ? "rounded-xl p-4 text-white" : style.header === "line" ? "border-b-2 pb-3" : ""}`} style={band ? { backgroundColor: accent } : { borderColor: accent }}>
        {facility.logo && <img src={facility.logo} alt="" className={`mb-2 h-12 max-w-[200px] object-contain ${s.align === "center" ? "mx-auto" : s.align === "right" ? "sm:ml-auto" : ""}`} />}
        <p className={`font-semibold ${band ? "" : "text-gray-900 dark:text-white"}`}>{facility.name}</p>
        {facility.subtitle && <p className={`text-xs ${band ? "opacity-90" : "text-gray-500"}`}>{facility.subtitle}</p>}
        {contact && <p className={`mt-1 text-xs ${band ? "opacity-90" : "text-gray-500"}`}>{contact}</p>}
      </div>
    ),
    docInfo: (s) => (
      <div className={`text-sm ${TEXT_ALIGN[s.align]}`}>
        {fill(s.title) && <p className="text-lg font-bold" style={{ color: accent }}>{fill(s.title)}</p>}
        <p className="text-gray-600 dark:text-gray-400">Period: <span className="text-gray-900 dark:text-white">{m.period}</span></p>
        <p className="text-gray-600 dark:text-gray-400">Za uplatu: <span className="font-semibold text-gray-900 dark:text-white">{vars.totalRSD} / {vars.totalEUR}</span></p>
      </div>
    ),
    patient: (s) => (
      <div className={TEXT_ALIGN[s.align]}>
        {titleOf("patient") && <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: accent }}>{titleOf("patient")}</p>}
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">{doc.patientName}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Period: {m.period}</p>
      </div>
    ),
    lodging: () => m.extraRows.length > 0 && (
      <div>
        <Title k="lodging" />
        <MoneyTable rows={m.extraRows} />
      </div>
    ),
    physio: () => m.physioItems.length > 0 && (
      <div>
        <Title k="physio" />
        <ItemsTable items={m.physioItems} total={m.physioRSD} grouped={false} />
      </div>
    ),
    items: () => (
      <div>
        <Title k="items" />
        <ItemsTable items={m.costItems} total={m.costsRSD} grouped={t.groupItems} />
      </div>
    ),
    totals: () => (
      <div>
        <Title k="totals" />
        <MoneyTable rows={[...m.finalRows, m.grandTotal]} />
      </div>
    ),
    note: (s) => doc.note?.trim() && (
      <div className={TEXT_ALIGN[s.align]}>
        <Title k="note" />
        <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{doc.note}</p>
      </div>
    ),
    payment: (s) => (facility.bankAccount || t.texts.paymentInstructions || t.texts.legalNote) && (
      <div className={`rounded-xl bg-gray-50 p-4 text-sm dark:bg-white/[0.03] ${TEXT_ALIGN[s.align]}`}>
        <Title k="payment" />
        {facility.bankAccount && (
          <p className="text-gray-700 dark:text-gray-300">
            Tekući račun: <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{facility.bankAccount}</span> · {facility.name}
          </p>
        )}
        {t.texts.paymentInstructions && <p className="mt-1 text-gray-600 dark:text-gray-400">{t.texts.paymentInstructions}</p>}
        {t.texts.legalNote && <p className="mt-1 italic text-gray-500">{t.texts.legalNote}</p>}
      </div>
    ),
  };

  // Dodatna polja: tekst sa poljima za zamenu, razmak (samo na većem ekranu) i linija
  const customBlock = (s: SpecSection): React.ReactNode => {
    if (s.kind === "space") return <div className="hidden sm:block" />;
    if (s.kind === "line") return <hr className="border-t-2" style={{ borderColor: accent }} />;
    const title = fill(s.title);
    const text = fill(s.text ?? "");
    if (!title && !text) return null;
    return (
      <div className={`text-sm ${TEXT_ALIGN[s.align]} ${s.boxed ? "rounded-xl border p-3" : ""}`} style={s.boxed ? { borderColor: accent, backgroundColor: `${accent}0f` } : undefined}>
        {title && <h2 className="mb-1 font-semibold" style={{ color: accent }}>{title}</h2>}
        {text && <p className="whitespace-pre-line text-gray-700 dark:text-gray-300">{text}</p>}
      </div>
    );
  };
  // Raspored kao u PDF-u (QR kod i potpisi se ne prikazuju na mreži)
  const rendered = t.sections
    .filter((s) => s.enabled)
    .map((s) => ({ s, width: s.width ?? "full", node: isCustomKey(s.key) ? customBlock(s) : blocks[s.key as SectionKey]?.(s) }))
    .filter((b) => !!b.node);

  return (
    <Shell>
      <article className="overflow-hidden rounded-2xl bg-white shadow-theme-sm dark:bg-gray-900">
        <div className="space-y-6 p-5">
          {layoutRows(rendered).map((row, i) => (
            <div key={i} className="grid gap-4 sm:grid-cols-6 sm:gap-6">
              {row.map((b) => (
                <section key={b.s.key} className={`min-w-0 ${SPAN[b.width]}`}>
                  {b.node}
                </section>
              ))}
            </div>
          ))}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 dark:border-gray-800 dark:bg-white/[0.02]">
          <p className="text-xs text-gray-500">Link važi do {formatDay(data.expiresAt)}</p>
          <Button size="sm" startIcon={<LuDownload className="h-4 w-4" />} loading={downloading} onClick={() => void download()}>
            Preuzmi PDF
          </Button>
        </footer>
      </article>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-gray-100 px-4 py-6 dark:bg-gray-950 sm:py-10">
      <div className="mx-auto max-w-3xl">{children}</div>
    </main>
  );
}

function MoneyTable({ rows }: { rows: MoneyRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500 dark:bg-white/[0.03]">
          <tr>
            <th className="px-3 py-2 text-left font-medium"><span className="sr-only">Stavka</span></th>
            <th className="px-3 py-2 text-right font-medium">RSD</th>
            <th className="px-3 py-2 text-right font-medium">EUR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-t border-gray-100 dark:border-gray-800 ${r.bold ? "font-semibold text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-300"}`}>
              <td className="px-3 py-2">{r.label}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatRSD(r.rsd)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatEUR(r.eur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ItemsTable({ items, total, grouped }: { items: SpecDocItem[]; total: number; grouped: boolean }) {
  const row = (item: SpecDocItem, i: number, prefix = "") => (
    <tr key={`${prefix}${i}`} className="border-t border-gray-100 text-gray-700 dark:border-gray-800 dark:text-gray-300">
      <td className="px-3 py-2">
        {item.formattedName}
        {item.priceList && <span className="text-xs text-gray-500"> = {item.priceList}</span>}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums">{item.amountText ?? formatQty(item.amount)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatRSD(item.price)}</td>
    </tr>
  );
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500 dark:bg-white/[0.03]">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Naziv</th>
            <th className="px-3 py-2 text-center font-medium">Količina</th>
            <th className="px-3 py-2 text-right font-medium">Iznos</th>
          </tr>
        </thead>
        <tbody>
          {grouped
            ? groupItems(items).flatMap((g) => [
                <tr key={`g-${g.group}`} className="border-t border-gray-100 bg-gray-50/70 dark:border-gray-800 dark:bg-white/[0.02]">
                  <td colSpan={3} className="px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-400">{g.group}</td>
                </tr>,
                ...g.items.map((item, i) => row(item, i, `${g.group}-`)),
              ])
            : items.map((item, i) => row(item, i))}
          <tr className="border-t border-gray-200 font-semibold text-gray-900 dark:border-gray-700 dark:text-white">
            <td className="px-3 py-2" colSpan={2}>Ukupno</td>
            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatRSD(total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
