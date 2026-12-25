import { useSearchParams } from "react-router";
import PageHeader from "@shared/ui/page/PageHeader";
import { Card } from "@shared/ui/card/Card";
import Tabs from "@shared/ui/tabs/Tabs";
import SocialDeadlinesList from "@features/social/ui/SocialDeadlinesList";
import FormsLibrary from "@features/social/ui/FormsLibrary";
import { daysUntil, useSocialDeadlines } from "@features/social/dossier";

type View = "deadlines" | "forms";

// Socijalni rad: rokovi za procene i individualne planove i prazni obrasci doma.
export default function SocialPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "forms" ? "forms" : "deadlines";
  const deadlines = useSocialDeadlines();
  const dueSoon = (deadlines.data ?? []).filter((d) => daysUntil(d.due) <= 30).length;

  return (
    <>
      <PageHeader title="Socijalni karton" description="Rokovi za procene i individualne planove i prazni obrasci doma za štampu." />
      <div className="mb-4">
        <Tabs
          value={view}
          onChange={(v) => setParams(v === "deadlines" ? {} : { view: v }, { replace: true })}
          items={[
            { value: "deadlines", label: `Rokovi${dueSoon ? ` (${dueSoon})` : ""}` },
            { value: "forms", label: "Obrasci doma" },
          ]}
        />
      </div>

      {view === "forms" ? (
        <FormsLibrary />
      ) : (
        <Card>
          <SocialDeadlinesList />
        </Card>
      )}
    </>
  );
}
