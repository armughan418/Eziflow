import { ArrowLeft, CircleHelp, Construction } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Badge, Button, EmptyState, PageHeader } from "../components/ui";

const moduleNames = {
  leads: "Leads",
  customers: "Customers",
  "sales-pipeline": "Sales Pipeline",
  quotations: "Quotations",
  contracts: "Contracts",
  projects: "Projects",
  communication: "Communication",
  "support-tickets": "Support Tickets",
  analytics: "Analytics",
  reports: "Reports",
  "roles-and-permissions": "Roles & Permissions",
  settings: "Settings",
};

export function ComingSoonPage() {
  const { module } = useParams();
  const navigate = useNavigate();
  const title = moduleNames[module] || "CRM module";

  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Workspace"
        title={title}
        description="This area is part of the Ezitech Workflow workspace."
        action={<Badge tone="primary">Coming soon</Badge>}
      />
      <div className="rounded-card border border-border bg-white card-shadow">
        <EmptyState
          icon={Construction}
          title={`${title} is being prepared`}
          description="This module is not connected to live CRM data or actions yet. Your existing account and security features remain available."
          action={<Button icon={ArrowLeft} variant="secondary" onClick={() => navigate("/dashboard")}>Back to dashboard</Button>}
        />
      </div>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-secondary">
        <CircleHelp size={14} aria-hidden="true" />
        This section is intentionally not interactive yet.
      </p>
    </section>
  );
}
