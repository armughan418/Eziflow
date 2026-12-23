function BrandLockup({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/images/logo.jpg"
        alt="Ezitech Workflow logo"
        className={`${compact ? "h-10 w-10" : "h-12 w-12"} rounded-lg object-cover ring-1 ring-white/25`}
      />
      <div>
        <p className="font-heading text-base font-bold tracking-tight text-white">Ezitech</p>
        <p className="text-xs text-white/75">Workflow</p>
      </div>
    </div>
  );
}

function CRMPreview() {
  return (
    <div aria-label="Illustrative CRM interface preview, not live account data" className="mt-10 max-w-[500px] rounded-xl border border-white/20 bg-white p-4 text-heading shadow-2xl shadow-blue-950/15 sm:p-5">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">Workspace preview</p>
          <p className="mt-1 font-heading text-sm font-bold text-heading">Sales overview</p>
        </div>
        <span className="rounded-md bg-primary-light px-2 py-1 text-[10px] font-semibold text-primary">ILLUSTRATION</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5 py-4">
        {["New leads", "In review", "Qualified"].map((stage, index) => (
          <div key={stage} className="rounded-lg border border-border p-2.5">
            <p className="text-[10px] font-medium text-secondary">{stage}</p>
            <div className={`mt-2 h-1.5 rounded-full ${index === 1 ? "w-3/4 bg-primary/70" : "w-1/2 bg-primary/30"}`} />
          </div>
        ))}
      </div>
      <div className="rounded-lg bg-app p-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold text-heading">Pipeline activity</p>
          <p className="text-[10px] text-secondary">Illustrative view</p>
        </div>
        <div className="flex h-20 items-end gap-2" aria-hidden="true">
          {[36, 54, 43, 74, 59, 88, 66, 94, 72, 81, 57, 91].map((height, index) => (
            <span
              key={index}
              className={`w-full rounded-t-sm ${index === 7 ? "bg-primary" : "bg-primary/25"}`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuthLayout({ title, description, children }) {
  return (
    <main className="min-h-dvh bg-white lg:grid lg:grid-cols-[45%_55%]">
      <aside className="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-primary px-10 py-9 text-white lg:flex xl:px-14 xl:py-11">
        <BrandLockup />
        <div className="mx-auto w-full max-w-[540px] py-10">
          <p className="inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90">
            A clearer view of your business
          </p>
          <h2 className="mt-5 max-w-lg font-heading text-3xl font-bold leading-tight tracking-tight xl:text-[38px]">
            Stronger customer relationships start here.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/80">
            Bring your teams, opportunities and customer conversations into one secure workspace.
          </p>
          <CRMPreview />
        </div>
        <p className="text-xs text-white/70">A secure workspace for your organization</p>
      </aside>

      <section className="flex min-h-dvh flex-col items-center justify-center px-5 py-8 sm:px-8 sm:py-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-9 lg:hidden">
            <BrandLockup compact />
          </div>
          <div className="mb-7">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.13em] text-primary">Secure workspace</p>
            <h1 className="font-heading text-[26px] font-bold tracking-tight text-heading sm:text-[30px]">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-secondary">{description}</p>
          </div>
          {children}
          <p className="mt-8 text-center text-xs text-secondary">
            Protected access for your Ezitech Workflow organization
          </p>
        </div>
      </section>
    </main>
  );
}

export function AuthShell(props) {
  return <AuthLayout {...props} />;
}
