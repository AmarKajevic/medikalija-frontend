import { ReactNode, useId } from "react";
import { capitalizeOnInput } from "@shared/lib/capitalize";
import { LuPlus, LuTrash2, LuWandSparkles } from "react-icons/lu";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Select } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import { todayIso } from "@shared/lib/dateText";
import { formatDay } from "@shared/lib/calendarDay";
import { roleLabel } from "@shared/lib/format";
import {
  APPLICANT_LABEL,
  Applicant,
  DISCHARGE_OTHER,
  DISCHARGE_REASONS,
  Obligor,
  OBLIGOR_LABEL,
  ROOM_LABEL,
  USER_CATEGORIES,
  jmbgCheck,
  jmbgInfo,
  LEGAL_CAPACITY_LABEL,
  MARITAL_LABEL,
  PatientBasics,
  SOCIAL_STATUS_LABEL,
  applicantIsSelf,
  formatAmountText,
  hasSpouse,
  needsGuardian as guardianNeeded,
  fillFromContact,
  parentFirstName,
  PLACEMENT_LABEL,
  SEX_LABEL,
  SocialContact,
  SocialProfileInput,
  StaffRef,
} from "@features/social/dossier";
import SocialHealthFields from "./SocialHealthFields";
import ContactPick from "./ContactPick";
import PayerSelect from "./PayerSelect";
import InsuranceBasisSelect from "./InsuranceBasisSelect";
import EducationSelect from "./EducationSelect";

/** Kartice unosa: "detailed" = prijem i ugovor (i odeljci kartona), "social" = socijalno-anamnestički podaci (DS-2) */
export type FormMode = "detailed" | "social";
/** Odeljci detaljnog unosa — izmena jednog odeljka kartona prikazuje samo njegova polja */
export type FieldGroup = "basic" | "personal" | "placement" | "origin" | "admission" | "obligor" | "contract" | "end" | "contacts" | "staff";

interface Props {
  mode: FormMode;
  basics: PatientBasics;
  onBasics: (patch: Partial<PatientBasics>) => void;
  profile: SocialProfileInput;
  onProfile: (patch: Partial<SocialProfileInput>) => void;
  staff: StaffRef[];
  /** Novi korisnik: datum prijema (od njega se računaju periodi) */
  admission?: { value: string; onChange: (v: string) => void };
  /** Greške obaveznih polja posle pokušaja čuvanja */
  errors?: Partial<Record<"name" | "lastName" | "admissionDate", string>>;
  /** Samo ovi odeljci (izmena jednog odeljka kartona); bez toga svi */
  only?: FieldGroup[];
  /** "admission" (novi korisnik): bez podataka koji su već u socijalno-anamnestičkom listu,
   *  a broj dosijea i ugovora na kraju (upisuju se naknadno) */
  variant?: "full" | "admission";
  /**
   * Prestanak smeštaja u kartonu: datum otpusta. Kad se sačuva, korisnik se otpušta (isto kao
   * "Otpusti pacijenta"); otpuštenom se samo prikazuje datum.
   */
  discharge?: { value: string; onChange: (v: string) => void; min: string; dischargedAt?: string | null };
}

const EMPTY_CONTACT: SocialContact = { name: "", relation: "", phone: "", phone2: "", email: "", address: "", emergency: false, note: "" };

function Group({ title, hint, children, visible = true }: { title: string; hint?: string; children: ReactNode; visible?: boolean }) {
  if (!visible) return null;
  return (
    <fieldset className="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
      <legend className="px-1 text-sm font-semibold text-gray-900 dark:text-white/90">{title}</legend>
      {hint && <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      {children}
    </fieldset>
  );
}

const options = (labels: Record<string, string>, empty = "Nije uneto") => (
  <>
    <option value="">{empty}</option>
    {Object.entries(labels).map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))}
  </>
);

