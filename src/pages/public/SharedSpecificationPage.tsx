import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { LuCheck, LuCopy, LuDownload, LuImageDown, LuLink2Off, LuShare2, LuWallet } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import QrCode from "@shared/ui/QrCode";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { getErrorMessage, notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { qrPng } from "@shared/lib/qrImage";
import { DEFAULT_FACILITY, useFacility } from "@entities/facility/facility";
import { DEFAULT_QR, DEFAULT_SPEC_TEMPLATE, fillTitle, isSectionOn } from "@entities/spec-template/specTemplate";
import { fetchSharedSpec } from "@features/specification/lib/share";
import { fillVarsOf, paymentQrOf, specModel } from "@features/specification/lib/specDocument";
import { normalizeAccount } from "@features/specification/lib/ipsQr";
import SpecDocumentView from "@features/specification/ui/SpecDocumentView";

// Javni pregled specifikacije (QR kod sa PDF-a / link iz mejla), bez prijave — vidi ga svako ko
// ima kod ili link. Isti izgled kao PDF, prilagođen telefonu. Dugme "Plati" (ako ga je uprava
// uključila) otvara podatke za uplatu i NBS IPS QR kod za aplikaciju banke.
export default function SharedSpecificationPage() {
  const { token = "" } = useParams();
  const { facility: liveFacility } = useFacility();
  const [downloading, setDownloading] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const payRef = useRef<HTMLElement>(null);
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
  // Dugme "Plati" samo kad je uključeno i nalog može da se napravi (ispravan račun, iznos > 0)
  const pay = qr.pay ? paymentQrOf(doc, facility, qr, m.period) : null;
  const canPay = !!pay?.ok;
  const purpose = fillTitle(qr.purpose, vars).slice(0, 35).trim();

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

  const saveCode = () => {
    if (!pay?.ok) return;
    const url = qrPng(pay.text, { caption: "NBS IPS QR" });
    if (!url) return notify.error("Slika koda nije napravljena.");
    const a = Object.assign(document.createElement("a"), { href: url, download: `uplata-${doc.patientName.replace(/[^\p{L}\d]+/gu, "-")}.png` });
    a.click();
  };

  const shareText = [`Uplata: ${vars.totalRSD}`, `Primalac: ${[facility.name, facility.city].filter(Boolean).join(", ")}`, `Račun: ${facility.bankAccount}`, `Šifra plaćanja: ${qr.paymentCode}`, purpose && `Svrha: ${purpose}`].filter(Boolean).join("\n");
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Shell>
      {/* Iznos i radnje: uvek na vrhu */}
      <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-theme-sm dark:bg-gray-900 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gray-500 dark:text-gray-400">Za uplatu · {m.period}</p>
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

      {canPay && payOpen && pay?.ok && (
        <section ref={payRef} id="placanje" aria-labelledby="pay-title" className="mb-4 scroll-mt-4 rounded-2xl bg-white p-5 shadow-theme-sm dark:bg-gray-900">
          <h2 id="pay-title" className="text-xl font-semibold text-gray-900 dark:text-white">
            Plaćanje
          </h2>
          <ol className="mt-3 space-y-2 text-base text-gray-700 dark:text-gray-300">
            <li className="flex gap-3">
              <Step n={1} /> Otvorite aplikaciju svoje banke i izaberite „Plati QR kodom” (IPS).
            </li>
            <li className="flex gap-3">
              <Step n={2} /> Skenirajte kod ispod. Na telefonu: sačuvajte kod u galeriju, pa ga u aplikaciji banke izaberite iz galerije.
            </li>
            <li className="flex gap-3">
              <Step n={3} /> Proverite iznos i potvrdite plaćanje.
            </li>
          </ol>

          <div className="mt-5 flex flex-wrap items-start gap-6">
            <div className="text-center">
              <QrCode value={pay.text} size={200} label="NBS IPS QR kod za plaćanje" className="rounded-lg ring-1 ring-gray-200" />
              <p className="mt-1 text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-300">NBS IPS QR</p>
              <Button className="mt-3 w-full" variant="outline" startIcon={<LuImageDown className="h-5 w-5" />} onClick={saveCode}>
                Sačuvaj kod u galeriju
              </Button>
            </div>
            <div className="min-w-[240px] flex-1">
              <p className="mb-1 text-sm text-gray-500 dark:text-gray-400">Ili prepišite podatke u nalog za uplatu:</p>
              <dl className="divide-y divide-gray-100 text-base dark:divide-gray-800">
                <PayRow label="Primalac" value={[facility.name, facility.city].filter(Boolean).join(", ")} />
                <PayRow label="Račun" value={facility.bankAccount} copy={normalizeAccount(facility.bankAccount) ?? facility.bankAccount} />
                <PayRow label="Iznos" value={vars.totalRSD ?? ""} copy={(Number(doc.totalRSD) || 0).toFixed(2).replace(".", ",")} />
                <PayRow label="Šifra plaćanja" value={qr.paymentCode} />
                {purpose && <PayRow label="Svrha" value={purpose} copy />}
              </dl>
              {canShare && (
                <Button
                  className="mt-3"
                  variant="ghost"
                  startIcon={<LuShare2 className="h-5 w-5" />}
                  onClick={() => void navigator.share({ title: `Uplata — ${doc.patientName}`, text: shareText }).catch(() => undefined)}
                >
                  Pošalji podatke za uplatu
                </Button>
              )}
            </div>
          </div>
        </section>
      )}

      <article className="overflow-hidden rounded-2xl bg-white shadow-theme-sm">
        <SpecDocumentView doc={doc} template={t} facility={facility} publicView />
      </article>
      <p className="mt-3 text-center text-sm text-gray-500">Link važi do {formatDay(data.expiresAt)}</p>
    </Shell>
  );
}

function Step({ n }: { n: number }) {
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0072B2]/10 text-sm font-semibold text-[#005A8C] dark:text-[#8CCBF2]">{n}</span>;
}

function PayRow({ label, value, copy }: { label: string; value: string; copy?: string | boolean }) {
  const [done, setDone] = useState(false);
  const text = typeof copy === "string" ? copy : value;
  return (
    <div className="flex items-center gap-3 py-2">
      <dt className="w-28 shrink-0 text-sm text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="min-w-0 flex-1 break-words font-medium tabular-nums text-gray-900 dark:text-white">{value}</dd>
      {copy && (
        <button
          type="button"
          aria-label={`Kopiraj: ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setDone(true);
              window.setTimeout(() => setDone(false), 1500);
            } catch {
              notify.error("Kopiranje nije uspelo.");
            }
          }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
        >
          {done ? <LuCheck className="h-5 w-5 text-success-600" /> : <LuCopy className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-gray-100 px-3 py-6 dark:bg-gray-950 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-3xl">{children}</div>
    </main>
  );
}
