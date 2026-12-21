import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { formatEUR, formatQty, formatRSD } from "@shared/lib/format";
import QrCode from "@shared/ui/QrCode";
import type { Facility } from "@entities/facility/facility";
import {
  DEFAULT_QR,
  DEFAULT_STYLE,
  withPaymentQr,
  fillTitle,
  columnRows,
  isCustomKey,
  partsOf,
  type SectionKey,
  type SpecSection,
  type SpecTemplate,
} from "@entities/spec-template/specTemplate";
import { partGroupOf, type PartSize } from "@entities/spec-template/parts";
import type { DropSide } from "@entities/spec-template/layoutOps";
import {
  fillVarsOf,
  groupItems,
  paymentQrOf,
  specModel,
  type MoneyRow,
  type SpecDocItem,
  type SpecDocument,
} from "../lib/specDocument";
import {
  itemsTotalPart,
  orWord,
  resolveColumns,
  resolveLines,
  resolveRows,
  type ResolvedLine,
} from "../lib/specParts";

// Specifikacija u HTML-u po šablonu — isti izgled za uređivač (prevlačenje, klik na tekst),
// umanjeni prikaz gotovih šablona i javnu stranicu (QR kod / link iz mejla).

export type EditTarget =
  | { kind: "title"; section: string }
  | { kind: "part"; section: string; part: string }
  | { kind: "custom"; section: string };

export interface SpecEditApi {
  selected: string | null;
  select: (key: string | null) => void;
  edit: (target: EditTarget) => void;
  /** Prevlačenje: `scope` je "block" ili "part:<deo>", strane na koje se može spustiti */
  bind: (
    scope: string,
    key: string,
    sides: string,
  ) => HTMLAttributes<HTMLElement> & Record<`data-${string}`, string>;
  dropSide: (scope: string, key: string) => DropSide | null;
  isDragging: (scope: string, key: string) => boolean;
  toolbar: (section: SpecSection) => ReactNode;
}

interface Props {
  doc: SpecDocument;
  template: SpecTemplate;
  facility: Facility;
  /** Link za pregled na mreži (polje {link} u tekstu) */
  linkUrl?: string;
  edit?: SpecEditApi;
  /** Javna stranica: na telefonu delovi jedan ispod drugog, bez QR koda za pregled */
  publicView?: boolean;
}

const SPAN = {
  full: "col-span-6",
  twoThirds: "col-span-4",
  half: "col-span-3",
  third: "col-span-2",
} as const;
const SPAN_SM = {
  full: "sm:col-span-6",
  twoThirds: "sm:col-span-4",
  half: "sm:col-span-3",
  third: "sm:col-span-2",
} as const;
const ALIGN = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

/** Traka koja pokazuje gde će deo pasti */
function DropMark({ side }: { side: DropSide | null }) {
  if (!side) return null;
  const pos = {
    left: "-left-1.5 inset-y-0 w-1.5",
    right: "-right-1.5 inset-y-0 w-1.5",
    top: "-top-1.5 inset-x-0 h-1.5",
    bottom: "-bottom-1.5 inset-x-0 h-1.5",
  }[side];
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute z-30 rounded-full bg-[#0072B2] shadow-[0_0_0_3px_rgba(0,114,178,0.25)] ${pos}`}
    />
  );
}