// Polja korisnika. "Socijalno-anamnestički podaci" (DS-2) su osnova; "Prijem i ugovor" dodaje sve ostalo
// što treba dokumentima (podnosilac, obveznik, ugovor...). Sve osim imena, prezimena i datuma prijema je
// neobavezno i može se dopuniti kasnije.
export default function ResidentFormFields({ mode, basics, onBasics, profile, onProfile, staff, admission, errors = {}, only, variant = "full", discharge }: Props) {
  const id = useId();
  const ds2 = variant === "admission";
  const show = (g: FieldGroup) => !only || only.includes(g);
  const f = (key: string) => `${id}-${key}`;
  const text = (key: keyof SocialProfileInput) => ({
    id: f(key),
    value: String(profile[key] ?? ""),
    onChange: (e: { target: { value: string } }) => onProfile({ [key]: e.target.value } as Partial<SocialProfileInput>),
  });
  const setContact = (i: number, patch: Partial<SocialContact>) => onProfile({ contacts: profile.contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const jmbg = jmbgCheck(profile.jmbg, basics.dateOfBirth);
  // JMBG sadrži datum rođenja i pol: popunjavaju se sami čim je JMBG ispravan
  // (ispravan JMBG je pouzdaniji od ručnog unosa, pa ih i zamenjuje)
  const onJmbg = (value: string) => {
    const digits = value.replace(/[^\d]/g, "").slice(0, 13);
    const info = digits !== profile.jmbg ? jmbgInfo(digits) : null;
    onProfile({ jmbg: digits, ...(info ? { sex: info.sex } : {}) });
    if (info) onBasics({ dateOfBirth: info.birthDate });
  };
  const needsGuardian = guardianNeeded(profile.legalCapacity);
  const setApplicant = (patch: Partial<Applicant>) => onProfile({ applicant: { ...profile.applicant, ...patch } });
  const setObligor = (patch: Partial<Obligor>) => onProfile({ obligor: { ...profile.obligor, ...patch } });
  // Ko je obveznik kad je izabrano "isti kao podnosilac" (za objašnjenje ispod izbora)
  const applicantIsObligor = profile.applicant.kind && !applicantIsSelf(profile.applicant.kind);
  const setContract = (patch: Partial<SocialProfileInput["contract"]>) => onProfile({ contract: { ...profile.contract, ...patch } });
  const person = { name: "name", relation: "relation", address: "address", phone: "phone", email: "email", jmbg: "jmbg", idCardNumber: "idCardNumber" } as const;
  if (mode === "social") return <SocialHealthFields basics={basics} onBasics={onBasics} profile={profile} onProfile={onProfile} errors={errors} admission={admission} />;

  return (
    <div className="space-y-5" onChangeCapture={capitalizeOnInput}>
      <Group visible={show("basic") && !ds2} title="Osnovni podaci">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ime" htmlFor={f("name")} error={errors.name}>
            <Input id={f("name")} value={basics.name} onChange={(e) => onBasics({ name: e.target.value })} invalid={!!errors.name} autoFocus autoComplete="off" />
          </Field>
          <Field label="Prezime" htmlFor={f("lastName")} error={errors.lastName}>
            <Input id={f("lastName")} value={basics.lastName} onChange={(e) => onBasics({ lastName: e.target.value })} invalid={!!errors.lastName} autoComplete="off" />
          </Field>
          {admission && (
            <Field label="Datum prijema" htmlFor={f("admission")} error={errors.admissionDate} hint="Od njega se računaju 30-dnevni periodi specifikacija.">
              <DateInput id={f("admission")} value={admission.value} onChange={admission.onChange} fromYear={2000} invalid={!!errors.admissionDate} />
            </Field>
          )}
          <Field
            label="JMBG"
            htmlFor={f("jmbg")}
            error={jmbg.invalid && profile.jmbg.length === 13 ? "JMBG nije ispravan — proverite cifre." : undefined}
            hint={jmbg.info ? `Rođen/a ${formatDay(jmbg.info.birthDate)}, pol ${SEX_LABEL[jmbg.info.sex]} — popunjeno iz JMBG-a.` : "Datum rođenja i pol se popunjavaju sami iz JMBG-a."}
          >
            <Input id={f("jmbg")} value={profile.jmbg} onChange={(e) => onJmbg(e.target.value)} inputMode="numeric" maxLength={13} placeholder="13 cifara" invalid={jmbg.invalid && profile.jmbg.length === 13} />
          </Field>
          <Field label="Datum rođenja" htmlFor={f("dob")} error={jmbg.mismatch ? "Ne slaže se sa JMBG-om." : undefined}>
            <DateInput id={f("dob")} value={basics.dateOfBirth} onChange={(v) => onBasics({ dateOfBirth: v })} max={todayIso()} fromYear={1900} invalid={jmbg.mismatch} />
            {jmbg.mismatch && jmbg.info && (
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                onClick={() => onBasics({ dateOfBirth: jmbg.info!.birthDate })}
              >
                <LuWandSparkles className="h-3.5 w-3.5" /> Uzmi iz JMBG-a ({formatDay(jmbg.info.birthDate)})
              </button>
            )}
          </Field>
          <Field label="Pol" htmlFor={f("sex")}>
            <Select {...text("sex")}>{options(SEX_LABEL)}</Select>
          </Field>
          {profile.sex === "Ž" && (
            <Field label="Devojačko prezime" htmlFor={f("maidenName")} hint="Prezime pre zaključenja braka.">
              <Input {...text("maidenName")} />
            </Field>
          )}
          <Field label="Adresa prebivališta" htmlFor={f("address")} className="sm:col-span-2">
            <Input id={f("address")} value={basics.address} onChange={(e) => onBasics({ address: e.target.value })} placeholder="Ulica i broj, mesto" />
          </Field>
        </div>
      </Group>

      {mode === "detailed" && (
        <>
          <Group visible={show("personal") && !ds2} title="Lični podaci">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Mesto rođenja" htmlFor={f("birthPlace")}>
                <Input {...text("birthPlace")} />
              </Field>
              <Field label="Opština prebivališta" htmlFor={f("municipality")}>
                <Input {...text("municipality")} />
              </Field>
              <Field label="Državljanstvo" htmlFor={f("citizenship")}>
                <Input {...text("citizenship")} placeholder="npr. Republike Srbije" />
              </Field>
              <Field label="Bračni status" htmlFor={f("maritalStatus")}>
                <Select {...text("maritalStatus")}>{options(MARITAL_LABEL)}</Select>
              </Field>
              <Field label="Obrazovanje" htmlFor={f("education")}>
                <EducationSelect id={f("education")} value={profile.education} onChange={(education) => onProfile({ education })} />
              </Field>
              <Field label="Zanimanje" htmlFor={f("occupation")}>
                <Input {...text("occupation")} />
              </Field>
              <Field label="Broj lične karte" htmlFor={f("idCardNumber")}>
                <Input {...text("idCardNumber")} />
              </Field>
              <Field label="LBO / broj zdravstvene kartice" htmlFor={f("healthInsuranceNumber")}>
                <Input {...text("healthInsuranceNumber")} />
              </Field>
              <Field label="Izabrani lekar (nije obavezno)" htmlFor={f("chosenDoctor")}>
                <Input {...text("chosenDoctor")} />
              </Field>
              <Field label="Maternji jezik" htmlFor={f("language")}>
                <Input {...text("language")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nacionalnost" htmlFor={f("nationality")} hint="Osetljiv podatak — unosi se samo uz pristanak korisnika.">
                <Input {...text("nationality")} />
              </Field>
              <Field label="Veroispovest" htmlFor={f("religion")} hint="Osetljiv podatak — unosi se samo uz pristanak korisnika.">
                <Input {...text("religion")} />
              </Field>
            </div>
          </Group>

          <Group visible={show("placement")} title={ds2 ? "Smeštaj" : "Smeštaj i prihodi"}>
            <div className="grid gap-4 sm:grid-cols-2">
              {!ds2 && (
                <Field label="Broj dosijea" htmlFor={f("dossierNumber")}>
                  <Input {...text("dossierNumber")} placeholder="npr. SR-2026/087" data-no-capitalize />
                </Field>
              )}
              <Field label="Smeštaj (odeljenje, soba)" htmlFor={f("accommodation")}>
                <Input {...text("accommodation")} placeholder="npr. Odeljenje B, soba 214" />
              </Field>
              {ds2 && (
                <Field label="Osnov smeštaja" htmlFor={f("placementBasis")}>
                  <Select {...text("placementBasis")}>{options(PLACEMENT_LABEL)}</Select>
                </Field>
              )}
            </div>
            {!ds2 && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Osnov smeštaja" htmlFor={f("placementBasis")}>
                  <Select {...text("placementBasis")}>{options(PLACEMENT_LABEL)}</Select>
                </Field>
                <Field label="Socijalni status" htmlFor={f("pensionType")} hint="Koristi se u svim dokumentima.">
                  <Select {...text("pensionType")}>{options(SOCIAL_STATUS_LABEL)}</Select>
                </Field>
                <Field label="Ko plaća smeštaj" htmlFor={f("payer")} hint="Izaberite ili ukucajte novu opciju — čuva se u listu.">
                  <PayerSelect id={f("payer")} value={profile.payer} onChange={(payer) => onProfile({ payer })} />
                </Field>
              </div>
            )}
            {!ds2 && profile.placementBasis === "contract" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Broj ugovora" htmlFor={f("contractNumber")}>
                  <Input {...text("contractNumber")} />
                </Field>
                <Field label="Datum ugovora" htmlFor={f("contractDate")}>
                  <DateInput id={f("contractDate")} value={profile.contractDate ?? ""} onChange={(v) => onProfile({ contractDate: v || null })} fromYear={2000} />
                </Field>
              </div>
            )}
            {profile.placementBasis === "csr" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Centar za socijalni rad" htmlFor={f("csrName")}>
                  <Input {...text("csrName")} placeholder="npr. GCSR Beograd, odeljenje Zvezdara" />
                </Field>
                <Field label="Voditelj slučaja" htmlFor={f("caseManager")}>
                  <Input {...text("caseManager")} />
                </Field>
                <Field label="Broj rešenja / uputa" htmlFor={f("csrDecisionNumber")}>
                  <Input {...text("csrDecisionNumber")} />
                </Field>
                <Field label="Datum rešenja" htmlFor={f("csrDecisionDate")}>
                  <DateInput id={f("csrDecisionDate")} value={profile.csrDecisionDate ?? ""} onChange={(v) => onProfile({ csrDecisionDate: v || null })} fromYear={2000} />
                </Field>
              </div>
            )}
            {!ds2 && (
              <Field label="Redovna lična primanja (iznos)" htmlFor={f("incomeAmount")} hint="Samo iznos — tako se štampa u obrascima.">
                <Input {...text("incomeAmount")} onChange={(e) => onProfile({ incomeAmount: formatAmountText(e.target.value) })} inputMode="decimal" maxLength={60} placeholder="npr. 38.500 dinara" />
              </Field>
            )}
            <Field label="Napomena o prihodima" htmlFor={f("incomeNote")}>
              <Input {...text("incomeNote")} placeholder="npr. tuđa nega i pomoć" />
            </Field>
            {ds2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Izabrani lekar (nije obavezno)" htmlFor={f("chosenDoctor")}>
                  <Input {...text("chosenDoctor")} />
                </Field>
                <Field label="Maternji jezik" htmlFor={f("language")}>
                  <Input {...text("language")} />
                </Field>
              </div>
            )}
          </Group>

          <Group visible={show("origin")} title={ds2 ? "Osoba od poverenja" : "Poreklo i porodično stanje"} hint={ds2 ? undefined : "Za obrasce 4 i 4.1 (socijalno-anamnestički list, opšti podaci)."}>
            {!ds2 && (
            <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Prezime i ime oca"
                htmlFor={f("fatherName")}
                hint={parentFirstName(profile, basics.lastName) ? `„Ime jednog roditelja” u obrascima: ${parentFirstName(profile, basics.lastName)}` : "Iz njega se uzima „ime jednog roditelja” za obrasce (ako nema oca — iz imena majke)."}
              >
                <Input {...text("fatherName")} />
              </Field>
              {/* Desno od oca je prazno: majka i njeno devojačko prezime idu zajedno u sledeći red */}
              <div className="hidden sm:block" aria-hidden="true" />
              <Field label="Prezime i ime majke" htmlFor={f("motherName")}>
                <Input {...text("motherName")} />
              </Field>
              <Field label="Devojačko prezime majke" htmlFor={f("motherMaidenName")}>
                <Input {...text("motherMaidenName")} />
              </Field>
              {hasSpouse(profile.maritalStatus) && (
                <>
                  <Field label="Bračni drug — prezime i ime" htmlFor={f("sp-name")}>
                    <Input id={f("sp-name")} value={profile.spouse.name} onChange={(e) => onProfile({ spouse: { ...profile.spouse, name: e.target.value } })} />
                  </Field>
                  <Field label="Bračni drug — adresa" htmlFor={f("sp-address")}>
                    <Input id={f("sp-address")} value={profile.spouse.address} onChange={(e) => onProfile({ spouse: { ...profile.spouse, address: e.target.value } })} />
                  </Field>
                </>
              )}
              <Field label="Zdravstveno osiguranje — osnov" htmlFor={f("insuranceBasis")}>
                <InsuranceBasisSelect id={f("insuranceBasis")} value={profile.insuranceBasis} onChange={(insuranceBasis) => onProfile({ insuranceBasis })} />
              </Field>
              <Field label="Telefon korisnika" htmlFor={f("phone")}>
                <Input {...text("phone")} inputMode="tel" />
              </Field>
              <Field label="E-pošta korisnika" htmlFor={f("email")}>
                <Input {...text("email")} inputMode="email" />
              </Field>
            </div>
            <Field label="Podaci o imovini koju poseduje" htmlFor={f("property")}>
              <Input {...text("property")} placeholder="npr. Rešeno stambeno pitanje." />
            </Field>
            {/* Pravni status (poslovna sposobnost, staratelj, osoba od poverenja) je deo porodičnog stanja */}
            <Field label="Poslovna sposobnost" htmlFor={f("legalCapacity")}>
              <Select {...text("legalCapacity")}>{options(LEGAL_CAPACITY_LABEL)}</Select>
            </Field>
            {needsGuardian && (
              <div className="grid gap-4 sm:grid-cols-3">
                <ContactPick
                  role="staratelj"
                  contacts={profile.contacts}
                  current={profile.guardian.name}
                  onPick={(c) => onProfile({ guardian: fillFromContact(profile.guardian, c, { name: "name", relation: "relation", phone: "phone", address: "address" }) })}
                />
                <Field label="Staratelj" htmlFor={f("g-name")}>
                  <Input id={f("g-name")} value={profile.guardian.name} onChange={(e) => onProfile({ guardian: { ...profile.guardian, name: e.target.value } })} />
                </Field>
                <Field label="Odnos sa korisnikom" htmlFor={f("g-relation")}>
                  <Input id={f("g-relation")} value={profile.guardian.relation} onChange={(e) => onProfile({ guardian: { ...profile.guardian, relation: e.target.value } })} placeholder="npr. sin, CSR" />
                </Field>
                <Field label="Telefon staratelja" htmlFor={f("g-phone")}>
                  <Input id={f("g-phone")} value={profile.guardian.phone} onChange={(e) => onProfile({ guardian: { ...profile.guardian, phone: e.target.value } })} />
                </Field>
                <Field label="Organ starateljstva" htmlFor={f("g-authority")}>
                  <Input id={f("g-authority")} value={profile.guardian.authority} onChange={(e) => onProfile({ guardian: { ...profile.guardian, authority: e.target.value } })} />
                </Field>
                <Field label="Broj rešenja" htmlFor={f("g-number")}>
                  <Input id={f("g-number")} value={profile.guardian.decisionNumber} onChange={(e) => onProfile({ guardian: { ...profile.guardian, decisionNumber: e.target.value } })} />
                </Field>
                <Field label="Datum rešenja" htmlFor={f("g-date")}>
                  <DateInput id={f("g-date")} value={profile.guardian.decisionDate ?? ""} onChange={(v) => onProfile({ guardian: { ...profile.guardian, decisionDate: v || null } })} fromYear={1990} />
                </Field>
              </div>
            )}
            </>
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400">Ovlasceno lice od strane doma  (čl. 10a) — korisnik je sam bira za procenu, plan i ugovor, i može da je promeni.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <ContactPick
                role="osoba od poverenja"
                contacts={profile.contacts}
                current={profile.trustedPerson.name}
                onPick={(c) => onProfile({ trustedPerson: fillFromContact(profile.trustedPerson, c, { name: "name", relation: "relation", phone: "phone" }) })}
              />
              <Field label="Osoba od poverenja" htmlFor={f("t-name")}>
                <Input id={f("t-name")} value={profile.trustedPerson.name} onChange={(e) => onProfile({ trustedPerson: { ...profile.trustedPerson, name: e.target.value } })} />
              </Field>
              <Field label="Odnos" htmlFor={f("t-relation")}>
                <Input id={f("t-relation")} value={profile.trustedPerson.relation} onChange={(e) => onProfile({ trustedPerson: { ...profile.trustedPerson, relation: e.target.value } })} />
              </Field>
              <Field label="Telefon" htmlFor={f("t-phone")}>
                <Input id={f("t-phone")} value={profile.trustedPerson.phone} onChange={(e) => onProfile({ trustedPerson: { ...profile.trustedPerson, phone: e.target.value } })} />
              </Field>
            </div>
          </Group>

          <Group visible={show("admission")} title="Prijem i podnosilac zahteva" hint="Podnosilac potpisuje zahtev, izjave i ugovor (kao obveznik). Kad zahtev podnosi sam korisnik, koriste se njegovi podaci.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Datum zahteva za prijem" htmlFor={f("requestDate")}>
                <DateInput id={f("requestDate")} value={profile.requestDate ?? ""} onChange={(v) => onProfile({ requestDate: v || null })} fromYear={2000} />
              </Field>
              <Field label="Zahtev podnosi" htmlFor={f("ap-kind")}>
                <Select id={f("ap-kind")} value={profile.applicant.kind} onChange={(e) => setApplicant({ kind: e.target.value as Applicant["kind"] })}>
                  {options(APPLICANT_LABEL, "Nije izabrano")}
                </Select>
              </Field>
            </div>
            {profile.applicant.kind && profile.applicant.kind !== "self" && (
              <div className="grid gap-4 sm:grid-cols-3">
                {profile.applicant.kind === "self_relative" && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-3">Zahtev potpisuje korisnik; ovde upišite srodnika sa kojim je dogovoreno.</p>
                )}
                <ContactPick role="podnosilac zahteva" contacts={profile.contacts} current={profile.applicant.name} onPick={(c) => onProfile({ applicant: fillFromContact(profile.applicant, c, person) })} />
                <Field label="Ime i prezime" htmlFor={f("ap-name")}>
                  <Input id={f("ap-name")} value={profile.applicant.name} onChange={(e) => setApplicant({ name: e.target.value })} />
                </Field>
                <Field label="Srodstvo" htmlFor={f("ap-relation")}>
                  <Input id={f("ap-relation")} value={profile.applicant.relation} onChange={(e) => setApplicant({ relation: e.target.value })} placeholder="npr. sin, ćerka" />
                </Field>
                <Field label="Pol podnosioca" htmlFor={f("ap-sex")} hint="Za oblik reči u izjavama.">
                  <Select id={f("ap-sex")} value={profile.applicant.sex} onChange={(e) => setApplicant({ sex: e.target.value as Applicant["sex"] })}>
                    {options(SEX_LABEL)}
                  </Select>
                </Field>
                <Field label="Adresa" htmlFor={f("ap-address")} className="sm:col-span-2">
                  <Input id={f("ap-address")} value={profile.applicant.address} onChange={(e) => setApplicant({ address: e.target.value })} />
                </Field>
                <Field label="JMBG" htmlFor={f("ap-jmbg")}>
                  <Input id={f("ap-jmbg")} value={profile.applicant.jmbg} onChange={(e) => setApplicant({ jmbg: e.target.value.replace(/[^\d]/g, "").slice(0, 13) })} inputMode="numeric" />
                </Field>
                <Field label="Broj lične karte" htmlFor={f("ap-lk")}>
                  <Input id={f("ap-lk")} value={profile.applicant.idCardNumber} onChange={(e) => setApplicant({ idCardNumber: e.target.value })} />
                </Field>
                <Field label="Telefon" htmlFor={f("ap-phone")}>
                  <Input id={f("ap-phone")} value={profile.applicant.phone} onChange={(e) => setApplicant({ phone: e.target.value })} inputMode="tel" />
                </Field>
                <Field label="E-pošta" htmlFor={f("ap-email")}>
                  <Input id={f("ap-email")} value={profile.applicant.email} onChange={(e) => setApplicant({ email: e.target.value })} inputMode="email" />
                </Field>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bolest (za izjavu srodnika)" htmlFor={f("diagnosis")}>
                <Input {...text("diagnosis")} placeholder="Boluje od …" />
              </Field>
            </div>
          </Group>

          <Group visible={show("obligor")} title="Obveznik ugovora" hint="Srodnik ili drugo lice koje uz korisnika potpisuje ugovor o smeštaju i plaća smeštaj (kolona „Obveznik ugovora“ i potpis „2. Srodnik“).">
            <Field
              label="Obveznik"
              htmlFor={f("ob-source")}
              hint={
                profile.obligor.source !== "" || !profile.applicant.kind
                  ? undefined
                  : applicantIsObligor
                    ? `U ugovor se upisuju podaci podnosioca zahteva${profile.applicant.name ? ` (${profile.applicant.name})` : ""}.`
                    : "Zahtev podnosi sam korisnik — izaberite „Drugo lice“ ako ugovor potpisuje i srodnik."
              }
            >
              <Select id={f("ob-source")} value={profile.obligor.source} onChange={(e) => setObligor({ source: e.target.value as Obligor["source"] })}>
                {(Object.keys(OBLIGOR_LABEL) as Obligor["source"][]).map((k) => (
                  <option key={k} value={k}>
                    {OBLIGOR_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Field>
            {profile.obligor.source === "other" && (
              <div className="grid gap-4 sm:grid-cols-3">
                <ContactPick role="obveznik ugovora" contacts={profile.contacts} current={profile.obligor.name} onPick={(c) => onProfile({ obligor: fillFromContact(profile.obligor, c, person) })} />
                <Field label="Ime i prezime" htmlFor={f("ob-name")}>
                  <Input id={f("ob-name")} value={profile.obligor.name} onChange={(e) => setObligor({ name: e.target.value })} />
                </Field>
                <Field label="Srodstvo" htmlFor={f("ob-relation")}>
                  <Input id={f("ob-relation")} value={profile.obligor.relation} onChange={(e) => setObligor({ relation: e.target.value })} placeholder="npr. sin, ćerka" />
                </Field>
                <Field label="JMBG" htmlFor={f("ob-jmbg")}>
                  <Input id={f("ob-jmbg")} value={profile.obligor.jmbg} onChange={(e) => setObligor({ jmbg: e.target.value.replace(/[^\d]/g, "").slice(0, 13) })} inputMode="numeric" />
                </Field>
                <Field label="Adresa stanovanja (mesto/grad)" htmlFor={f("ob-address")} className="sm:col-span-2">
                  <Input id={f("ob-address")} value={profile.obligor.address} onChange={(e) => setObligor({ address: e.target.value })} />
                </Field>
                <Field label="Broj lične karte" htmlFor={f("ob-lk")}>
                  <Input id={f("ob-lk")} value={profile.obligor.idCardNumber} onChange={(e) => setObligor({ idCardNumber: e.target.value })} />
                </Field>
                <Field label="Mobilni telefon" htmlFor={f("ob-phone")}>
                  <Input id={f("ob-phone")} value={profile.obligor.phone} onChange={(e) => setObligor({ phone: e.target.value })} inputMode="tel" />
                </Field>
                <Field label="Viber / WhatsApp / SMS" htmlFor={f("ob-messenger")}>
                  <Input id={f("ob-messenger")} value={profile.obligor.messenger} onChange={(e) => setObligor({ messenger: e.target.value })} inputMode="tel" />
                </Field>
                <Field label="E-pošta" htmlFor={f("ob-email")}>
                  <Input id={f("ob-email")} value={profile.obligor.email} onChange={(e) => setObligor({ email: e.target.value })} inputMode="email" />
                </Field>
              </div>
            )}
          </Group>

          <Group visible={show("contract")} title="Ugovor o smeštaju" hint="Čl. 2 (soba), čl. 3 (kategorija korisnika), čl. 7 (cena), čl. 10 (račun) i čl. 11 (poverenik).">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Soba" htmlFor={f("roomType")}>
                <Select id={f("roomType")} value={profile.contract.roomType} onChange={(e) => setContract({ roomType: e.target.value as SocialProfileInput["contract"]["roomType"] })}>
                  {options(ROOM_LABEL)}
                </Select>
              </Field>
              <Field label="Cena smeštaja (EUR, 30 dana)" htmlFor={f("price")}>
                <Input
                  id={f("price")}
                  inputMode="decimal"
                  value={profile.contract.priceEUR ?? ""}
                  onChange={(e) => {
                    const v = e.target.value.replace(",", ".");
                    setContract({ priceEUR: v === "" ? null : Number(v) || 0 });
                  }}
                  trailing="EUR"
                />
              </Field>
              <Field label="Tekući račun korisnika" htmlFor={f("bank")}>
                <Input id={f("bank")} value={profile.contract.bankAccount} onChange={(e) => setContract({ bankAccount: e.target.value })} />
              </Field>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Kategorija korisnika</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {USER_CATEGORIES.map((label, i) => (
                  <Checkbox
                    key={label}
                    id={f(`cat-${i + 1}`)}
                    label={label}
                    checked={profile.contract.categories.includes(i + 1)}
                    onChange={(e) =>
                      setContract({ categories: e.target.checked ? [...profile.contract.categories, i + 1].sort((a, b) => a - b) : profile.contract.categories.filter((c) => c !== i + 1) })
                    }
                  />
                ))}
              </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-4">
              <ContactPick
                role="poverenik"
                contacts={profile.contacts}
                current={profile.trustee.name}
                onPick={(c) => onProfile({ trustee: fillFromContact(profile.trustee, c, { name: "name", address: "address", phone: "phone", idCardNumber: "idCardNumber" }) })}
              />
              <Field label="Poverenik" htmlFor={f("tr-name")}>
                <Input id={f("tr-name")} value={profile.trustee.name} onChange={(e) => onProfile({ trustee: { ...profile.trustee, name: e.target.value } })} />
              </Field>
              <Field label="Adresa poverenika" htmlFor={f("tr-address")}>
                <Input id={f("tr-address")} value={profile.trustee.address} onChange={(e) => onProfile({ trustee: { ...profile.trustee, address: e.target.value } })} />
              </Field>
              <Field label="L.k. poverenika" htmlFor={f("tr-lk")}>
                <Input id={f("tr-lk")} value={profile.trustee.idCardNumber} onChange={(e) => onProfile({ trustee: { ...profile.trustee, idCardNumber: e.target.value } })} />
              </Field>
              <Field label="Telefon poverenika" htmlFor={f("tr-phone")}>
                <Input id={f("tr-phone")} value={profile.trustee.phone} onChange={(e) => onProfile({ trustee: { ...profile.trustee, phone: e.target.value } })} />
              </Field>
            </div>
          </Group>

          <Group visible={show("end") && !(ds2 && admission)} title="Prestanak smeštaja" hint="Za odluku o prestanku smeštaja (obrazac 14).">
            <Field label="Osnov prestanka" htmlFor={f("dischargeReason")}>
              <Select id={f("dischargeReason")} value={String(profile.dischargeReason || "")} onChange={(e) => onProfile({ dischargeReason: Number(e.target.value) || 0 })}>
                <option value="">Nije izabran</option>
                {DISCHARGE_REASONS.map((r, i) => (
                  <option key={r} value={i + 1}>
                    {i + 1}. {r}
                  </option>
                ))}
              </Select>
            </Field>
            {profile.dischargeReason === DISCHARGE_OTHER && (
              <Field label="Ostalo — opis osnova" htmlFor={f("dischargeOther")} hint="Upisuje se u odluku pod tačkom 8.">
                <Input id={f("dischargeOther")} maxLength={300} value={profile.dischargeOther} onChange={(e) => onProfile({ dischargeOther: e.target.value })} placeholder="npr. premeštaj u drugu ustanovu" />
              </Field>
            )}
            {discharge &&
              (discharge.dischargedAt ? (
                <Field label="Datum prestanka smeštaja" htmlFor={f("dischargeDate")}>
                  <p id={f("dischargeDate")} className="flex h-11 items-center text-sm font-medium text-gray-800 dark:text-gray-200">
                    {formatDay(discharge.dischargedAt)} — korisnik je otpušten
                  </p>
                </Field>
              ) : (
                <Field
                  label="Datum prestanka smeštaja"
                  htmlFor={f("dischargeDate")}
                  error={discharge.value && discharge.value < discharge.min ? "Datum je pre datuma prijema." : undefined}
                  hint={discharge.value ? "Kad sačuvate, korisnik se otpušta na ovaj dan (aktivna specifikacija se zatvara)." : "Upišite tek kada korisnik napušta dom — tada se otpušta."}
                >
                  <DateInput id={f("dischargeDate")} min={discharge.min} value={discharge.value} onChange={discharge.onChange} />
                </Field>
              ))}
          </Group>

          <Group visible={show("contacts") && !ds2} title="Porodica i kontakti" hint="Prvi hitni kontakt postaje „kontakt osoba“ korisnika i vidi se svuda u aplikaciji.">
            {profile.contacts.map((c, i) => (
              <div key={c._id ?? i} className="grid gap-3 rounded-lg bg-gray-50 p-3 dark:bg-white/[0.03] sm:grid-cols-[1.2fr_0.8fr_1fr_1fr_auto]">
                <Input aria-label={`Kontakt ${i + 1}: ime i prezime`} value={c.name} onChange={(e) => setContact(i, { name: e.target.value })} placeholder="Ime i prezime" />
                <Input aria-label={`Kontakt ${i + 1}: srodstvo`} value={c.relation} onChange={(e) => setContact(i, { relation: e.target.value })} placeholder="Srodstvo" />
                <Input aria-label={`Kontakt ${i + 1}: telefon`} value={c.phone} onChange={(e) => setContact(i, { phone: e.target.value })} placeholder="Telefon" inputMode="tel" />
                <Input aria-label={`Kontakt ${i + 1}: e-pošta`} value={c.email} onChange={(e) => setContact(i, { email: e.target.value })} placeholder="E-pošta" inputMode="email" />
                <button
                  type="button"
                  onClick={() => onProfile({ contacts: profile.contacts.filter((_, j) => j !== i) })}
                  aria-label={`Ukloni kontakt ${c.name || i + 1}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D55E00]/10 text-[#A34700] hover:bg-[#D55E00]/20 dark:bg-[#D55E00]/20 dark:text-[#FF9A5C]"
                >
                  <LuTrash2 className="h-4 w-4" />
                </button>
                <Input className="sm:col-span-2" aria-label={`Kontakt ${i + 1}: adresa`} value={c.address} onChange={(e) => setContact(i, { address: e.target.value })} placeholder="Adresa" />
                <Input aria-label={`Kontakt ${i + 1}: drugi telefon`} value={c.phone2 ?? ""} onChange={(e) => setContact(i, { phone2: e.target.value })} placeholder="Drugi telefon" inputMode="tel" />
                <Checkbox id={f(`c${i}-em`)} className="sm:col-span-2 sm:self-center" label="Hitni kontakt" checked={c.emergency} onChange={(e) => setContact(i, { emergency: e.target.checked })} />
              </div>
            ))}
            <Button id={f("add-contact")} size="sm" variant="outline" startIcon={<LuPlus className="h-4 w-4" />} onClick={() => onProfile({ contacts: [...profile.contacts, { ...EMPTY_CONTACT, emergency: profile.contacts.length === 0 }] })}>
              Dodaj kontakt
            </Button>
          </Group>

          <Group visible={show("staff")} title="Zaduženi zaposleni iz delokruga svog rada" hint="Prati individualni plan i kontakt sa porodicom (čl. 10 st. 4).">
            <Field label="Zaduženi zaposleni iz delokruga svog rada" htmlFor={f("assignedStaff")}>
              <Select id={f("assignedStaff")} value={profile.assignedStaff ?? ""} onChange={(e) => onProfile({ assignedStaff: e.target.value || null })}>
                <option value="">Nije određen</option>
                {staff.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} {s.lastName} · {roleLabel(s.role)}
                  </option>
                ))}
              </Select>
            </Field>
          </Group>

          <Group visible={ds2} title={admission ? "Upisuje se naknadno" : "Ugovor — broj i datum"} hint="Upisuje se kad se ugovor potpiše.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Broj ugovora" htmlFor={f("contractNumber")}>
                <Input {...text("contractNumber")} />
              </Field>
              <Field label="Datum ugovora" htmlFor={f("contractDate")}>
                <DateInput id={f("contractDate")} value={profile.contractDate ?? ""} onChange={(v) => onProfile({ contractDate: v || null })} fromYear={2000} />
              </Field>
            </div>
          </Group>
        </>
      )}
    </div>
  );
}
