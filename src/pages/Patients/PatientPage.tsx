import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { LuClipboardCheck, LuPlus } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { CARE_ENTRY_ROLES, CARE_ROLES, CLINICAL_ROLES, hasRole, isManager, paths, PATIENT_EDIT_ROLES, PERIOD_SCHEDULE_ROLES, PHYSIO_ROLES, SCHEDULER_ROLES, SOCIAL_READ_ROLES, SOCIAL_WRITE_ROLES } from "@app/paths";
import usePatient, { type Patient } from "@entities/patient/hooks/usePatient";
import { Breadcrumbs } from "@shared/ui/page/PageHeader";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Button from "@shared/ui/button/Button";
import Tabs from "@shared/ui/tabs/Tabs";
import { PageLoader } from "@shared/ui/feedback/Spinner";
import EmptyState, { ErrorState } from "@shared/ui/feedback/EmptyState";
import { usePatientSpecification } from "@features/specification/hooks/usePatientSpecification";
import { useBillingPeriodSpecification } from "@features/specification/hooks/useBillingPeriodSpecification";
import { useSpecificationDock } from "@features/specification/ui/dock/useSpecificationDock";
import { loadSpecificationDialog } from "@app/routeLoaders";
import NurseEntryPanel from "@features/nurse-entries/ui/NurseEntryPanel";
import EntryList from "@features/nurse-entries/ui/EntryList";
import PatientAppointments from "@features/calendar/ui/PatientAppointments";
import { usePendingSummary } from "@features/nurse-entries/model";
import PatientReports from "@features/medical-reports/ui/PatientReports";
import PhysioReportsList from "@features/physio-reports/ui/PhysioReportsList";
import { useSocialNotes } from "@features/social/model";
import SocialNotesList from "@features/social/ui/SocialNotesList";
import SocialNoteDialog from "@features/social/ui/SocialNoteDialog";
import SocialProfileCard from "@features/social/ui/SocialProfileCard";
import SocialFormsPanel from "@features/social/ui/SocialFormsPanel";
import SocialSectionTabs from "@features/social/ui/SocialSectionTabs";
import DossierSwitch, { type DossierPart } from "@features/social/ui/DossierSwitch";
import DossierSummary from "@features/social/ui/DossierSummary";
import PatientHeader from "@features/patients/ui/profile/PatientHeader";
import SpecificationSummaryCard from "@features/patients/ui/profile/SpecificationSummaryCard";
import PatientActivity from "@features/patients/ui/profile/PatientActivity";
import FamilyStockPanel from "@features/inventory/ui/FamilyStockPanel";
import FamilyStockSummary from "@features/inventory/ui/FamilyStockSummary";
import PatientQuickActions, { type QuickDialog } from "@features/patients/ui/profile/PatientQuickActions";
import DischargeDialog from "@features/patients/ui/profile/DischargeDialog";
import ReadmitDialog from "@features/patients/ui/profile/ReadmitDialog";
import PhysioEntryForm from "@features/physio/ui/PhysioEntryForm";
import AddPatientDialog from "@features/patients/ui/AddPatientDialog";
import PatientFacts from "@features/supplies/ui/PatientFacts";

type OpenDialog = "discharge" | "readmit" | "socialNote" | "edit" | null;
type TabKey = "overview" | "care" | "stock" | "medical" | "social" | "physio";

const TAB_LABELS: Record<TabKey, string> = { overview: "Pregled", care: "Nega", stock: "Porodične zalihe", medical: "Lekarski izveštaj", social: "Socijalno", physio: "Fizikalna terapija" };

/** Kartice profila po ulozi; prva je podrazumevana */
function tabsFor(role?: string): TabKey[] {
  if (isManager(role)) return ["overview", "care", "stock", "medical", "social", "physio"];
  if (role === "physiotherapist") return ["physio"];
  if (role === "doctor") return ["medical", "care", "social"];
  if (role === "social-worker") return ["social"];
  if (role === "caregiver") return ["care"];
  return ["care", "medical", "stock"]; // sestra
}

