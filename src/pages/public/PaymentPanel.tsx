import { useState } from "react";
import { LuCheck, LuClipboardCopy, LuCopy, LuCreditCard, LuImageDown, LuInfo, LuLandmark, LuShare2 } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import QrCode from "@shared/ui/QrCode";
import { notify } from "@shared/lib/notify";
import { qrPng } from "@shared/lib/qrImage";

// Plaćanje sa stranice za pregled, kao kod većih servisa:
//  1. "Plati karticom" (kad je podešen provajder) — plaćanje na istom telefonu, na stranici banke;
//  2. uplata sa računa, prilagođena uređaju:
//     - telefon: bez skeniranja — "Kopiraj podatke za uplatu" ili kod sačuvan u galeriju
//       (aplikacija banke: "Plati QR kodom" → slika iz galerije);
//     - računar: kod se skenira aplikacijom banke na telefonu.
// NBS IPS QR čita samo aplikacija banke; kamera telefona za njega javlja da nema podataka.

export interface PaymentData {
  /** Sadržaj NBS IPS QR koda */
  ipsText: string;
  recipient: string;
  account: string;
  /** Račun za kopiranje (18 cifara) */
  accountDigits: string;
  amountLabel: string;
  /** Iznos za kopiranje (npr. 112320,00) */
  amountPlain: string;
  code: string;
  purpose: string;
  /** Ime fajla slike koda */
  fileName: string;
}

/** Telefon ili tablet (dodir kao glavni način rada) */
const isPhone = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

export default function PaymentPanel({ data, card, onCard, cardBusy }: { data: PaymentData; card: string | null; onCard: () => void; cardBusy: boolean }) {
  const phone = isPhone();
  const [copiedAll, setCopiedAll] = useState(false);

  const allText = [`Primalac: ${data.recipient}`, `Račun: ${data.account}`, `Iznos: ${data.amountLabel}`, `Šifra plaćanja: ${data.code}`, data.purpose && `Svrha: ${data.purpose}`].filter(Boolean).join("\n");

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(allText);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      notify.error("Kopiranje nije uspelo. Prepišite podatke ispod.");
    }
  };
  const saveCode = () => {
    const url = qrPng(data.ipsText, { caption: "NBS IPS QR" });
    if (!url) return notify.error("Slika koda nije napravljena.");
    Object.assign(document.createElement("a"), { href: url, download: data.fileName }).click();
    notify.success("Kod je sačuvan. U aplikaciji banke izaberite „Plati QR kodom”, pa sliku iz galerije.");
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="space-y-4">
      {card && (
        <div className="rounded-2xl border-2 border-[#0072B2]/30 bg-[#0072B2]/5 p-4">
          <p className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white">
            <LuCreditCard className="h-5 w-5 text-[#0072B2]" /> Najbrže: platite {card}
          </p>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Na sigurnoj stranici banke. Podaci kartice ne prolaze kroz dom.</p>
          <Button className="mt-3 w-full text-base" loading={cardBusy} onClick={onCard} startIcon={<LuCreditCard className="h-5 w-5" />}>
            Plati {data.amountLabel}
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 p-4 dark:border-gray-800">
        <p className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white">
          <LuLandmark className="h-5 w-5 text-gray-500" /> {card ? "Ili uplata sa računa" : "Uplata sa računa"}
        </p>

        {phone ? (
          <>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Na ovom telefonu, bez skeniranja:</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button className="w-full text-base" onClick={() => void copyAll()} startIcon={copiedAll ? <LuCheck className="h-5 w-5" /> : <LuClipboardCopy className="h-5 w-5" />}>
                {copiedAll ? "Kopirano" : "Kopiraj podatke za uplatu"}
              </Button>
              <Button className="w-full text-base" variant="outline" onClick={saveCode} startIcon={<LuImageDown className="h-5 w-5" />}>
                Sačuvaj kod za aplikaciju banke
              </Button>
            </div>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
              <li>Otvorite aplikaciju svoje banke → novo plaćanje.</li>
              <li>Nalepite ili prepišite podatke — ili izaberite „Plati QR kodom” pa sačuvanu sliku iz galerije.</li>
              <li>Proverite iznos i potvrdite.</li>
            </ol>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-start gap-5">
            <div className="text-center">
              <QrCode value={data.ipsText} size={190} label="NBS IPS QR kod za plaćanje" className="rounded-lg ring-1 ring-gray-200" />
              <p className="mt-1 text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-300">NBS IPS QR</p>
            </div>
            <ol className="min-w-[220px] flex-1 list-decimal space-y-1.5 pl-5 text-base text-gray-700 dark:text-gray-300">
              <li>Na telefonu otvorite aplikaciju svoje banke.</li>
              <li>Izaberite „Plati QR kodom” (IPS skeniraj).</li>
              <li>Skenirajte ovaj kod, proverite iznos i potvrdite.</li>
            </ol>
          </div>
        )}

        <p className="mt-3 flex gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-400">
          <LuInfo className="mt-0.5 h-4 w-4 shrink-0" />
          Kod čita samo aplikacija banke. Obična kamera telefona za njega javlja da nema podataka — to je u redu.
        </p>

        <dl className="mt-3 divide-y divide-gray-100 text-base dark:divide-gray-800">
          <PayRow label="Primalac" value={data.recipient} />
          <PayRow label="Račun" value={data.account} copy={data.accountDigits} />
          <PayRow label="Iznos" value={data.amountLabel} copy={data.amountPlain} />
          <PayRow label="Šifra plaćanja" value={data.code} />
          {data.purpose && <PayRow label="Svrha" value={data.purpose} copy />}
        </dl>
        {canShare && (
          <Button className="mt-2" variant="ghost" startIcon={<LuShare2 className="h-5 w-5" />} onClick={() => void navigator.share({ title: "Podaci za uplatu", text: allText }).catch(() => undefined)}>
            Pošalji podatke nekom drugom
          </Button>
        )}
      </div>
    </div>
  );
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
