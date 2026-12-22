import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarClock,
  CircleDollarSign,
  ContactRound,
  Target,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, DataTable, EmptyState, ErrorState, PageHeader, Select, StatCard } from "../components/ui";
import { useCurrentUser } from "../features/auth/hooks";
import { api } from "../api/client";
import { formatCurrency } from "../utils/currency";

const rangeLabels = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
};

const metricIcons = [CircleDollarSign, ContactRound, UsersRound, BriefcaseBusiness];
const tooltipStyle = {
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  boxShadow: "0 8px 24px rgb(15 23 42 / 10%)",
  fontSize: "12px",
};

function ChartPanel({ title, description, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-card border border-border bg-white p-4 card-shadow sm:p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="font-heading text-sm font-bold text-heading">{title}</h2>
        {description && <p className="mt-1 text-xs text-secondary">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function DemoEmpty({ title }) {
  return (
    <EmptyState
      icon={Activity}
      title={title}
      description="There is no CRM activity to show for this period yet."
      className="min-h-[250px]"
    />
  );
}

function LeadIdentity({ lead }) {
  const initials = lead.name.split(" ").map((part) => part[0]).slice(0, 2).join("");
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-light text-[10px] font-bold text-primary">
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-heading">{lead.name}</span>
        <span className="block truncate text-xs text-secondary">{lead.company}</span>
      </span>
    </div>
  );
}

function RecentLeads({ leads }) {
  const columns = [
    { key: "name", label: "Lead", render: (lead) => <LeadIdentity lead={lead} /> },
    { key: "source", label: "Source", render: (lead) => <span className="text-secondary">{lead.source}</span> },
    {
      key: "status",
      label: "Status",
      render: (lead) => <Badge tone={lead.status === "Qualified" ? "success" : lead.status === "Contacted" ? "primary" : "neutral"}>{lead.status}</Badge>,
    },
    { key: "date", label: "Added", render: (lead) => <span className="whitespace-nowrap text-xs text-secondary">{lead.date}</span> },
  ];

  return (
    <>
      <div className="hidden sm:block">
        <DataTable columns={columns} rows={leads} rowKey="id" />
      </div>
      <div className="divide-y divide-border sm:hidden">
        {leads.map((lead) => (
          <div key={lead.id} className="space-y-2.5 py-3.5 first:pt-1 last:pb-1">
            <div className="flex items-center justify-between gap-2">
              <LeadIdentity lead={lead} />
              <Badge tone={lead.status === "Qualified" ? "success" : lead.status === "Contacted" ? "primary" : "neutral"}>{lead.status}</Badge>
            </div>
            <div className="flex justify-between pl-10 text-xs text-secondary">
              <span>{lead.source}</span><span>{lead.date}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function DashboardPage() {
  const { data: user } = useCurrentUser();
  const [range, setRange] = useState("30d");
  const firstName = user?.firstName || "there";
  const liveSummary = useQuery({
    queryKey: ["crm", "dashboard-analytics", range],
    queryFn: async () => {
      const { data: response } = await api.get("/crm/dashboard/analytics", { params: { range } });
      return response.data;
    },
  });
  const data = liveSummary.data;
  const rangeData = data;
  const liveMetrics = data?.metrics?.map((metric) => ({
    ...metric,
    value: Array.isArray(metric.value)
      ? metric.value.map((item) => formatCurrency(item.amount, item.currency)).join(" · ") || "—"
      : Number(metric.value).toLocaleString(),
    comparison: Array.isArray(metric.comparison)
      ? `Previous: ${metric.comparison.map((item) => formatCurrency(item.amount, item.currency)).join(" · ") || "—"}`
      : metric.comparison,
  }));
  const sourceColors = ["#246be0", "#16a34a", "#f59e0b", "#7c3aed", "#0891b2", "#64748b"];
  const leadSources = data?.leadSources.map((source, index) => ({ ...source, color: sourceColors[index % sourceColors.length] }));

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="Overview"
        title={`Good ${getGreeting()}, ${firstName}`}
        description="A clear view of your customer relationships and team activity."
        action={
          <Select
            aria-label="Dashboard date range"
            value={range}
            onChange={(event) => setRange(event.target.value)}
            className="min-w-40"
          >
            {Object.entries(rangeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        }
      />
      {liveSummary.isPending && <p role="status" className="text-sm text-secondary">Loading live CRM dashboard…</p>}
      {liveSummary.isError && <ErrorState title="CRM analytics could not be loaded" onRetry={() => liveSummary.refetch()} />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(liveMetrics || [
          { title: "Total revenue", value: "—" },
          { title: "Total leads", value: "—" },
          { title: "Total customers", value: "—" },
          { title: "Active deals", value: "—" },
        ]).map((metric, index) => (
          <StatCard
            key={metric.title}
            title={metric.title}
            value={metric.value}
            change={metric.change}
            comparison={metric.comparison}
            icon={metricIcons[index]}
            accent={["blue", "violet", "green", "amber"][index]}
          />
        ))}
      </div>
      {data && (
        <p className="rounded-lg border border-border bg-white px-4 py-3 text-xs text-secondary">
          Weighted forecast for deals expected to close this month: <span className="font-semibold text-heading">{data.forecast?.length ? data.forecast.map((item) => formatCurrency(item.amount, item.currency)).join(" · ") : "—"}</span>
          <span className="mx-2 text-slate-300">|</span>
          Lead conversion: <span className="font-semibold text-heading">{data.leadConversionRate || 0}%</span>
          <span className="mx-2 text-slate-300">|</span>
          Customer retention: <span className="font-semibold text-heading">{data.customerRetentionRate || 0}%</span>
        </p>
      )}

      <div className="grid min-w-0 gap-4 xl:grid-cols-12">
        {rangeData?.revenue?.length ? rangeData.revenue.map((series, index) => (
          <ChartPanel key={series.currency} title={`Recorded revenue · ${series.currency}`} description={`${rangeLabels[range]} · recorded payments in ${series.currency}`} className="xl:col-span-6">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={series.points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id={`revenueFill-${series.currency}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={index % 2 ? "#16a34a" : "#246be0"} stopOpacity={0.19} />
                    <stop offset="95%" stopColor={index % 2 ? "#16a34a" : "#246be0"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#edf1f7" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(value) => formatCurrency(value, series.currency)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(value, series.currency), series.currency]} />
                <Area type="monotone" dataKey="amount" name={`Recorded payments (${series.currency})`} stroke={index % 2 ? "#16a34a" : "#246be0"} strokeWidth={2.5} fill={`url(#revenueFill-${series.currency})`} activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartPanel>
        )) : <ChartPanel title="Recorded revenue" description="Manually recorded payments"><DemoEmpty title="Revenue overview unavailable" /></ChartPanel>}

        <ChartPanel title="Sales funnel" description="Opportunities by current stage" className="xl:col-span-4">
          {data?.funnel?.some((stage) => stage.value > 0) ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.funnel} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#edf1f7" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="stage" axisLine={false} tickLine={false} width={90} tick={{ fill: "#64748b", fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Opportunities" fill="#246be0" radius={[0, 5, 5, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          ) : <DemoEmpty title="Sales funnel unavailable" />}
        </ChartPanel>

        <ChartPanel title="Lead sources" description="Share of inbound leads" className="xl:col-span-4">
          {leadSources?.length ? (
            <div className="grid items-center gap-2 sm:grid-cols-[1fr_1fr]">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={leadSources} dataKey="value" nameKey="name" innerRadius={56} outerRadius={78} paddingAngle={3} stroke="white" strokeWidth={3}>
                    {leadSources.map((source) => <Cell key={source.name} fill={source.color} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${value}%`, "Share"]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-3">
                {leadSources.map((source) => (
                  <div key={source.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-secondary">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: source.color }} />
                      <span className="truncate">{source.name}</span>
                    </span>
                    <span className="font-semibold text-heading">{source.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <DemoEmpty title="Lead source data unavailable" />}
        </ChartPanel>

        <ChartPanel title="Team performance" description="Won opportunities by assigned employee" className="xl:col-span-8">
          {data?.teamPerformance?.length ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={data.teamPerformance} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={5}>
                <CartesianGrid stroke="#edf1f7" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="won" name="Won" fill="#246be0" radius={[4, 4, 0, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          ) : <DemoEmpty title="Team performance unavailable" />}
        </ChartPanel>
        <ChartPanel title="Client acquisition trends" description="New customer records by month" className="xl:col-span-12">
          {data?.acquisitionTrends?.some((month) => month.customers > 0) ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.acquisitionTrends} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#edf1f7" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="customers" name="New customers" fill="#246be0" radius={[4, 4, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          ) : <DemoEmpty title="Customer acquisition data unavailable" />}
        </ChartPanel>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-12">
        <section className="min-w-0 overflow-hidden rounded-card border border-border bg-white card-shadow xl:col-span-8">
          <PanelHeading title="Recent leads" description="The latest prospect activity" action={<Link to="/crm/leads" className="text-xs font-semibold text-primary hover:text-primary-hover">View leads</Link>} />
          {data?.recentLeads?.length ? <div className="px-4 pb-4 sm:px-0 sm:pb-0"><RecentLeads leads={data.recentLeads} /></div> : <DemoEmpty title="No recent leads yet" />}
        </section>

        <section className="rounded-card border border-border bg-white p-4 card-shadow sm:p-5 xl:col-span-4">
          <PanelHeading title="Upcoming follow-ups" description="Your next scheduled touchpoints" icon={CalendarClock} />
          {data?.followUps?.length ? (
            <div className="mt-4 space-y-3">
              {data.followUps.map((followUp) => (
                <article key={followUp.id} className="flex gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                  <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-heading">{followUp.name}</p>
                      {followUp.priority === "High" && <Badge tone="warning">Priority</Badge>}
                    </div>
                    <p className="truncate text-xs text-secondary">{followUp.task} · {followUp.company}</p>
                    <p className="mt-1 text-[11px] font-medium text-primary">{followUp.time}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : <DemoEmpty title="No scheduled follow-ups" />}
        </section>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <section className="rounded-card border border-border bg-white p-4 card-shadow sm:p-5">
          <PanelHeading title="Recent deals" description="Latest opportunities in the pipeline" icon={Target} />
          {data?.recentDeals?.length ? (
            <div className="mt-4 divide-y divide-border">
              {data.recentDeals.map((deal) => (
                <article key={deal.id} className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-heading">{deal.title}</p>
                    <p className="mt-0.5 truncate text-xs text-secondary">{deal.company} · {deal.owner}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <Badge tone={deal.stage === "negotiation" ? "warning" : "primary"}>{deal.stage.replaceAll("_", " ")}</Badge>
                    <span className="min-w-20 text-right text-sm font-semibold text-heading">{formatCurrency(deal.value, deal.currency)}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : <DemoEmpty title="No recent deals yet" />}
        </section>

        <section className="rounded-card border border-border bg-white p-4 card-shadow sm:p-5">
          <PanelHeading title="Recent activity" description="A snapshot of team updates" icon={Activity} />
          {data?.activities?.length ? (
            <div className="mt-4 space-y-4">
              {data.activities.map((activity) => (
                <article key={activity.id} className="flex gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm leading-5 text-heading"><span className="font-semibold">{activity.actor}</span> {activity.action} {activity.target && <span className="font-semibold">{activity.target}</span>}</p>
                    <p className="mt-1 text-xs text-secondary">{activity.time}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : <DemoEmpty title="No recent activity yet" />}
        </section>
      </div>
    </section>
  );
}

function PanelHeading({ title, description, action, icon: Icon }) {
  return (
    <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />}
        <div className="min-w-0">
          <h2 className="font-heading text-sm font-bold text-heading">{title}</h2>
          {description && <p className="mt-1 text-xs text-secondary">{description}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}