function SocialCard({ patientId, canWrite, onNew }: { patientId: string; canWrite: boolean; onNew: () => void }) {
  const { data = [], isLoading } = useSocialNotes({ patientId });
  return (
    <Card>
      <CardHeader
        title="Socijalni karton"
        description="Razgovori, porodica, CSR i ustanove, dokumenta"
        actions={
          canWrite && (
            <Button size="xs" startIcon={<LuPlus className="h-3.5 w-3.5" />} onClick={onNew}>
              Nova beleška
            </Button>
          )
        }
      />
      <SocialNotesList notes={data} loading={isLoading} emptyText="Još nema beleški u socijalnom kartonu." />
    </Card>
  );
}

// Sestra i negovateljica unose negu; uprava i doktor vide šta je urađeno.
// Negovateljica beleži samo usluge nege i ne vidi lekove ni potrošnju.
function CareTab({ patient, canEnter, manager, careOnly = false }: { patient: Patient; canEnter: boolean; manager: boolean; careOnly?: boolean }) {
  const discharged = !!patient.dischargeDate;
  const list = (
    <Card>
      <CardHeader title="Nega i unosi" description="Šta je urađeno pacijentu, sa ishodom odobravanja." />
      <CardBody>
        <EntryList patientId={patient._id} />
      </CardBody>
    </Card>
  );
  if (!canEnter) {
    return (
      <div className="space-y-6">
        {list}
        <PatientActivity patientId={patient._id} defaultAuthor={manager ? "managers" : "all"} canClear={manager} />
      </div>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(320px,400px)_1fr]">
      {discharged ? (
        <Card>
          <EmptyState compact title="Pacijent je otpušten" description="Novi unosi više nisu mogući." />
        </Card>
      ) : (
        <div className="lg:sticky lg:top-20">
          <NurseEntryPanel patientId={patient._id} careOnly={careOnly} />
        </div>
      )}
      <div className="min-w-0 space-y-6">
        {list}
        {!careOnly && <PatientActivity patientId={patient._id} defaultAuthor="all" />}
      </div>
    </div>
  );
}

