import type { ReactNode } from "react";
import { Link } from "react-router";
import { LuAccessibility, LuHandshake, LuShirt, LuSparkles } from "react-icons/lu";
import { paths } from "@app/paths";
import { formatDay } from "@shared/lib/calendarDay";
import { formatEUR } from "@shared/lib/format";
import { STATUS_LABEL, providerLabel, usePatientFacts, type PatientFacts as Facts } from "@features/supplies/model";

// "Osnovno" na kartonu korisnika: pokretljivost i samostalnost (socijalni karton), cena smeštaja
// iz ugovora (uprava i socijalni radnik), poslednje usluge perionice i higijenski paketi.
export default function PatientFacts({ patientId }: { patientId: string }) {
  const { data } = usePatientFacts(patientId);
  if (!data) return null;
  const { care, contract } = data;
  const careText = [care.mobility, care.selfCare && `Samostalnost: ${care.selfCare}`, care.communication && `Komunikacija: ${care.communication}`].filter(Boolean);

  return (
    <section aria-label="Osnovno o korisniku" className="grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 dark:border-gray-800 dark:bg-gray-800 sm:grid-cols-2 xl:grid-cols-4">
      <Fact icon={<LuAccessibility />} title="Pokretljivost i samostalnost">
        {careText.length ? (
          careText.map((t, i) => (
            <p key={i} className="whitespace-pre-line">
              {t}
            </p>
          ))
        ) : (
          <Muted>Nije uneto (socijalni karton → procena)</Muted>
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
      <Fact icon={<LuShirt />} title="Usluge perionice veša" action={data.canManage ? <Link to={paths.laundry} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">Dodaj</Link> : undefined}>
        <Recent list={data.laundry} />
      </Fact>
      <Fact icon={<LuSparkles />} title="Higijenski paket" action={data.canManage ? <Link to={paths.hygiene} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">Dodaj</Link> : undefined}>
        <Recent list={data.hygiene} />
      </Fact>
    </section>
  );
}

function Fact({ icon, title, action, children }: { icon: ReactNode; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-white p-4 dark:bg-gray-900">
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

function Recent({ list }: { list: Facts["laundry"] }) {
  if (!list.length) return <Muted>Nema unosa</Muted>;
  return (
    <ul className="space-y-1">
      {list.slice(0, 3).map((e) => (
        <li key={e._id}>
          <span className="font-medium text-gray-900 dark:text-white">{e.name}</span>
          <span className="text-gray-500">
            {" "}
            · {providerLabel(e.provider)}
            {e.providerName && ` (${e.providerName})`} · {formatDay(e.date)}
            {e.status === "pending" && ` · ${STATUS_LABEL.pending.toLowerCase()}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
