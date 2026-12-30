import { useState, type ReactNode } from "react";
import { LuAccessibility, LuActivity, LuHandshake, LuShirt, LuSparkles } from "react-icons/lu";
import { isManager } from "@app/paths";
import { useAuth } from "@app/providers/AuthContext";
import { formatDay } from "@shared/lib/calendarDay";
import { formatEUR } from "@shared/lib/format";
import { formatRSD } from "@shared/lib/format";
import { STATUS_LABEL, isRunning, providerLabel, recurringText, usePatientFacts, type FactEntry } from "@features/supplies/model";
import StopSupplyDialog, { type StopTarget } from "@features/supplies/ui/StopSupplyDialog";
import { useNurseEntries, type NurseEntry } from "@features/nurse-entries/model";
import { withoutExtraTag } from "@features/physio/name";

/** Uloge koje vide unose osoblja (urađene fizikalne terapije) */
const ENTRY_ROLES = ["admin", "main-nurse", "nurse", "doctor", "physiotherapist", "caregiver"];

// "Osnovno" na kartonu korisnika (samo pregled; dodaje se preko trake "Dodaj za korisnika"): pokretljivost i samostalnost (socijalni karton), cena smeštaja
// iz ugovora (uprava i socijalni radnik), usluge perionice, higijenski paketi i dodatne fizikalne
// terapije. Mesečne usluge koje traju uprava ovde i obustavlja.
export default function PatientFacts({ patientId }: { patientId: string; patientName?: string }) {
  const { data } = usePatientFacts(patientId);
  const { user } = useAuth();
  // Fizikalna terapija: urađene (redovne i vanredne) — poslednjih nekoliko, uz dodeljene dodatne
  const seesEntries = ENTRY_ROLES.includes(user?.role ?? "");
  const physioDone = useNurseEntries({ patientId, type: ["physio"], limit: 5 }, { enabled: seesEntries && !!patientId });
  const [stopping, setStopping] = useState<StopTarget | null>(null);
  if (!data) return null;
  const onStop = isManager(user?.role) ? (e: FactEntry) => setStopping({ _id: e._id, patientId, name: e.name, date: e.date }) : undefined;
  const { care, contract } = data;
  // Socijalnom radniku se pokretljivost i samostalnost ne prikazuju (vodi ih u kartonu)
  const showCare = user?.role !== "social-worker";
  const careText = [care.mobility, care.selfCare && `Samostalnost: ${care.selfCare}`, care.communication && `Komunikacija: ${care.communication}`].filter(Boolean);

  return (
    <section aria-label="Osnovno o korisniku" className={`grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 dark:border-gray-800 dark:bg-gray-800 sm:grid-cols-2 ${(showCare ? 1 : 0) + (contract ? 1 : 0) + 3 === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {showCare && (
      <Fact icon={<LuAccessibility />} title="Pokretljivost i samostalnost">
        {careText.length ? (
          careText.map((t, i) => (
            <p key={i} className="whitespace-pre-line">
              {t}
            </p>
          ))
        ) : (
          <Muted>Nije uneto (socijalni karton)</Muted>
        )}
      </Fact>
      )}
      {contract && (
        <Fact icon={<LuHandshake />} title="Cena smeštaja (ugovor)">
          {contract.priceEUR != null ? (
            <>
              <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-white">{formatEUR(contract.priceEUR)} mesečno</p>
              {contract.room && <p className="text-gray-500">{contract.room}</p>}
            </>
          ) : (
            <Muted>Nije uneta u ugovor</Muted>
          )}
        </Fact>
      )}
      <Fact icon={<LuShirt />} title="Usluge perionice veša">
        <Recent list={data.laundry} onStop={onStop} />
      </Fact>
      <Fact icon={<LuSparkles />} title="Higijenski paket">
        <Recent list={data.hygiene} onStop={onStop} />
      </Fact>
      <Fact icon={<LuActivity />} title="Fizikalna terapija" className={showCare && contract ? "sm:col-span-2" : ""}>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Dodatne (dodeljeno)</p>
        <Recent list={data.physio ?? []} onStop={onStop} />
        {seesEntries && (
          <>
            <p className="pt-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">Poslednje urađeno</p>
            <PhysioDone list={physioDone.data} />
          </>
        )}
      </Fact>
      <StopSupplyDialog target={stopping} onClose={() => setStopping(null)} />
    </section>
  );
}

function Fact({ icon, title, action, className = "", children }: { icon: ReactNode; title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`bg-white p-4 dark:bg-gray-900 ${className}`}>
      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        <span className="text-base text-gray-400 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
        <span className="flex-1">{title}</span>
        {action}
      </p>
      <div className="space-y-1 text-sm text-gray-700 dark:text-gray-300">{children}</div>
    </div>
  );
}

const PHYSIO_STATUS: Partial<Record<NurseEntry["status"], { label: string; tone: string }>> = {
  pending: { label: "čeka odobrenje", tone: "text-warning-700 dark:text-warning-400" },
  processing: { label: "čeka odobrenje", tone: "text-warning-700 dark:text-warning-400" },
  accepted: { label: "u specifikaciji", tone: "text-success-700 dark:text-success-400" },
  rejected: { label: "odbijeno", tone: "text-error-600" },
};

/** Urađene fizikalne terapije: vrsta, redovna/vanredna, kada i (vanredna) da li je u specifikaciji */
function PhysioDone({ list }: { list?: NurseEntry[] }) {
  if (!list) return <Muted>Učitavanje…</Muted>;
  if (!list.length) return <Muted>Još nije rađena</Muted>;
  return (
    <ul className="space-y-1.5">
      {list.map((e) => {
        const status = e.extra ? PHYSIO_STATUS[e.status] : undefined;
        return (
          <li key={e._id}>
            <span className="font-medium text-gray-900 dark:text-white">{withoutExtraTag(e.name)}</span>
            <span className="text-gray-500">
              {" "}
              · {e.extra ? "vanredna" : "redovna"} · {formatDay(e.performedAt)}
            </span>
            {status && <span className={`text-xs font-medium ${status.tone}`}> · {status.label}</span>}
            {e.extra && e.status === "accepted" && e.chargedPrice > 0 && <span className="text-xs tabular-nums text-gray-500"> · {formatRSD(e.chargedPrice)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

const Muted = ({ children }: { children: ReactNode }) => <p className="text-gray-400">{children}</p>;

function Recent({ list, onStop }: { list: FactEntry[]; onStop?: (e: FactEntry) => void }) {
  if (!list.length) return <Muted>Nema unosa</Muted>;
  return (
    <ul className="space-y-1.5">
      {list.slice(0, 3).map((e) => (
        <li key={e._id}>
          <span className="font-medium text-gray-900 dark:text-white">{e.name}</span>
          {e.recurring ? (
            <span className="text-gray-500">
              {" "}
              · {formatRSD(e.unitPriceRSD * e.amount)} · {recurringText(e)}
              {e.status === "pending" ? ` · ${STATUS_LABEL.pending.toLowerCase()}` : e.endDate ? " · obustavljeno" : " · u toku"}
            </span>
          ) : (
            <span className="text-gray-500">
              {" "}
              {e.kind === "physio" ? (e.amount !== 1 ? `× ${String(e.amount).replace(".", ",")} ` : "") : `· ${providerLabel(e.provider)}`}
              {e.providerName && ` (${e.providerName})`} · {formatDay(e.date)}
              {e.status === "pending" && ` · ${STATUS_LABEL.pending.toLowerCase()}`}
            </span>
          )}
          {onStop && isRunning(e) && (
            <button
              type="button"
              onClick={() => onStop(e)}
              className="ml-2 rounded-md bg-[#D55E00]/10 px-2 py-0.5 text-xs font-semibold text-[#A34700] ring-1 ring-inset ring-[#D55E00]/40 hover:bg-[#D55E00]/20 dark:text-[#FF9A5C]"
            >
              Obustavi
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