export default function PatientPage() {
  const { patientId = "" } = useParams<{ patientId: string }>();
  const { user } = useAuth();
  const role = user?.role;
  const manager = isManager(role);
  // Ispravka podataka korisnika: uprava i socijalni radnik
  const canEdit = hasRole(role, PATIENT_EDIT_ROLES);
  const [params, setParams] = useSearchParams();
  const { data: patient, isLoading, isError, refetch } = usePatient(patientId);
  const specification = usePatientSpecification(manager ? patientId : "");
  // Na profilu se prikazuje period specifikacije (u njemu se radi), ne smeštaj za period koji ide unapred.
  // Bez perioda specifikacije (npr. prvi period posle prijema) prikazuje se aktivan period.
  const billingPeriod = useBillingPeriodSpecification(manager ? patientId : "");
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [quick, setQuick] = useState<QuickDialog>(null);
  const dock = useSpecificationDock();
  // Uprava sa profila skoro uvek otvara specifikaciju: kod prozora se preuzima odmah
  useEffect(() => {
    if (manager) loadSpecificationDialog().catch(() => {});
  }, [manager]);
  const pending = usePendingSummary(manager).data?.byPatient.find((p) => p.patientId === patientId)?.count ?? 0;

  if (isLoading) return <PageLoader label="Učitavanje pacijenta..." />;
  if (isError) return <ErrorState message="Pacijent nije učitan." onRetry={() => refetch()} />;
  if (!patient) return <EmptyState title="Pacijent nije pronađen" />;

  const tabs = tabsFor(role);
  const tab = tabs.includes(params.get("tab") as TabKey) ? (params.get("tab") as TabKey) : tabs[0]!;
  const socialSection = (["documents", "profile", "notes"] as const).find((s) => s === params.get("social")) ?? "profile";
  // Dosije: obrasci za prijem korisnika ili procena (stručni rad i prestanak smeštaja)
  const dossierPart = params.get("dosije") === "procena" ? "assessment" : "admission";
  const patientName = `${patient.name} ${patient.lastName}`;
  const close = () => setDialog(null);
  // Specifikacija se otvara kao "u toku": kad se skloni, ostaje kartica dole desno na svakoj stranici
  const openSpecification = () => dock.openSpecification({ patientId: patient._id, patientName });
  const openNonStandard = () => dock.openSpecification({ patientId: patient._id, patientName, mode: "nonstandard" });
  const discharged = !!patient.dischargeDate;
  const canSchedule = hasRole(role, SCHEDULER_ROLES) && !discharged;
  const canWriteSocial = hasRole(role, SOCIAL_WRITE_ROLES);
  const openDossier = (part: DossierPart) => setParams({ tab: "social", social: "documents", dosije: part === "assessment" ? "procena" : "prijem" }, { replace: true });

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Korisnici", to: paths.patients }, { label: patientName }]} />
      <PatientHeader
        patient={patient}
        canManage={manager}
        canViewSchedule={hasRole(role, PERIOD_SCHEDULE_ROLES)}
        onOpenSpecification={openSpecification}
        onOpenNonStandard={openNonStandard}
        onDischarge={canEdit ? () => setDialog("discharge") : undefined}
        onReadmit={canEdit ? () => setDialog("readmit") : undefined}
        onEdit={canEdit ? () => setDialog("edit") : undefined}
      />
      {/* Sve što se upisuje ovom korisniku: dugmad otvaraju prozor za unos, bez odlaska na druge stranice */}
      {!discharged && <PatientQuickActions patientId={patient._id} patientName={patientName} role={role} open={quick} onOpenChange={setQuick} />}
      {/* Osnovno: pokretljivost, cena iz ugovora, perionica veša, higijenski paket */}
      <PatientFacts patientId={patient._id} patientName={`${patient.name} ${patient.lastName}`} />

      {tabs.length > 1 && (
        <Tabs value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} items={tabs.map((t) => ({ value: t, label: TAB_LABELS[t] }))} />
      )}

      {tab === "overview" && (
        <>
          {pending > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 dark:border-warning-500/30 dark:bg-warning-500/10">
              <p className="flex items-center gap-2.5 text-sm text-warning-800 dark:text-warning-300">
                <LuClipboardCheck className="h-5 w-5 shrink-0" />
                <span>
                  <strong>{pending === 1 ? "1 unos osoblja čeka" : `${pending} unosa osoblja čeka`}</strong> odobrenje za specifikaciju.
                </span>
              </p>
              <Button size="sm" onClick={openSpecification}>
                Pregledaj
              </Button>
            </div>
          )}
          <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
            <SpecificationSummaryCard
              specification={specification.data ? (billingPeriod.data ?? specification.data) : specification.data}
              isLoading={specification.isLoading || billingPeriod.isLoading}
              onOpen={openSpecification}
            />
            <div className="min-w-0 space-y-6">
              <PatientAppointments patientId={patient._id} canEdit={canSchedule} />
              {hasRole(role, CARE_ROLES) && (
                <FamilyStockSummary
                  patientId={patient._id}
                  onAdd={discharged ? undefined : () => setQuick("family")}
                  onOpenAll={() => setParams({ tab: "stock" }, { replace: true })}
                />
              )}
            </div>
          </div>
        </>
      )}

      {tab === "care" && <CareTab patient={patient} canEnter={hasRole(role, CARE_ENTRY_ROLES)} manager={manager} careOnly={role === "caregiver"} />}

      {tab === "stock" && hasRole(role, CARE_ROLES) && (
        // Porodične zalihe ovog korisnika: unos, stanje i (uprava) njegovi lekovi u rezervi — bez biranja pacijenta
        <FamilyStockPanel patientId={patient._id} patientName={patientName} manager={manager} canAdd={!discharged} />
      )}

      {tab === "medical" && hasRole(role, CLINICAL_ROLES) && (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
          <div className="min-w-0 space-y-6">
            <PatientReports patientId={patient._id} canWrite={role === "doctor" || role === "admin"} />
            {/* Izveštaji fizioterapeuta: doktor i sestre ih čitaju uz lekarske */}
            <PhysioReportsList patientId={patient._id} canWrite={false} />
          </div>
          <PatientAppointments patientId={patient._id} canEdit={canSchedule} />
        </div>
      )}

      {tab === "physio" && hasRole(role, PHYSIO_ROLES) && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
          <Card>
            <CardHeader title="Nova terapija" description="Redovna se ne naplaćuje; vanrednu odobrava uprava (cena iz cenovnika)." />
            <CardBody>
              {patient.dischargeDate ? (
                <EmptyState compact title="Pacijent je otpušten" description="Novi unosi više nisu mogući." />
              ) : (
                <PhysioEntryForm patientId={patient._id} />
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Fizikalna terapija" description="Šta je rađeno ovom pacijentu." />
            <CardBody>
              <EntryList patientId={patient._id} type={["physio"]} />
            </CardBody>
          </Card>
          <div className="lg:col-span-2">
            <PhysioReportsList patientId={patient._id} canWrite={(role === "physiotherapist" || role === "admin") && !patient.dischargeDate} />
          </div>
        </div>
      )}

      {tab === "social" && hasRole(role, SOCIAL_READ_ROLES) && (
        // Socijalni rad: dokumentacija (obrasci doma i stručni dokumenti), karton (podaci koji idu
        // u obrasce) i beleške — sekcija je u adresi (?tab=social&social=karton)
        <div className="space-y-5">
          <SocialSectionTabs value={socialSection} onChange={(v) => setParams({ tab: "social", social: v }, { replace: true })} />
          {socialSection === "documents" && (
            // Dosije bez bočne kolone: obrasci zauzimaju celu širinu (termini su u kalendaru)
            <div className="min-w-0 space-y-4">
                <DossierSwitch value={dossierPart} onChange={openDossier} />
                <SocialFormsPanel
                  key={dossierPart}
                  patientId={patient._id}
                  patientName={patientName}
                  canWrite={canWriteSocial && !discharged}
                  active={!discharged}
                  groups={dossierPart === "admission" ? ["admission"] : ["professional", "end"]}
                  title={dossierPart === "admission" ? "Prijem korisnika" : "Stručni postupak"}
                />
            </div>
          )}
          {socialSection === "profile" && (
            // Karton sa bočnim pregledom dosijea: šta je urađeno vidi se odmah, a klik vodi na obrazac
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              <SocialProfileCard patientId={patient._id} canWrite={canWriteSocial} />
              <aside className="xl:sticky xl:top-20" aria-label="Pregled dosijea">
                <DossierSummary
                  patientId={patient._id}
                  active={!discharged}
                  onOpen={openDossier}
                  onEdit={canWriteSocial ? (t, key) => setParams({ tab: "social", social: "profile", edit: t, ...(key ? { field: key } : {}) }, { replace: true }) : undefined}
                />
              </aside>
            </div>
          )}
          {socialSection === "notes" && <SocialCard patientId={patient._id} canWrite={canWriteSocial} onNew={() => setDialog("socialNote")} />}
        </div>
      )}

      {canEdit && <DischargeDialog open={dialog === "discharge"} onClose={close} patient={patient} />}
      {canEdit && patient.dischargeDate && <ReadmitDialog open={dialog === "readmit"} onClose={close} patient={patient} />}
      {canEdit && <AddPatientDialog open={dialog === "edit"} onClose={close} patient={patient} />}
      {canWriteSocial && <SocialNoteDialog open={dialog === "socialNote"} onClose={close} patientId={patient._id} />}
    </div>
  );
}