export default function SpecDocumentView({
  doc,
  template,
  facility,
  linkUrl,
  edit,
  publicView,
}: Props) {
  const t = withPaymentQr(template);
  const style = { ...DEFAULT_STYLE, ...t.style };
  const accent = t.accentColor;
  const px = t.fontSize * 1.333; // pt → px
  const m = specModel(doc);
  const vars = {
    ...fillVarsOf(doc, m.period, facility, linkUrl),
    link: linkUrl ?? "",
  };
  const fill = (s: string) => fillTitle(s, vars).trim();
  const partsFor = (s: SpecSection) => partsOf(t, s);
  const SIZE: Record<PartSize, string> = {
    small: `${(px * 0.86).toFixed(1)}px`,
    normal: `${px.toFixed(1)}px`,
    large: `${(px * 1.3).toFixed(1)}px`,
  };
  const editing = !!edit;
  const onBand = (s: SpecSection) =>
    s.key === "header" && style.header === "band";

  /** Element koji se može kliknuti (izmena) i prevući (premeštanje) u uređivaču */
  const partProps = (
    section: string,
    key: string,
    sides: string,
    cls = "",
  ): HTMLAttributes<HTMLElement> & { className: string } =>
    edit
      ? {
          ...edit.bind(`part:${section}`, key, sides),
          onClick: (e) => {
            e.stopPropagation();
            edit.edit({ kind: "part", section, part: key });
          },
          role: "button",
          tabIndex: 0,
          onKeyDown: (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              edit.edit({ kind: "part", section, part: key });
            }
          },
          className: `relative cursor-grab rounded-sm outline-offset-2 hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#0072B2] focus-visible:outline-2 focus-visible:outline-[#0072B2] ${edit.isDragging(`part:${section}`, key) ? "opacity-40" : ""} ${cls}`,
        }
      : { className: cls };

  const Title = ({
    s,
    className = "",
  }: {
    s: SpecSection;
    className?: string;
  }) => {
    const text = fill(s.title);
    if (!text && !(edit && edit.selected === s.key)) return null;
    const look: CSSProperties =
      style.titles === "bar"
        ? { color: accent, borderLeft: `4px solid ${accent}`, paddingLeft: 8 }
        : style.titles === "underline"
          ? {
              color: accent,
              borderBottom: `1.5px solid ${accent}`,
              paddingBottom: 2,
            }
          : { color: accent };
    const body = text || (
      <span className="font-normal italic text-gray-400">+ naslov</span>
    );
    const cls = `mb-2 font-semibold ${style.titles === "caps" ? "uppercase tracking-wider" : ""} ${className}`;
    if (!edit)
      return (
        <h2
          className={cls}
          style={{
            ...look,
            fontSize:
              style.titles === "caps" ? `${px * 0.9}px` : `${px * 1.05}px`,
          }}
        >
          {body}
        </h2>
      );
    return (
      <h2
        className={cls}
        style={{
          ...look,
          fontSize:
            style.titles === "caps" ? `${px * 0.9}px` : `${px * 1.05}px`,
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            edit.edit({ kind: "title", section: s.key });
          }}
          className="rounded-sm text-left hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#0072B2]"
        >
          {body}
        </button>
      </h2>
    );
  };

  const lineNodes = (s: SpecSection, lines: ResolvedLine[]) =>
    lines.map((l, i) => {
      if (l.kind === "logo") {
        const h = { small: 40, normal: 56, large: 76 }[l.size];
        if (!facility.logo && !edit) return null;
        return (
          <div
            key={`logo-${i}`}
            {...partProps(
              s.key,
              l.key,
              "tb",
              `mb-1.5 inline-block ${s.align === "center" ? "mx-auto block w-fit" : s.align === "right" ? "ml-auto block w-fit" : ""}`,
            )}
          >
            <DropMark side={edit?.dropSide(`part:${s.key}`, l.key) ?? null} />
            {facility.logo ? (
              <img
                src={facility.logo}
                alt={edit ? "Logo" : ""}
                style={{ height: h, maxWidth: h * 3.4 }}
                className="object-contain"
                draggable={false}
              />
            ) : (
              <span
                className="flex items-center justify-center rounded border border-dashed border-gray-300 px-3 text-xs text-gray-400"
                style={{ height: h }}
              >
                Logo (Podešavanja → Ustanova)
              </span>
            )}
          </div>
        );
      }
      if (l.kind !== "text") return null; // QR kodovi se crtaju u svom delu
      const Tag =
        s.key === "patient" && l.runs.some((r) => r.key === "name")
          ? "h1"
          : "p";
      return (
        <Tag
          key={i}
          className="font-normal leading-snug"
          style={{ marginBottom: 2 }}
        >
          {l.runs.map((r, j) => (
            <span key={r.key}>
              {j > 0 && (
                <span
                  style={{
                    color: onBand(s) ? "rgba(255,255,255,.7)" : "#9ca3af",
                  }}
                >
                  {" "}
                  ·{" "}
                </span>
              )}
              <span
                {...partProps(
                  s.key,
                  r.key,
                  "tblr",
                  `whitespace-pre-line ${r.key === "url" ? "break-all" : ""} ${r.bold ? "font-semibold" : ""} ${r.italic ? "italic" : ""} ${r.empty ? "italic opacity-50" : ""}`,
                )}
                style={{
                  fontSize: SIZE[r.size],
                  color: onBand(s)
                    ? "#fff"
                    : r.color === "accent"
                      ? accent
                      : r.color === "muted"
                        ? "#6b7280"
                        : "#111827",
                }}
              >
                <DropMark
                  side={edit?.dropSide(`part:${s.key}`, r.key) ?? null}
                />
                {r.text}
              </span>
            </span>
          ))}
        </Tag>
      );
    });

  // Neupisana polja (npr. PIB) se u uređivaču vide bledo samo u izabranom delu
  const linesOf = (s: SpecSection) =>
    resolveLines(s.key, partsFor(s), vars, {
      showEmpty: editing && edit?.selected === s.key,
    });

  // Tabele po stilu
  const th = (extra = ""): { className: string; style: CSSProperties } => {
    if (style.table === "striped")
      return {
        className: `px-2 py-1.5 font-semibold ${extra}`,
        style: { background: accent, color: "#fff" },
      };
    if (style.table === "soft")
      return {
        className: `px-2 py-1.5 font-semibold ${extra}`,
        style: { background: `${accent}1f`, color: accent },
      };
    if (style.table === "lines")
      return {
        className: `px-2 py-1.5 font-semibold ${extra}`,
        style: { color: accent, borderBottom: `2px solid ${accent}` },
      };
    return {
      className: `border border-gray-400 px-2 py-1 font-semibold ${extra}`,
      style: { background: `${accent}14`, color: accent },
    };
  };
  const td = (i: number, extra = "") => {
    if (style.table === "grid")
      return `border border-gray-400 px-2 py-1 ${extra}`;
    if (style.table === "striped")
      return `px-2 py-1.5 ${i % 2 === 1 ? "bg-gray-100" : ""} ${extra}`;
    return `border-b border-gray-200 px-2 py-1.5 ${extra}`;
  };

  const MoneyTable = ({
    s,
    rows,
    highlight,
  }: {
    s: SpecSection;
    rows: MoneyRow[];
    highlight?: string;
  }) => {
    const parts = partsFor(s);
    const cols = resolveColumns(s.key, parts, vars);
    const or = orWord(parts);
    const list = resolveRows(s.key, parts, rows, vars);
    // Zaglavlje: "RSD ili EUR" u jednoj ćeliji kad su valute jedna do druge (kao u PDF-u)
    const heads: Array<typeof cols> = [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]!;
      const next = cols[i + 1];
      if (or && c.key !== "label" && next && next.key !== "label") {
        heads.push([c, next]);
        i++;
      } else heads.push([c]);
    }
    const headCell = (x: (typeof cols)[number]) => (
      <span {...partProps(s.key, x.key, "lr", "inline-block")}>
        <DropMark side={edit?.dropSide(`part:${s.key}`, x.key) ?? null} />
        {x.label ||
          (x.key === "label" ? (
            edit?.selected === s.key ? (
              <span className="font-normal italic opacity-50">naziv</span>
            ) : (
              <span className="sr-only">Stavka</span>
            )
          ) : (
            ""
          ))}
      </span>
    );
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse" style={{ fontSize: px }}>
          <thead>
            <tr>
              {heads.map((group) => {
                const [c, next] = group;
                const h = th(c!.key === "label" ? "text-left" : "text-center");
                return (
                  <th
                    key={c!.key}
                    colSpan={group.length}
                    className={h.className}
                    style={{
                      ...h.style,
                      width:
                        c!.key === "label"
                          ? undefined
                          : `${22 * group.length}%`,
                    }}
                  >
                    {next ? (
                      <span className="flex items-center justify-around">
                        {headCell(c!)}
                        <span
                          {...partProps(
                            s.key,
                            "or",
                            "lr",
                            "inline-block font-normal opacity-70",
                          )}
                        >
                          {or}
                        </span>
                        {headCell(next)}
                      </span>
                    ) : (
                      headCell(c!)
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) => {
              const hl = r.key === highlight && style.total !== "plain";
              return (
                <tr
                  key={r.key ?? i}
                  className={r.bold ? "font-semibold" : ""}
                  style={hl ? { background: accent, color: "#fff" } : undefined}
                >
                  {cols.map((c) =>
                    c.key === "label" ? (
                      <td
                        key={c.key}
                        className={td(i)}
                        style={hl ? { background: accent } : undefined}
                      >
                        <span
                          {...partProps(
                            s.key,
                            r.key ?? "",
                            "tb",
                            "inline-block",
                          )}
                        >
                          <DropMark
                            side={
                              edit?.dropSide(`part:${s.key}`, r.key ?? "") ??
                              null
                            }
                          />
                          {r.label}
                        </span>
                      </td>
                    ) : (
                      <td
                        key={c.key}
                        className={td(
                          i,
                          "whitespace-nowrap text-center tabular-nums",
                        )}
                        style={hl ? { background: accent } : undefined}
                      >
                        {c.key === "rsd"
                          ? formatRSD(r.rsd).replace(" RSD", "")
                          : formatEUR(r.eur).replace(" €", "")}
                      </td>
                    ),
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const ItemsTable = ({
    s,
    items,
    total,
    grouped,
  }: {
    s: SpecSection;
    items: SpecDocItem[];
    total: number;
    grouped: boolean;
  }) => {
    const parts = partsFor(s);
    const cols = resolveColumns(s.key, parts, vars);
    const totalPart = itemsTotalPart(parts);
    const priceAt = cols.findIndex((c) => c.key === "price");
    const labelAt = priceAt > 0 ? priceAt - 1 : 0;
    const cell = (item: SpecDocItem, key: string, i: number) =>
      key === "name" ? (
        <td key={key} className={td(i)}>
          {item.formattedName}
          {item.priceList && (
            <span className="opacity-70" style={{ fontSize: px * 0.82 }}>
              {" "}
              = {item.priceList}
            </span>
          )}
        </td>
      ) : key === "qty" ? (
        <td
          key={key}
          className={td(i, "whitespace-nowrap text-center tabular-nums")}
        >
          {item.amountText ?? formatQty(item.amount)}
        </td>
      ) : (
        <td
          key={key}
          className={td(i, "whitespace-nowrap text-center tabular-nums")}
        >
          {formatRSD(item.price).replace(" RSD", "")}
        </td>
      );
    let n = 0;
    const row = (item: SpecDocItem) => {
      const i = n++;
      return <tr key={`r${i}`}>{cols.map((c) => cell(item, c.key, i))}</tr>;
    };
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse" style={{ fontSize: px }}>
          <thead>
            <tr>
              {cols.map((c) => {
                const h = th(
                  c.key === "name" ? "text-left" : "text-center w-[18%]",
                );
                return (
                  <th key={c.key} className={h.className} style={h.style}>
                    <span {...partProps(s.key, c.key, "lr", "inline-block")}>
                      <DropMark
                        side={edit?.dropSide(`part:${s.key}`, c.key) ?? null}
                      />
                      {c.label}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grouped
              ? groupItems(items).flatMap((g) => [
                  <tr key={`g-${g.group}`}>
                    <td
                      colSpan={cols.length}
                      className="bg-gray-100 px-2 py-1 font-semibold text-gray-600"
                      style={{ fontSize: px * 0.9 }}
                    >
                      {g.group}
                    </td>
                  </tr>,
                  ...g.items.map(row),
                ])
              : items.map(row)}
            {totalPart && (
              <tr className="font-semibold">
                {cols.map((c, i) => (
                  <td
                    key={c.key}
                    className={td(
                      0,
                      i === priceAt
                        ? "whitespace-nowrap text-center tabular-nums"
                        : i === labelAt
                          ? "text-center"
                          : "",
                    )}
                  >
                    {i === priceAt ? (
                      formatRSD(total).replace(" RSD", "")
                    ) : i === labelAt ? (
                      <span {...partProps(s.key, "total", "", "inline-block")}>
                        {fillTitle(totalPart.text, vars)}
                      </span>
                    ) : null}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  // QR kod za plaćanje (NBS IPS). Na stranici za pregled je već u delu "Plati", pa se ovde ne prikazuje.
  // Bez ispravnog računa ili iznosa nema koda; u uređivaču šablona tada stoji napomena.
  const ips = paymentQrOf(doc, facility, { ...DEFAULT_QR, ...t.qr }, m.period);
  const QrBlock = ({ s }: { s: SpecSection }) => {
    if (publicView) return null;
    if (!ips.ok && !edit) return null;
    const lines = linesOf(s);
    const codeAt = lines.findIndex((l) => l.kind === "code");
    const code = lines[codeAt];
    const size =
      code && code.kind !== "text"
        ? { small: 76, normal: 100, large: 132 }[code.size]
        : 100;
    const codeNode = code && code.kind === "code" && (
      <div key="code" {...partProps(s.key, code.key, "tb", "inline-block")}>
        <DropMark side={edit?.dropSide(`part:${s.key}`, code.key) ?? null} />
        {ips.ok ? (
          <QrCode value={ips.text} size={size} label="QR kod za plaćanje" />
        ) : (
          <div className="rounded border border-dashed border-amber-400 p-2 text-xs text-amber-700" style={{ width: size * 1.6 }}>
            QR kod za plaćanje: {ips.reason}
          </div>
        )}
      </div>
    );
    const text = lines.filter((l) => l.kind === "text");
    // Kod prvi ili poslednji: levo ili desno od teksta; inače jedno ispod drugog
    const side =
      codeAt === 0 ? "left" : codeAt === lines.length - 1 ? "right" : null;
    return (
      <div className={ALIGN[s.align]}>
        <Title s={s} />
        {side && text.length ? (
          <div
            className={`flex items-start gap-3 ${side === "right" ? "flex-row-reverse" : ""} ${s.align === "right" && side === "right" ? "" : ""}`}
          >
            {codeNode}
            <div className="min-w-0 flex-1" style={{ fontSize: px * 0.9 }}>
              {lineNodes(s, text)}
            </div>
          </div>
        ) : (
          <div style={{ fontSize: px * 0.9 }}>
            {lines.map((l, i) =>
              l.kind === "code" ? (
                codeNode
              ) : (
                <div key={i}>{lineNodes(s, [l])}</div>
              ),
            )}
          </div>
        )}
      </div>
    );
  };

  const Signatures = ({ s }: { s: SpecSection }) => {
    const sigs = partsFor(s).filter(
      (p) => p.enabled && partGroupOf(s.key, p.key) === "signature",
    );
    if (!sigs.length) return null;
    return (
      <div className="flex gap-8 pt-6">
        {sigs.map((p) => {
          const [label, ...names] = fill(p.text).split("\n");
          return (
            <div key={p.key} {...partProps(s.key, p.key, "lr", "flex-1")}>
              <DropMark side={edit?.dropSide(`part:${s.key}`, p.key) ?? null} />
              <div
                className="mb-1 border-t border-gray-500 pt-1"
                style={{ fontSize: px * 0.85, color: "#555" }}
              >
                {label}
              </div>
              {names
                .filter((x) => x.trim())
                .map((x, i) => (
                  <div key={i} style={{ fontSize: px * 0.85 }}>
                    {x.trim()}
                  </div>
                ))}
            </div>
          );
        })}
      </div>
    );
  };

  const callout = () => (
    <div
      className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 rounded-md px-4 py-3 text-white"
      style={{ background: accent }}
    >
      <span
        className="font-semibold uppercase tracking-wider"
        style={{ fontSize: px * 0.9 }}
      >
        Za uplatu
      </span>
      <span className="font-bold tabular-nums" style={{ fontSize: px * 1.5 }}>
        {vars.totalRSD}{" "}
        <span className="font-normal opacity-80" style={{ fontSize: px }}>
          ili {vars.totalEUR}
        </span>
      </span>
    </div>
  );

  const block = (s: SpecSection): ReactNode => {
    if (isCustomKey(s.key)) {
      if (s.kind === "space")
        return edit ? (
          <div className="flex h-8 items-center justify-center rounded border border-dashed border-gray-300 text-xs text-gray-400">
            prazan prostor
          </div>
        ) : (
          <div className="h-4" />
        );
      if (s.kind === "line")
        return (
          <hr className="my-1 border-t-2" style={{ borderColor: accent }} />
        );
      const title = fill(s.title);
      const text = fill(s.text ?? "");
      if (!title && !text && !edit) return null;
      const body = (
        <div
          className={ALIGN[s.align]}
          style={
            s.boxed
              ? {
                  border: `1px solid ${accent}`,
                  background: `${accent}0f`,
                  borderRadius: 6,
                  padding: "8px 10px",
                }
              : undefined
          }
        >
          {title && (
            <h2
              className="mb-1 font-semibold"
              style={{ color: accent, fontSize: px * 1.05 }}
            >
              {title}
            </h2>
          )}
          {text ? (
            <p className="whitespace-pre-line" style={{ fontSize: px * 0.92 }}>
              {text}
            </p>
          ) : (
            edit && (
              <p className="italic text-gray-400">Kliknite da upišete tekst</p>
            )
          )}
        </div>
      );
      return edit ? (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            edit.edit({ kind: "custom", section: s.key });
          }}
          onKeyDown={(e) =>
            e.key === "Enter" && edit.edit({ kind: "custom", section: s.key })
          }
          className="cursor-pointer rounded-sm hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#0072B2]"
        >
          {body}
        </div>
      ) : (
        body
      );
    }
    const key = s.key as SectionKey;
    switch (key) {
      case "header": {
        const look: CSSProperties =
          style.header === "band"
            ? {
                background: accent,
                color: "#fff",
                padding: "14px 16px",
                borderRadius: 4,
              }
            : style.header === "card"
              ? {
                  background: `${accent}12`,
                  border: `1px solid ${accent}33`,
                  padding: "12px 14px",
                  borderRadius: 8,
                }
              : style.header === "line"
                ? { borderBottom: `2px solid ${accent}`, paddingBottom: 8 }
                : {};
        return (
          <div className={ALIGN[s.align]} style={look}>
            {lineNodes(s, linesOf(s))}
          </div>
        );
      }
      case "docInfo":
        return (
          <div className={ALIGN[s.align]}>
            {(fill(s.title) || edit) && (
              <p
                className="font-bold"
                style={{ color: accent, fontSize: px * 1.35 }}
              >
                {edit ? (
                  <button
                    type="button"
                    onClick={(e) => (
                      e.stopPropagation(),
                      edit.edit({ kind: "title", section: s.key })
                    )}
                    className="rounded-sm hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#0072B2]"
                  >
                    {fill(s.title) || (
                      <span className="font-normal italic text-gray-400">
                        + naslov
                      </span>
                    )}
                  </button>
                ) : (
                  fill(s.title)
                )}
              </p>
            )}
            {lineNodes(s, linesOf(s))}
          </div>
        );
      case "patient":
        return (
          <div className={ALIGN[s.align]}>
            {fill(s.title) && (
              <p
                className="font-semibold uppercase tracking-wider"
                style={{ color: accent, fontSize: px * 0.9 }}
              >
                {fill(s.title)}
              </p>
            )}
            {lineNodes(s, linesOf(s))}
          </div>
        );
      case "lodging":
        return m.extraRows.length > 0 ? (
          <div>
            <Title s={s} />
            <MoneyTable s={s} rows={m.extraRows} />
          </div>
        ) : null;
      case "physio":
        return m.physioItems.length > 0 ? (
          <div>
            <Title s={s} />
            <ItemsTable
              s={s}
              items={m.physioItems}
              total={m.physioRSD}
              grouped={false}
            />
          </div>
        ) : null;
      case "items":
        return (
          <div>
            <Title s={s} />
            <ItemsTable
              s={s}
              items={m.costItems}
              total={m.costsRSD}
              grouped={t.groupItems}
            />
          </div>
        );
      case "totals":
        return (
          <div>
            <Title s={s} />
            <MoneyTable
              s={s}
              rows={[...m.finalRows, m.grandTotal]}
              highlight={style.total === "highlight" ? "grand" : undefined}
            />
            {style.total === "callout" && callout()}
          </div>
        );
      case "note":
        return vars.note || edit ? (
          <div className={ALIGN[s.align]}>
            <Title s={s} />
            <div style={{ fontSize: px * 0.92 }}>
              {lineNodes(s, linesOf(s))}
            </div>
          </div>
        ) : null;
      case "payment": {
        const lines = linesOf(s);
        return lines.length ? (
          <div className={ALIGN[s.align]}>
            <Title s={s} />
            {lineNodes(s, lines)}
          </div>
        ) : null;
      }
      case "qr":
        return QrBlock({ s });
      case "signatures":
        return publicView ? null : <Signatures s={s} />;
    }
  };

  // Deo bez sadržaja zadržava mesto u rasporedu (ostali ostaju gde su u šablonu)
  const blocks = t.sections
    .filter((s) => s.enabled)
    .map((s) => ({ s, width: s.width ?? "full", node: block(s) }))
    .map((b) => ({
      ...b,
      empty: b.node === null || b.node === false || b.node === undefined,
    }));

  return (
    <div
      className="relative bg-white text-gray-900"
      style={{ fontSize: px, lineHeight: 1.35 }}
    >
      {style.stripe && (
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-2"
          style={{ background: accent }}
        />
      )}
      <div className="space-y-4 px-5 py-7 sm:px-12 sm:py-10">
        {columnRows(blocks)
          .map((row) =>
            row.map((col) => ({
              head: col[0]!,
              items: col.filter((b) => !b.empty),
            })),
          )
          .filter((row) => row.some((col) => col.items.length > 0))
          .map((row, r) => (
            <div
              key={r}
              className={`grid gap-x-6 gap-y-4 ${publicView ? "grid-cols-1 sm:grid-cols-6" : "grid-cols-6"}`}
            >
              {row.map(({ head, items: col }) => {
                const width = head.s.width ?? "full";
                const span = publicView
                  ? `${col.length ? "" : "hidden sm:block"} col-span-1 ${SPAN_SM[width]}`
                  : SPAN[width];
                // Kolona: više delova jedan ispod drugog (npr. uplata ispod napomene)
                return (
                  <div key={head.s.key} className={`min-w-0 space-y-4 ${span}`}>
                    {col.map(({ s, node }) => {
                      if (!edit)
                        return (
                          <section key={s.key} className="min-w-0">
                            {node}
                          </section>
                        );
                      const selected = edit.selected === s.key;
                      return (
                        <section
                          key={s.key}
                          {...edit.bind("block", s.key, "tblr")}
                          onClick={(e) => {
                            e.stopPropagation();
                            edit.select(selected ? null : s.key);
                          }}
                          className={`relative min-w-0 cursor-grab rounded-md p-1.5 transition ${selected ? "ring-2 ring-[#0072B2]" : "hover:ring-1 hover:ring-[#0072B2]/50"} ${edit.isDragging("block", s.key) ? "opacity-40" : ""}`}
                        >
                          <DropMark side={edit.dropSide("block", s.key)} />
                          {selected && edit.toolbar(s)}
                          {node}
                        </section>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
}
