import { useNavigate } from "react-router-dom";
import { ShieldX } from "lucide-react";
import { Button, EmptyState, PageHeader } from "../components/ui";

export function UnauthorizedPage() {
  const navigate = useNavigate();

  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Access control" title="Access restricted" description="Your current account does not have permission to view this page." />
      <div className="rounded-card border border-border bg-white card-shadow">
        <EmptyState
          icon={ShieldX}
          title="You don't have access to this area"
          description="Contact your organization administrator if you believe you need additional permissions."
          action={<Button variant="secondary" onClick={() => navigate("/dashboard")}>Return to dashboard</Button>}
        />
      </div>
    </section>
  );
}
