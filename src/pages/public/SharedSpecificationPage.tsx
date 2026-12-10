import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LuCircleCheck, LuClock, LuDownload, LuLink2Off, LuWallet, LuX } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { getErrorMessage, notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { DEFAULT_FACILITY, useFacility } from "@entities/facility/facility";
import { DEFAULT_QR, DEFAULT_SPEC_TEMPLATE, fillTitle, isSectionOn } from "@entities/spec-template/specTemplate";
import { fetchSharePayment, fetchSharedSpec, startCheckout, type PaymentSummary } from "@features/specification/lib/share";
import { accountLine, fillVarsOf, paymentQrOf, specModel, todayLabel } from "@features/specification/lib/specDocument";
import { normalizeAccount } from "@features/specification/lib/ipsQr";
import SpecDocumentView from "@features/specification/ui/SpecDocumentView";
import PaymentPanel from "./PaymentPanel";

// Javni pregled specifikacije (QR kod sa PDF-a / link iz mejla), bez prijave — vidi ga svako ko
// ima kod ili link. Isti izgled kao PDF, prilagođen telefonu. Dugme "Plati" (ako ga je uprava
// uključila): karticom preko provajdera (kad je podešen) ili uplata sa računa.
export default function SharedSpecificationPage() {
  const { token = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const { facility: liveFacility } = useFacility();
  const [downloading, setDownloading] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [returning, setReturning] = useState<"uspeh" | "otkazano" | null>(() => {
    const v = params.get("placanje");
    return v === "uspeh" || v === "otkazano" ? v : null;
  });
  const payRef = useRef<HTMLElement>(null);
  const { data, isLoading, error } = useQuery({ queryKey: ["shared-spec", token], queryFn: () => fetchSharedSpec(token), retry: false });
  const [payment, setPayment] = useState<PaymentSummary | null>(null);
  const status = payment ?? data?.payment ?? null;

  // Stranica sa ličnim podacima: ne indeksira se i adresa se ne šalje drugim sajtovima
  useEffect(() => {
    const metas = [
      Object.assign(document.createElement("meta"), { name: "robots", content: "noindex, nofollow" }),
      Object.assign(document.createElement("meta"), { name: "referrer", content: "no-referrer" }),
    ];
    metas.forEach((m) => document.head.appendChild(m));
    return () => metas.forEach((m) => m.remove());
  }, []);

  // Povratak sa plaćanja karticom: oznaka iz adrese se uklanja, a potvrda banke se čeka (do ~1 min)
  useEffect(() => {
    if (!params.get("placanje")) return;
    const next = new URLSearchParams(params);
    next.delete("placanje");
    setParams(next, { replace: true });
  }, [params, setParams]);
  useEffect(() => {
    if (returning !== "uspeh") return;
    let tries = 0;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const p = await fetchSharePayment(token);
        setPayment(p);
        if (p.status === "paid") {
          setReturning(null);
          void qc.invalidateQueries({ queryKey: ["shared-spec", token] });
          return;
        }
      } catch {
        /* sledeći pokušaj */
      }
      if (++tries < 24) window.setTimeout(() => void tick(), 2500);
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [returning, token, qc]);

  useEffect(() => {
    if (payOpen) payRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [payOpen]);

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
  const qr = { ...DEFAULT_QR, ...t.qr };
  const m = specModel(doc);
  const vars = fillVarsOf(doc, m.period, facility);
  // "Plati" samo kad je uključeno, nije već plaćeno i uplata može da se napravi (ispravan račun, iznos > 0)
  const ips = qr.pay ? paymentQrOf(doc, facility, qr, m.period) : null;
  const paid = status?.status === "paid";
  const canPay = !!ips?.ok && !paid;
  const card = qr.pay && !paid ? (data.cardPayments ?? null) : null;

  const download = async () => {
    setDownloading(true);
    try {
      const { generateSpecificationPDF } = await import("@features/specification/lib/generateSpecificationPDF");
      await generateSpecificationPDF({ ...doc, facility, mode: "download", shareUrl: isSectionOn(t, "qr") ? window.location.href.split("?")[0] : undefined });
    } catch (err) {
      notify.error(err, "PDF nije napravljen.");
    } finally {
      setDownloading(false);
    }
  };

  const payCard = async () => {
    setCardBusy(true);
    try {
      window.location.assign(await startCheckout(token));
    } catch (err) {
      notify.error(err, "Plaćanje karticom trenutno nije dostupno. Platite uplatom na račun.");
      setCardBusy(false);
    }
  };

  return (
    <Shell>
      {/* Iznos, status i radnje: uvek na vrhu */}
      <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-theme-sm dark:bg-gray-900 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {paid ? "Plaćeno" : "Za uplatu"} · {m.period}
          </p>
          <p className="whitespace-nowrap text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{vars.totalRSD}</p>
          <p className="text-sm tabular-nums text-gray-500 dark:text-gray-400">ili {vars.totalEUR}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {canPay && (
            <Button className="min-w-[120px] text-base" startIcon={<LuWallet className="h-5 w-5" />} onClick={() => setPayOpen(true)} aria-expanded={payOpen} aria-controls="placanje">
              Plati
            </Button>
          )}
          <Button variant="outline" startIcon={<LuDownload className="h-5 w-5" />} loading={downloading} onClick={() => void download()}>
            PDF
          </Button>
        </div>
      </div>

      {paid && (
        <p role="status" className="mb-4 flex items-center gap-3 rounded-2xl bg-success-50 p-4 text-base font-medium text-success-800 dark:bg-success-500/15 dark:text-success-300">
          <LuCircleCheck className="h-6 w-6 shrink-0" />
          {`Plaćeno${status?.paidAt ? ` ${todayLabel(new Date(status.paidAt))}` : "."} Hvala!`}
        </p>
      )}
      {!paid && returning === "uspeh" && (
        <p role="status" className="mb-4 flex items-center gap-3 rounded-2xl bg-[#0072B2]/10 p-4 text-base text-[#005A8C] dark:text-[#8CCBF2]">
          <LuClock className="h-6 w-6 shrink-0" />
          Hvala! Čekamo potvrdu banke — ovo može potrajati minut. Ne morate ponovo da plaćate.
        </p>
      )}
      {!paid && returning === "otkazano" && (
        <p role="status" className="mb-4 flex items-center gap-3 rounded-2xl bg-gray-50 p-4 text-base text-gray-700 dark:bg-white/5 dark:text-gray-300">
          <LuX className="h-6 w-6 shrink-0" />
          Plaćanje je prekinuto i ništa nije naplaćeno. Možete pokušati ponovo.
        </p>
      )}

      {canPay && payOpen && ips?.ok && (
        <section ref={payRef} id="placanje" aria-labelledby="pay-title" className="mb-4 scroll-mt-4 rounded-2xl bg-white p-5 shadow-theme-sm dark:bg-gray-900">
          <h2 id="pay-title" className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
            Plaćanje
          </h2>
          <PaymentPanel
            card={card}
            cardBusy={cardBusy}
            onCard={() => void payCard()}
            data={{
              ipsText: ips.text,
              recipient: [facility.name, facility.city].filter(Boolean).join(", "),
              account: accountLine(facility),
              accountDigits: normalizeAccount(facility.bankAccount) ?? facility.bankAccount,
              amountLabel: vars.totalRSD ?? "",
              amountPlain: (Number(doc.totalRSD) || 0).toFixed(2).replace(".", ","),
              code: qr.paymentCode,
              purpose: fillTitle(qr.purpose, vars).slice(0, 35).trim(),
              fileName: `uplata-${doc.patientName.replace(/[^\p{L}\d]+/gu, "-")}.png`,
            }}
          />
        </section>
      )}

      <article className="overflow-hidden rounded-2xl bg-white shadow-theme-sm">
        <SpecDocumentView doc={doc} template={t} facility={facility} publicView />
      </article>
      <p className="mt-3 text-center text-sm text-gray-500">Link važi do {formatDay(data.expiresAt)}</p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-gray-100 px-3 py-6 dark:bg-gray-950 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-3xl">{children}</div>
    </main>
  );
}
