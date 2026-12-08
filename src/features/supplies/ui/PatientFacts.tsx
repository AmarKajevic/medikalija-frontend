import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { LuAccessibility, LuActivity, LuHandshake, LuShirt, LuSparkles } from "react-icons/lu";
import { isManager, paths } from "@app/paths";
import { useAuth } from "@app/providers/AuthContext";
import { formatDay } from "@shared/lib/calendarDay";
import { formatEUR } from "@shared/lib/format";
import { formatRSD } from "@shared/lib/format";
import { STATUS_LABEL, isRunning, providerLabel, recurringText, usePatientFacts, type FactEntry } from "@features/supplies/model";
import StopSupplyDialog, { type StopTarget } from "@features/supplies/ui/StopSupplyDialog";

// "Osnovno" na kartonu korisnika: pokretljivost i samostalnost (socijalni karton), cena smeštaja
// iz ugovora (uprava i socijalni radnik), usluge perionice, higijenski paketi i dodatne fizikalne
// terapije. Mesečne usluge koje traju uprava ovde i obustavlja.
export default function PatientFacts({ patientId }: { patientId: string }) {
  const { data } = usePatientFacts(patientId);
  const { user } = useAuth();
  const [stopping, setStopping] = useState<StopTarget | null>(null);
  if (!data) return null;
  const onStop = isManager(user?.role) ? (e: FactEntry) => setStopping({ _id: e._id, patientId, name: e.name, date: e.date }) : undefined;
  const add = (to: string) =>
    data.canManage ? (
      <Link to={to} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
        Dodaj
      </Link>
    ) : undefined;
  const { care, contract } = data;
  const careText = [care.mobility, care.selfCare && `Samostalnost: ${care.selfCare}`, care.communication && `Komunikacija: ${care.communication}`].filter(Boolean);

  return (
    <section aria-label="Osnovno o korisniku" className={`grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 dark:border-gray-800 dark:bg-gray-800 sm:grid-cols-2 ${contract ? "xl:grid-cols-3" : "xl:grid-cols-4"}`}>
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
      <Fact icon={<LuShirt />} title="Usluge perionice veša" action={add(paths.laundry)}>
        <Recent list={data.laundry} onStop={onStop} />
      </Fact>
      <Fact icon={<LuSparkles />} title="Higijenski paket" action={add(paths.hygiene)}>
        <Recent list={data.hygiene} onStop={onStop} />
      </Fact>
      <Fact icon={<LuActivity />} title="Dodatne fizikalne terapije" action={add(paths.physioExtras)} className={contract ? "sm:col-span-2" : ""}>
        <Recent list={data.physio ?? []} onStop={onStop} />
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
