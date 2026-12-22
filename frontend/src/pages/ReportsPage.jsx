import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { api } from "../api/client";
import { Badge, Button, DataTable, ErrorState, PageHeader, Select } from "../components/ui";
import { formatCurrency } from "../utils/currency";

const reportOptions = [
  ["sales", "Sales"],
  ["leads", "Leads"],
  ["revenue", "Revenue"],
  ["contracts", "Contracts"],
  ["customers", "Customers"],
  ["tickets", "Support tickets"],
  ["team", "Team performance"],
];

const reportColumns = [
  { key: "name", label: "Record" },
  { key: "status", label: "Status", render: (row) => <Badge>{row.status || "—"}</Badge> },
  { key: "amount", label: "Amount", render: (row) => row.amount === "" ? "—" : formatCurrency(row.amount, row.currency) },
  { key: "currency", label: "Currency", render: (row) => row.currency || "—" },
  { key: "createdAt", label: "Created", render: (row) => row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "—" },
];

function localDate(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function ReportsPage() {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [type, setType] = useState("sales");
  const [startDate, setStartDate] = useState(localDate(monthStart));
  const [endDate, setEndDate] = useState(localDate(today));
  const report = useQuery({
    queryKey: ["crm", "report", type, startDate, endDate],
    queryFn: async () => {
      const { data } = await api.get(`/crm/reports/${type}/json`, { params: { startDate, endDate } });
      return data.data;
    },
    enabled: Boolean(startDate && endDate && startDate <= endDate),
  });

  async function download(format) {
    try {
      const { data } = await api.get(`/crm/reports/${type}/${format}`, {
        params: { startDate, endDate },
        responseType: "blob",
      });
      const extension = format === "xlsx" ? "xlsx" : format;
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${type}-report-${startDate}-${endDate}.${extension}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error.response?.data?.message || "Report could not be downloaded.");
    }
  }

  return (
    <section className="space-y-5">
      <PageHeader eyebrow="Insights" title="Reports" description="Preview organization records for a selected period and export the results." />
      <section className="grid gap-3 rounded-card border border-border bg-white p-4 card-shadow sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Report" value={type} onChange={(event) => setType(event.target.value)}>
          {reportOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <label className="space-y-1.5 text-sm font-medium text-heading">
          Start date
          <input type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} className="min-h-11 w-full rounded-lg border border-border px-3 text-sm focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" />
        </label>
        <label className="space-y-1.5 text-sm font-medium text-heading">
          End date
          <input type="date" value={endDate} min={startDate} max={localDate(today)} onChange={(event) => setEndDate(event.target.value)} className="min-h-11 w-full rounded-lg border border-border px-3 text-sm focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" />
        </label>
        <div className="flex items-end gap-2">
          {["pdf", "xlsx", "csv"].map((format) => (
            <Button key={format} variant="secondary" size="sm" icon={Download} onClick={() => download(format)} disabled={!report.data}>
              {format.toUpperCase()}
            </Button>
          ))}
        </div>
      </section>
      {report.isError && <ErrorState title="Report preview could not be loaded" onRetry={() => report.refetch()} />}
      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <header className="border-b border-border px-4 py-4 sm:px-5">
          <h2 className="font-heading text-sm font-bold text-heading">{reportOptions.find(([value]) => value === type)?.[1]} report preview</h2>
          <p className="mt-1 text-xs text-secondary">{report.data?.total ?? "—"} matching records</p>
          {report.data?.totalsByCurrency?.length > 0 && (
            <p className="mt-2 text-xs text-secondary">
              Totals: {report.data.totalsByCurrency.map((item) => formatCurrency(item.amount, item.currency)).join(" · ")}
            </p>
          )}
        </header>
        {report.isPending ? <p role="status" className="p-5 text-sm text-secondary">Loading report…</p>
          : report.data?.items?.length ? <DataTable columns={reportColumns} rows={report.data.items} rowKey="id" />
            : <p className="p-8 text-center text-sm text-secondary">No records match this report and date range.</p>}
      </section>
    </section>
  );
}
