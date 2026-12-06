import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { LuCheck, LuCopy, LuDownload, LuLink2Off } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import QrCode from "@shared/ui/QrCode";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import { getErrorMessage, notify } from "@shared/lib/notify";
import { formatDay } from "@shared/lib/calendarDay";
import { formatRSD } from "@shared/lib/format";
import { DEFAULT_FACILITY, useFacility } from "@entities/facility/facility";
import { DEFAULT_QR, DEFAULT_SPEC_TEMPLATE, fillTitle, isSectionOn } from "@entities/spec-template/specTemplate";
import { fetchSharedSpec } from "@features/specification/lib/share";
import { fillVarsOf, paymentQrOf, specModel } from "@features/specification/lib/specDocument";
import { normalizeAccount } from "@features/specification/lib/ipsQr";
import SpecDocumentView from "@features/specification/ui/SpecDocumentView";

// Javni pregled specifikacije (QR kod u PDF-u / link iz mejla), bez prijave.
// Isti izgled kao PDF (šablon iz snimka), prilagođen telefonu; ispod su podaci za plaćanje
// sa dugmadima za kopiranje i NBS IPS QR kodom.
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
  const qr = { ...DEFAULT_QR, ...t.qr };
  const m = specModel(doc);
  const pay = qr.mode !== "link" ? paymentQrOf(doc, facility, qr, m.period) : null;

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

  return (
    <Shell>
      <article className="overflow-hidden rounded-2xl bg-white shadow-theme-sm">
        <SpecDocumentView doc={doc} template={t} facility={facility} publicView />
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4">
          <p className="text-sm text-gray-500">Link važi do {formatDay(data.expiresAt)}</p>
          <Button size="sm" startIcon={<LuDownload className="h-4 w-4" />} loading={downloading} onClick={() => void download()}>
            Preuzmi PDF
          </Button>
        </footer>
      </article>

      {pay?.ok && (
        <section aria-labelledby="pay-title" className="mt-6 rounded-2xl bg-white p-5 shadow-theme-sm dark:bg-gray-900">
          <h2 id="pay-title" className="text-lg font-semibold text-gray-900 dark:text-white">
            Plaćanje
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Skenirajte kod u aplikaciji svoje banke („Plati QR kodom”) ili prepišite podatke u nalog za uplatu.</p>
          <div className="mt-4 flex flex-wrap items-start gap-6">
            <div className="text-center">
              <QrCode value={pay.text} size={168} label="NBS IPS QR kod za plaćanje" className="rounded-lg ring-1 ring-gray-200" />
              <p className="mt-1 text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-300">NBS IPS QR</p>
            </div>
            <dl className="min-w-[240px] flex-1 divide-y divide-gray-100 text-sm dark:divide-gray-800">
              <PayRow label="Primalac" value={[facility.name, facility.city].filter(Boolean).join(", ")} />
              <PayRow label="Račun primaoca" value={facility.bankAccount} copy={normalizeAccount(facility.bankAccount) ?? facility.bankAccount} />
              <PayRow label="Iznos" value={formatRSD(doc.totalRSD)} copy={(Number(doc.totalRSD) || 0).toFixed(2).replace(".", ",")} />
              <PayRow label="Šifra plaćanja" value={qr.paymentCode} />
              <PayRow label="Svrha" value={fillTitle(qr.purpose, fillVarsOf(doc, m.period, facility)).slice(0, 35)} copy />
            </dl>
          </div>
        </section>
      )}
    </Shell>
  );
}

function PayRow({ label, value, copy }: { label: string; value: string; copy?: string | boolean }) {
  const [done, setDone] = useState(false);
  const text = typeof copy === "string" ? copy : value;
  return (
    <div className="flex items-center gap-3 py-2">
      <dt className="w-32 shrink-0 text-gray-500 dark:text-gray-400">{label}</dt>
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
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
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
