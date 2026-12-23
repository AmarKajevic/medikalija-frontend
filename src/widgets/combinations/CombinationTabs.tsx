import { useNavigate } from "react-router";
import { useAuth } from "@app/providers/AuthContext";
import { paths } from "@app/paths";
import Tabs from "@shared/ui/tabs/Tabs";

type Kind = "items" | "analyses";

// Kombinacije na jednoj stranici: "Kombinacije stavki" (administrator) i "Kombinacije analiza" (uprava).
// Svaka kartica ima svoju adresu; ko vidi samo jednu vrstu, ne vidi kartice.
export default function CombinationTabs({ value }: { value: Kind }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  if (user?.role !== "admin") return null;
  return (
    <Tabs
      className="mb-6"
      value={value}
      onChange={(k) => navigate(k === "items" ? paths.bundles : paths.combinations)}
      items={[
        { value: "items", label: "Kombinacije stavki" },
        { value: "analyses", label: "Kombinacije analiza" },
      ]}
    />
  );
}
