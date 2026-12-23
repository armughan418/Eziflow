import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowRight, Calendar, Check, Eye, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import { formatCurrency } from "../utils/currency";
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dropdown,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonLoader,
} from "../components/ui";

const moduleConfig = {
  leads: {
    title: "Leads",
    description: "Capture, qualify and follow up with potential customers.",
    createLabel: "Add lead",
    nameField: "name",
    statusOptions: ["new", "contacted", "qualified", "proposal", "converted", "lost"],
  },
  customers: {
    title: "Customers",
    description: "Manage customer profiles and organization relationships.",
    createLabel: "Add customer",
    nameField: "name",
    statusOptions: ["active", "inactive"],
  },
  deals: {
    title: "Sales Pipeline",
    description: "Track opportunities from prospecting through closing.",
    createLabel: "Add deal",
    nameField: "title",
    statusOptions: ["prospecting", "qualification", "proposal", "negotiation", "won", "lost"],
  },
  quotations: {
    title: "Quotations",
    description: "Create and manage customer quotations.",
    createLabel: "Add quotation",
    nameField: "title",
    statusOptions: ["draft", "sent", "accepted", "rejected", "expired"],
  },
  contracts: {
    title: "Contracts",
    description: "Maintain customer contract records and lifecycle status.",
    createLabel: "Add contract",
    nameField: "title",
    statusOptions: ["draft", "active", "completed", "terminated", "expired"],
  },
  projects: {
    title: "Projects",
    description: "Coordinate projects, budgets, owners and delivery progress.",
    createLabel: "Add project",
    nameField: "name",
    statusOptions: ["planned", "active", "on_hold", "completed", "cancelled"],
  },
  tickets: {
    title: "Support Tickets",
    description: "Organize customer issues and support assignments.",
    createLabel: "Add ticket",
    nameField: "subject",
    statusOptions: ["open", "pending", "resolved", "closed"],
  },
  communications: {
    title: "Communication",
    description: "Record calls, meetings, emails and team notes.",
    createLabel: "Add communication",
    nameField: "subject",
    statusOptions: ["draft", "scheduled", "completed", "cancelled"],
  },
};

function formatLabel(value = "") {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function requiredFields(resource) {
  if (resource === "leads") return [
    { name: "name", label: "Lead name", type: "text", required: true },
    { name: "company", label: "Company", type: "text" },
    { name: "email", label: "Email", type: "email" },
    { name: "phone", label: "Phone", type: "tel" },
    { name: "value", label: "Potential value", type: "number", min: "0", step: "0.01" },
    { name: "currency", label: "Currency (ISO code)", type: "text", maxLength: 3 },
  ];
  if (resource === "customers") return [
    { name: "name", label: "Customer name", type: "text", required: true },
    { name: "company", label: "Company", type: "text" },
    { name: "email", label: "Email", type: "email" },
    { name: "phone", label: "Phone", type: "tel" },
  ];
  if (resource === "deals") return [
    { name: "title", label: "Deal title", type: "text", required: true },
    { name: "value", label: "Deal value", type: "number", min: "0", step: "0.01", required: true },
    { name: "currency", label: "Currency (ISO code)", type: "text", maxLength: 3 },
  ];
  if (resource === "quotations") return [
    { name: "title", label: "Quotation title", type: "text", required: true },
  ];
  if (resource === "contracts") return [
    { name: "contractNumber", label: "Contract number", type: "text", required: true },
    { name: "title", label: "Contract title", type: "text", required: true },
    { name: "value", label: "Contract value", type: "number", min: "0", step: "0.01", required: true },
    { name: "currency", label: "Currency (ISO code)", type: "text", maxLength: 3 },
  ];
  if (resource === "projects") return [
    { name: "name", label: "Project name", type: "text", required: true },
    { name: "code", label: "Project code", type: "text", required: true },
    { name: "budget", label: "Budget", type: "number", min: "0", step: "0.01" },
    { name: "currency", label: "Currency (ISO code)", type: "text", maxLength: 3 },
  ];
  if (resource === "tickets") return [
    { name: "subject", label: "Ticket subject", type: "text", required: true },
  ];
  return [{ name: "subject", label: "Subject", type: "text", required: true }];
}

function ticketFields(resource) {
  if (resource === "tickets") return [{ name: "description", label: "Description", multiline: true, required: true }];
  if (resource === "communications") return [{ name: "message", label: "Message", multiline: true, required: true }];
  if (resource === "customers") return [{ name: "address", label: "Address", multiline: true }];
  if (resource === "projects") return [{ name: "description", label: "Description", multiline: true }];
  return [{ name: "notes", label: "Notes", multiline: true }];
}

export function CrmModulePage() {
  const { module } = useParams();
  const [searchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const recordId = searchParams.get("recordId") || "";
  const resource = module === "sales-pipeline" ? "deals" : module;
  const notificationRecord = useQuery({
    queryKey: ["crm", "notification-record", resource, recordId],
    queryFn: async () => {
      const { data } = await api.get(`/crm/${resource}/${recordId}`);
      return data.data.item;
    },
    enabled: Boolean(recordId && moduleConfig[resource]),
  });
  const recordSearch = resource === "deals"
    ? notificationRecord.data?.title
    : resource === "communications" ? notificationRecord.data?.subject : "";
  const initialSearch = search || recordSearch || "";
  return (
    <CrmModuleContent
      key={`${module}:${initialSearch}:${recordId}:${notificationRecord.data?._id || "loading"}`}
      module={module}
      initialSearch={initialSearch}
      initialRecord={notificationRecord.data}
      notificationError={notificationRecord.error}
    />
  );
}

function CrmModuleContent({ module, initialSearch, initialRecord, notificationError }) {
  const queryClient = useQueryClient();
  const resource = module === "sales-pipeline" ? "deals" : module;
  const config = moduleConfig[resource];
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState(null);
  const [detailProject, setDetailProject] = useState(resource === "projects" ? initialRecord || null : null);
  const [detailTicket, setDetailTicket] = useState(resource === "tickets" ? initialRecord || null : null);
  const [detailContract, setDetailContract] = useState(resource === "contracts" ? initialRecord || null : null);
  const [detailQuotation, setDetailQuotation] = useState(resource === "quotations" ? initialRecord || null : null);
  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [handoverDeal, setHandoverDeal] = useState(null);
  const [handoverForm, setHandoverForm] = useState({ projectManager: "", teamMembers: [] });
  const [milestoneForm, setMilestoneForm] = useState({ title: "", description: "", dueDate: "" });
  const [projectTeam, setProjectTeam] = useState([]);
  const [kanbanView, setKanbanView] = useState(false);
  const [businessDialog, setBusinessDialog] = useState(null);
  const [businessNote, setBusinessNote] = useState("");
  const [businessDate, setBusinessDate] = useState("");
  const [templateManagerOpen, setTemplateManagerOpen] = useState(false);
  const [templateDraft, setTemplateDraft] = useState({ name: "", body: "", isActive: true });
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [detailCustomer, setDetailCustomer] = useState(resource === "customers" ? initialRecord || null : null);
  const [detailLead, setDetailLead] = useState(resource === "leads" ? initialRecord || null : null);
  const [editLead, setEditLead] = useState(null);
  const [leadForm, setLeadForm] = useState({});
  const [contactForm, setContactForm] = useState({ name: "", title: "", email: "", phone: "", isPrimary: false });
  const [paymentForm, setPaymentForm] = useState({ amount: "", currency: "", method: "bank_transfer", notes: "" });
  const [form, setForm] = useState({});
  const [formError, setFormError] = useState("");

  const workspaceSettings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await api.get("/settings");
      return data.data;
    },
  });
  const defaultCurrency = workspaceSettings.data?.organization?.defaultCurrency || "USD";

  const records = useQuery({
    queryKey: ["crm", resource, { search, status, page }],
    queryFn: async () => {
      const params = { page, limit: resource === "deals" ? 100 : 10, search };
      if (status !== "all") params.status = status;
      const { data } = await api.get(`/crm/${resource}`, { params });
      return data.data;
    },
  });
  const workflowAction = useMutation({
    mutationFn: async ({ path, method = "post", payload }) => api[method](path, payload),
    onSuccess: async () => {
      await Promise.all([
        records.refetch(),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "customer-details"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "project-details"] }),
      ]);
      toast.success("CRM action completed");
    },
    onError: (error) => toast.error(error.response?.data?.message || "The CRM action could not be completed."),
  });
  const saveContact = useMutation({
    mutationFn: (contacts) => api.put(`/crm/customers/${detailCustomer._id}/contacts`, { contacts }),
    onSuccess: async () => {
      setContactForm({ name: "", title: "", email: "", phone: "", isPrimary: false });
      await queryClient.invalidateQueries({ queryKey: ["crm", "customer-details", detailCustomer?._id] });
      toast.success("Customer contact added");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Customer contact could not be saved."),
  });
  const uploadDocument = useMutation({
    mutationFn: (file) => {
      const body = new FormData();
      body.append("document", file);
      return api.post(`/crm/customers/${detailCustomer._id}/documents`, body, { headers: { "Content-Type": "multipart/form-data" } });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["crm", "customer-details", detailCustomer?._id] });
      toast.success("Customer document uploaded");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Customer document could not be uploaded."),
  });
  const recordPayment = useMutation({
    mutationFn: () => api.post("/crm/payments", {
      ...paymentForm,
      currency: paymentForm.currency || defaultCurrency,
      amount: Number(paymentForm.amount),
      customer: detailCustomer._id,
    }),
    onSuccess: async () => {
      setPaymentForm({ amount: "", currency: "", method: "bank_transfer", notes: "" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["crm", "customer-details", detailCustomer?._id] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-summary"] }),
      ]);
      toast.success("Payment recorded");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Payment could not be recorded."),
  });
  const signedContractUpload = useMutation({
    mutationFn: ({ id, file }) => {
      const body = new FormData();
      body.append("document", file);
      body.append("signed", "true");
      return api.post(`/crm/contracts/${id}/documents`, body, { headers: { "Content-Type": "multipart/form-data" } });
    },
    onSuccess: () => toast.success("Signed contract uploaded"),
    onError: (error) => toast.error(error.response?.data?.message || "Signed contract could not be uploaded."),
  });
  const customers = useQuery({
    queryKey: ["crm", "customers", "relationship-options"],
    queryFn: async () => {
      const { data } = await api.get("/crm/customers", { params: { limit: 100 } });
      return data.data?.items || [];
    },
    enabled: ["quotations", "deals", "contracts", "projects", "tickets", "communications"].includes(resource),
  });
  const leads = useQuery({
    queryKey: ["crm", "leads", "communication-options"],
    queryFn: async () => {
      const { data } = await api.get("/crm/leads", { params: { limit: 100 } });
      return data.data?.items || [];
    },
    enabled: resource === "communications",
  });
  const employees = useQuery({
    queryKey: ["crm", "employees", "assignable"],
    queryFn: async () => {
      const { data } = await api.get("/crm/employees/assignable");
      return data.data?.items || [];
    },
    enabled: ["leads", "deals", "projects", "tickets"].includes(resource),
  });
  const pipelineAnalytics = useQuery({
    queryKey: ["crm", "pipeline-analytics"],
    queryFn: async () => {
      const { data } = await api.get("/crm/dashboard/analytics", { params: { range: "30d" } });
      return data.data;
    },
    enabled: resource === "deals",
  });
  const projectDetails = useQuery({
    queryKey: ["crm", "project-details", detailProject?._id],
    queryFn: async () => {
      const { data } = await api.get(`/crm/projects/${detailProject._id}`);
      return data.data.item;
    },
    enabled: Boolean(detailProject?._id),
  });
  const contractTemplates = useQuery({
    queryKey: ["crm", "contract-templates"],
    queryFn: async () => {
      const { data } = await api.get("/crm/contracts/templates");
      return data.data.items || [];
    },
    enabled: resource === "contracts",
  });
  const saveProjectTeam = useMutation({
    mutationFn: ({ id, teamMembers }) => api.patch(`/crm/projects/${id}`, { teamMembers }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["crm", "project-details", detailProject?._id] }),
        records.refetch(),
      ]);
      toast.success("Project team updated");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Project team could not be updated."),
  });
  const createMilestone = useMutation({
    mutationFn: ({ id, payload }) => api.post(`/crm/projects/${id}/milestones`, payload),
    onSuccess: async () => {
      setMilestoneForm({ title: "", description: "", dueDate: "" });
      await queryClient.invalidateQueries({ queryKey: ["crm", "project-details", detailProject?._id] });
      toast.success("Milestone added");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Milestone could not be added."),
  });
  const updateMilestone = useMutation({
    mutationFn: ({ projectId, milestoneId, status: nextStatus }) => api.patch(`/crm/projects/${projectId}/milestones/${milestoneId}`, { status: nextStatus }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["crm", "project-details", detailProject?._id] });
      toast.success("Milestone updated");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Milestone could not be updated."),
  });
  const handoverProject = useMutation({
    mutationFn: ({ dealId, payload }) => api.post(`/crm/deals/${dealId}/project-handover`, payload),
    onSuccess: async () => {
      setHandoverDeal(null);
      setHandoverForm({ projectManager: "", teamMembers: [] });
      await Promise.all([
        records.refetch(),
        queryClient.invalidateQueries({ queryKey: ["crm", "projects"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-analytics"] }),
      ]);
      toast.success("Won deal handed over to the project team");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Project handover could not be completed."),
  });
  const saveContractTemplate = useMutation({
    mutationFn: () => editingTemplateId
      ? api.patch(`/crm/contracts/templates/${editingTemplateId}`, templateDraft)
      : api.post("/crm/contracts/templates", templateDraft),
    onSuccess: async () => {
      setTemplateDraft({ name: "", body: "", isActive: true });
      setEditingTemplateId(null);
      await contractTemplates.refetch();
      toast.success("Contract template saved");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Contract template could not be saved."),
  });
  const archiveContractTemplate = useMutation({
    mutationFn: (template) => api.patch(`/crm/contracts/templates/${template._id}`, {
      name: template.name,
      body: template.body,
      isActive: false,
    }),
    onSuccess: async () => {
      await contractTemplates.refetch();
      toast.success("Contract template archived");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Contract template could not be archived."),
  });
  const customerDetails = useQuery({
    queryKey: ["crm", "customer-details", detailCustomer?._id],
    queryFn: async () => {
      const { data } = await api.get(`/crm/customers/${detailCustomer._id}/related`);
      return data.data;
    },
    enabled: Boolean(detailCustomer?._id),
  });
  const leadDetails = useQuery({
    queryKey: ["crm", "lead-details", detailLead?._id],
    queryFn: async () => {
      const [leadResponse, activityResponse] = await Promise.all([
        api.get(`/crm/leads/${detailLead._id}`),
        api.get(`/crm/leads/${detailLead._id}/timeline`),
      ]);
      return { lead: leadResponse.data.data.item, activities: activityResponse.data.data.items };
    },
    enabled: Boolean(detailLead?._id),
  });
  const updateLead = useMutation({
    mutationFn: ({ id, payload }) => api.patch(`/crm/leads/${id}`, payload),
    onSuccess: async () => {
      setEditLead(null);
      setLeadForm({});
      await Promise.all([
        records.refetch(),
        queryClient.invalidateQueries({ queryKey: ["crm", "lead-details", editLead?._id] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-summary"] }),
      ]);
      toast.success("Lead updated");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Lead could not be updated."),
  });
  const updateRecord = useMutation({
    mutationFn: ({ id, payload }) => resource === "quotations"
      ? api.patch(`/crm/quotations/${id}/workflow`, payload)
      : api.patch(`/crm/${resource}/${id}`, payload),
    onSuccess: async () => {
      setEditItem(null);
      setEditForm({});
      await Promise.all([
        records.refetch(),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["crm", "dashboard-analytics"] }),
      ]);
      toast.success(`${config.title.replace(/s$/, "")} updated`);
    },
    onError: (error) => toast.error(error.response?.data?.message || "The record could not be updated."),
  });

  const createRecord = useMutation({
    mutationFn: (payload) => api.post(resource === "quotations" ? "/crm/quotations/workflow" : resource === "communications" ? "/crm/communications/workflow" : `/crm/${resource}`, payload),
    onSuccess: async () => {
      setCreateOpen(false);
      setForm({});
      setFormError("");
      await records.refetch();
      toast.success(`${config.title} record created`);
    },
    onError: (error) => setFormError(error.response?.data?.message || "The record could not be created."),
  });

  const deleteRecord = useMutation({
    mutationFn: (itemId) => api.delete(`/crm/${resource}/${itemId}`),
    onSuccess: async () => {
      setDeleteItem(null);
      await records.refetch();
      toast.success(`${config.title} record archived`);
    },
  });

  const items = records.data?.items || [];
  const pageCount = records.data?.pages || 1;

  const columns = [
    {
      key: "name",
      label: config.title.replace(/s$/, ""),
      render: (item) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-heading">{item[config.nameField] || "Untitled"}</p>
          <p className="mt-0.5 truncate text-xs text-secondary">
            {item.company || item.customer?.company || item.quotationNumber || item.contractNumber || item.code || "CRM record"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (item) => (
        <div className="space-y-1">
          <Badge tone={["converted", "active", "won", "accepted", "completed", "resolved"].includes(resource === "deals" ? item.stage : item.status) ? "success" : "primary"}>
            {formatLabel((resource === "deals" ? item.stage : item.status) || "new")}
          </Badge>
          {resource === "tickets" && item.isOverdue && <Badge tone="danger">SLA overdue</Badge>}
          {resource === "tickets" && <span className="block text-xs text-secondary">{formatLabel(item.priority)} priority</span>}
        </div>
      ),
    },
    {
      key: "owner",
      label: "Owner",
      render: (item) => {
        const owner = item.assignedTo || item.projectManager;
        return owner ? (
          <div className="flex items-center gap-2">
            <Avatar firstName={owner.firstName} lastName={owner.lastName} size="sm" />
            <span className="truncate text-xs text-secondary">{owner.firstName} {owner.lastName}</span>
          </div>
        ) : <span className="text-xs text-secondary">Unassigned</span>;
      },
    },
    {
      key: "amount",
      label: "Value",
      render: (item) => {
        const amount = item.value ?? item.amount ?? item.budget;
        return (
          <div>
            <span className="font-semibold text-heading">{amount != null ? formatCurrency(amount, item.currency || defaultCurrency) : "—"}</span>
            {resource === "deals" && <span className="block text-xs text-secondary">Forecast: {formatCurrency(item.expectedRevenue || 0, item.currency || defaultCurrency)}</span>}
          </div>
        );
      },
    },
    {
      key: "actions",
      label: "",
      render: (item) => (
        <div className="flex flex-wrap items-center gap-2">
          {renderBusinessActions(item)}
          {!["leads", "quotations"].includes(resource) && <Button variant="secondary" size="sm" onClick={() => openEditRecord(item)}>Edit</Button>}
          {resource !== "leads" && (
            <Button
              variant="subtle"
              size="sm"
              onClick={() => setDeleteItem(item)}
              className="text-danger"
              aria-label={`Archive ${item[config.nameField] || "record"}`}
            >
              Archive
            </Button>
          )}
        </div>
      ),
    },
  ];

  function updateForm(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function submitCreate(event) {
    event.preventDefault();
    setFormError("");
    const payload = { ...form };
    ["value", "amount", "budget", "progress"].forEach((field) => {
      if (payload[field] !== undefined && payload[field] !== "") payload[field] = Number(payload[field]);
    });
    if (["leads", "deals", "contracts", "projects"].includes(resource)) payload.currency = payload.currency || defaultCurrency;
    if (resource === "quotations") {
      payload.currency = payload.currency || defaultCurrency;
      payload.items = (payload.items || []).map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }));
      payload.discountPercent = Number(payload.discountPercent || 0);
      payload.taxPercent = Number(payload.taxPercent || 0);
      if (payload.validUntil) payload.validUntil = new Date(`${payload.validUntil.slice(0, 10)}T23:59:59`).toISOString();
    }
    if (resource === "communications") {
      delete payload.status;
      if (payload.scheduledAt) payload.scheduledAt = new Date(payload.scheduledAt).toISOString();
    }
    if (resource === "deals") {
      if (payload.probability !== undefined && payload.probability !== "") payload.probability = Number(payload.probability);
      if (payload.expectedCloseDate) payload.expectedCloseDate = new Date(payload.expectedCloseDate).toISOString();
    }
    if (resource === "contracts" || resource === "projects") {
      ["startDate", "endDate"].forEach((field) => {
        if (payload[field]) payload[field] = new Date(`${payload[field]}T00:00:00`).toISOString();
      });
    }
    if (resource === "leads" && payload.followUpAt) payload.followUpAt = new Date(payload.followUpAt).toISOString();
    if (["leads", "deals", "tickets"].includes(resource)) delete payload.status;
    createRecord.mutate(payload);
  }

  function openEditRecord(item) {
    const values = {};
    requiredFields(resource).forEach(({ name }) => {
      values[name] = item[name] ?? (name === "currency" ? defaultCurrency : "");
    });
    ticketFields(resource).forEach(({ name }) => {
      values[name] = item[name] ?? "";
    });
    if (resource === "deals") {
      values.probability = item.probability ?? 0;
      values.expectedCloseDate = item.expectedCloseDate
        ? new Date(new Date(item.expectedCloseDate).getTime() - new Date(item.expectedCloseDate).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        : "";
      values.customer = item.customer?._id || item.customer || "";
      values.assignedTo = item.assignedTo?._id || item.assignedTo || "";
    }
    if (resource === "contracts" || resource === "tickets") {
      values.customer = item.customer?._id || item.customer || "";
    }
    if (resource === "contracts") {
      values.startDate = item.startDate ? new Date(item.startDate).toISOString().slice(0, 10) : "";
      values.endDate = item.endDate ? new Date(item.endDate).toISOString().slice(0, 10) : "";
      values.template = item.template || "";
    }
    if (resource === "projects") {
      values.startDate = item.startDate ? new Date(item.startDate).toISOString().slice(0, 10) : "";
      values.endDate = item.endDate ? new Date(item.endDate).toISOString().slice(0, 10) : "";
      values.customer = item.customer?._id || item.customer || "";
      values.projectManager = item.projectManager?._id || item.projectManager || "";
    }
    if (resource === "communications") {
      values.customer = item.customer?._id || item.customer || "";
      values.lead = item.lead?._id || item.lead || "";
      values.scheduledAt = item.scheduledAt
        ? new Date(new Date(item.scheduledAt).getTime() - new Date(item.scheduledAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        : "";
    }
    if (resource === "quotations") {
      values.items = (item.items || []).map(({ description, quantity, unitPrice }) => ({ description, quantity, unitPrice }));
      values.discountPercent = item.discountPercent ?? 0;
      values.taxPercent = item.taxPercent ?? 0;
      values.validUntil = item.validUntil ? new Date(item.validUntil).toISOString().slice(0, 10) : "";
    }
    setEditItem(item);
    setEditForm(values);
  }

  function submitEdit(event) {
    event.preventDefault();
    const payload = { ...editForm };
    ["value", "amount", "budget", "probability"].forEach((field) => {
      if (payload[field] !== undefined && payload[field] !== "") payload[field] = Number(payload[field]);
    });
    if (["leads", "deals", "contracts", "projects"].includes(resource)) payload.currency = payload.currency || defaultCurrency;
    if (resource === "quotations") {
      payload.items = (payload.items || []).map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }));
      payload.discountPercent = Number(payload.discountPercent || 0);
      payload.taxPercent = Number(payload.taxPercent || 0);
      if (payload.validUntil) payload.validUntil = new Date(`${payload.validUntil}T23:59:59`).toISOString();
    }
    if (resource === "deals" && payload.expectedCloseDate) payload.expectedCloseDate = new Date(payload.expectedCloseDate).toISOString();
    if (resource === "communications" && payload.scheduledAt) payload.scheduledAt = new Date(payload.scheduledAt).toISOString();
    ["contracts", "projects"].forEach((currentResource) => {
      if (resource === currentResource) {
        ["startDate", "endDate"].forEach((field) => {
          if (payload[field]) payload[field] = new Date(`${payload[field]}T00:00:00`).toISOString();
        });
      }
    });
    updateRecord.mutate({ id: editItem._id, payload });
  }

  function submitBusinessDialog(event) {
    event.preventDefault();
    const { type, item } = businessDialog;
    if (type === "lead-disqualify") {
      workflowAction.mutate({ path: `/crm/leads/${item._id}/qualification`, payload: { qualified: false, note: businessNote.trim() } });
    } else if (type === "lead-follow-up") {
      workflowAction.mutate({ path: `/crm/leads/${item._id}/follow-up`, payload: { followUpAt: new Date(businessDate).toISOString() } });
    } else if (type === "deal-lost") {
      workflowAction.mutate({ path: `/crm/deals/${item._id}/stage`, method: "patch", payload: { stage: "lost", probability: 0, lostReason: businessNote.trim() } });
    } else if (type === "ticket-comment") {
      workflowAction.mutate({ path: `/crm/tickets/${item._id}/comments`, payload: { message: businessNote.trim() } });
    } else if (type === "ticket-resolve") {
      workflowAction.mutate({ path: `/crm/tickets/${item._id}/resolution`, method: "patch", payload: { status: "resolved", resolutionNote: businessNote.trim() } });
    }
    setBusinessDialog(null);
    setBusinessNote("");
    setBusinessDate("");
  }

  function renderBusinessActions(item) {
    if (resource === "customers") {
      return <Button size="sm" variant="secondary" onClick={() => setDetailCustomer(item)}>Details</Button>;
    }
    if (resource === "leads") {
      const canProgress = !["converted", "lost"].includes(item.status);
      return (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-slate-50 p-1">
            <Button size="sm" variant="secondary" icon={Eye} title="View lead details" aria-label={`View details for ${item.name}`} onClick={() => setDetailLead(item)} />
            <Button size="sm" variant="secondary" icon={Pencil} title="Edit lead" aria-label={`Edit ${item.name}`} onClick={() => {
              setEditLead(item);
              setLeadForm({
                name: item.name || "",
                company: item.company || "",
                email: item.email || "",
                phone: item.phone || "",
                source: item.source || "manual",
                value: item.value ?? "",
                notes: item.notes || "",
              });
            }} />
          </div>
          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-white px-2.5 shadow-sm">
            <UserRound size={15} aria-hidden="true" className="shrink-0 text-secondary" />
            <select
              aria-label={`Change owner for ${item.name}`}
              title="Change lead owner"
              value={item.assignedTo?._id || ""}
              onChange={(event) => {
                if (event.target.value) workflowAction.mutate({ path: `/crm/leads/${item._id}/assign`, payload: { assignedTo: event.target.value } });
              }}
              className="max-w-36 bg-transparent text-xs font-medium text-heading outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
            >
              <option value="">Unassigned</option>
              {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
            </select>
          </label>
          {item.status === "qualified" && (
            <Button
              size="sm"
              icon={ArrowRight}
              title="Convert this lead to a customer"
              onClick={() => workflowAction.mutate({ path: `/crm/leads/${item._id}/convert` })}
            >
              Convert
            </Button>
          )}
          {canProgress && item.status !== "qualified" && (
            <Button
              size="sm"
              icon={Check}
              title="Mark this lead as qualified"
              onClick={() => workflowAction.mutate({ path: `/crm/leads/${item._id}/qualification`, payload: { qualified: true } })}
            >
              Qualify
            </Button>
          )}
          <Dropdown label={`More actions for ${item.name}`} triggerLabel="More">
            {(closeMenu) => (
              <div className="min-w-48 space-y-1">
                {canProgress && item.status !== "qualified" && (
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-danger transition hover:bg-red-50"
                    onClick={() => {
                      closeMenu();
                      setBusinessDialog({ type: "lead-disqualify", item });
                    }}
                  >
                    <X size={15} aria-hidden="true" /> Disqualify
                  </button>
                )}
                {canProgress && item.status !== "qualified" && (
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-heading transition hover:bg-slate-50"
                    onClick={() => {
                      closeMenu();
                      setBusinessDialog({ type: "lead-follow-up", item });
                    }}
                  >
                    <Calendar size={15} aria-hidden="true" /> Follow-up
                  </button>
                )}
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-danger transition hover:bg-red-50"
                  onClick={() => {
                    closeMenu();
                    setDeleteItem(item);
                  }}
                >
                  <Archive size={15} aria-hidden="true" /> Archive
                </button>
              </div>
            )}
          </Dropdown>
        </div>
      );
    }
    if (resource === "contracts") {
      return (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => setDetailContract(item)}>Details</Button>
          <Button size="sm" variant="subtle" onClick={async () => {
            try {
              const { data: file } = await api.get(`/crm/contracts/${item._id}/pdf`, { responseType: "blob" });
              const url = URL.createObjectURL(file);
              const link = document.createElement("a");
              link.href = url;
              link.download = `${item.contractNumber}.pdf`;
              link.click();
              URL.revokeObjectURL(url);
            } catch (error) {
              toast.error(error.response?.data?.message || "Contract PDF could not be downloaded.");
            }
          }}>PDF</Button>
          <Button size="sm" variant="secondary" onClick={() => workflowAction.mutate({ path: `/crm/contracts/${item._id}/renew`, payload: {} })}>Renew</Button>
          <label className="inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary-light">
            Signed copy
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="sr-only" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) signedContractUpload.mutate({ id: item._id, file });
              event.target.value = "";
            }} />
          </label>
        </div>
      );
    }
    if (resource === "deals") {
      return (
        <div className="flex flex-wrap items-center gap-1">
          {!["won", "lost"].includes(item.stage) && (
            <Select aria-label={`Update stage for ${item.title}`} value={item.stage} onChange={(event) => {
              const nextStage = event.target.value;
              if (nextStage === "lost") {
                setBusinessDialog({ type: "deal-lost", item });
                return;
              }
              workflowAction.mutate({ path: `/crm/deals/${item._id}/stage`, method: "patch", payload: { stage: nextStage, probability: nextStage === "won" ? 100 : Number(item.probability || 0) } });
            }}>
              {["prospecting", "qualification", "proposal", "negotiation", "won", "lost"].map((stage) => <option key={stage} value={stage}>{formatLabel(stage)}</option>)}
            </Select>
          )}
          {item.stage === "won" && (item.project
            ? <Button size="sm" variant="secondary" onClick={() => setDetailProject({ _id: String(item.project), name: item.title })}>Project</Button>
            : <Button size="sm" variant="secondary" onClick={() => setHandoverDeal(item)} disabled={!item.customer}>Project handover</Button>)}
        </div>
      );
    }
    if (resource === "projects") {
      return <Button size="sm" variant="secondary" onClick={() => {
        setDetailProject(item);
        setProjectTeam((item.teamMembers || []).map((member) => String(member?._id || member)));
      }}>Details & milestones</Button>;
    }
    if (resource === "tickets") {
      return (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => setDetailTicket(item)}>Details</Button>
          <Select aria-label={`Assign ${item[config.nameField]}`} value={item.assignedTo?._id || ""} onChange={(event) => {
            if (!event.target.value) return;
            workflowAction.mutate({ path: `/crm/tickets/${item._id}/assign`, payload: { assignedTo: event.target.value } });
          }}>
            <option value="">Assign owner</option>
            {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
          </Select>
          <Select aria-label={`Set priority for ${item.subject}`} value={item.priority || "medium"} onChange={(event) => workflowAction.mutate({ path: `/crm/tickets/${item._id}`, method: "patch", payload: { priority: event.target.value } })}>
            {["low", "medium", "high", "urgent"].map((priority) => <option key={priority} value={priority}>{formatLabel(priority)}</option>)}
          </Select>
          <Button size="sm" variant="subtle" onClick={() => setBusinessDialog({ type: "ticket-comment", item })}>Comment</Button>
          {!["resolved", "closed"].includes(item.status) && <Button size="sm" variant="secondary" onClick={() => setBusinessDialog({ type: "ticket-resolve", item })}>Resolve</Button>}
        </div>
      );
    }
    if (resource === "quotations") {
      return (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => setDetailQuotation(item)}>Details</Button>
          {item.status === "draft" && <Button size="sm" variant="secondary" onClick={() => openEditRecord(item)}>Edit draft</Button>}
          {item.approvalStatus === "pending" && <Button size="sm" variant="secondary" onClick={() => workflowAction.mutate({ path: `/crm/quotations/${item._id}/review`, payload: { decision: "approved" } })}>Approve</Button>}
          {item.status === "draft" && item.approvalStatus === "approved" && <Button size="sm" variant="secondary" onClick={() => workflowAction.mutate({ path: `/crm/quotations/${item._id}/email`, payload: {} })}>Email</Button>}
          {item.status === "sent" && <Button size="sm" variant="secondary" onClick={() => workflowAction.mutate({ path: `/crm/quotations/${item._id}/accept` })}>Accept</Button>}
          {item.status === "accepted" && <Button size="sm" variant="secondary" onClick={() => workflowAction.mutate({ path: `/crm/quotations/${item._id}/contract` })}>Create contract</Button>}
          {item.approvalStatus === "pending" && <Button size="sm" variant="subtle" className="text-danger" onClick={() => workflowAction.mutate({ path: `/crm/quotations/${item._id}/review`, payload: { decision: "rejected" } })}>Reject</Button>}
          <Button size="sm" variant="subtle" onClick={async () => {
            try {
              const { data: file } = await api.get(`/crm/quotations/${item._id}/pdf`, { responseType: "blob" });
              const url = URL.createObjectURL(file);
              const link = document.createElement("a");
              link.href = url;
              link.download = `${item.quotationNumber}.pdf`;
              link.click();
              URL.revokeObjectURL(url);
            } catch (error) {
              toast.error(error.response?.data?.message || "Quotation PDF could not be downloaded.");
            }
          }}>PDF</Button>
        </div>
      );
    }
    return null;
  }

  if (!config) {
    return <EmptyState title="CRM module unavailable" description="This module is not configured yet." />;
  }

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="CRM"
        title={config.title}
        description={config.description}
        action={(
          <div className="flex flex-wrap items-center gap-2">
            {resource === "deals" && (
              <>
                <Button size="sm" variant={kanbanView ? "secondary" : "primary"} onClick={() => setKanbanView(false)} aria-pressed={!kanbanView}>Table</Button>
                <Button size="sm" variant={kanbanView ? "primary" : "secondary"} onClick={() => setKanbanView(true)} aria-pressed={kanbanView}>Kanban</Button>
              </>
            )}
            {resource === "contracts" && <Button size="sm" variant="secondary" onClick={() => setTemplateManagerOpen(true)}>Templates</Button>}
            <Button icon={Plus} onClick={() => { setForm(resource === "quotations" ? { currency: defaultCurrency, items: [{ description: "", quantity: 1, unitPrice: "" }] } : resource === "communications" ? { type: "note" } : ["leads", "deals", "contracts", "projects"].includes(resource) ? { currency: defaultCurrency } : {}); setCreateOpen(true); }}>{config.createLabel}</Button>
          </div>
        )}
      />
      {notificationError && <ErrorState title="The linked CRM record could not be opened" description={notificationError.response?.data?.message || "You may no longer have access to this record."} />}

      {resource === "deals" && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-white px-4 py-3 card-shadow">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary">Monthly weighted forecast</p>
            <p className="mt-1 text-xl font-bold text-heading">{pipelineAnalytics.isError ? "Unavailable" : pipelineAnalytics.data?.forecast?.map((item) => formatCurrency(item.amount, item.currency)).join(" · ") || "—"}</p>
          </div>
          <p className="text-xs text-secondary">Based on open deal values and probability from MongoDB records.</p>
        </section>
      )}

      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="font-heading text-sm font-bold text-heading">All {config.title.toLowerCase()}</h2>
            <p className="mt-1 text-xs text-secondary">{records.data ? `${records.data.total} records` : "Organization records"}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[240px_170px]">
            <SearchInput value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${config.title.toLowerCase()}`} />
            <Select aria-label="Filter status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">All statuses</option>
              {config.statusOptions.map((option) => <option key={option} value={option}>{formatLabel(option)}</option>)}
            </Select>
          </div>
        </div>

        {records.isPending ? (
          <div className="p-5"><SkeletonLoader rows={5} /></div>
        ) : records.isError ? (
          <div className="p-4"><ErrorState title="CRM records could not be loaded" onRetry={() => records.refetch()} /></div>
        ) : items.length === 0 ? (
          <EmptyState title={`No ${config.title.toLowerCase()} found`} description="Create a record or adjust your search and status filters." />
        ) : resource === "deals" && kanbanView ? (
          <div className="grid gap-3 overflow-x-auto p-4 xl:grid-cols-3 2xl:grid-cols-6">
            {config.statusOptions.map((stage) => {
              const stageItems = items.filter((item) => item.stage === stage);
              return (
                <section key={stage} className="min-w-[220px] rounded-lg border border-border bg-slate-50 p-3">
                  <header className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-heading">{formatLabel(stage)}</h3>
                    <Badge>{stageItems.length}</Badge>
                  </header>
                  <div className="space-y-2">
                    {stageItems.length ? stageItems.map((item) => (
                      <article key={item._id} className="space-y-2 rounded-lg border border-border bg-white p-3 shadow-sm">
                        <p className="text-sm font-semibold text-heading">{item.title}</p>
                        <p className="text-xs text-secondary">{item.customer?.name || "No customer"} · {formatCurrency(item.value || 0, item.currency || defaultCurrency)}</p>
                        <p className="text-xs text-secondary">{Number(item.probability || 0)}% probability · {formatCurrency(item.expectedRevenue || 0, item.currency || defaultCurrency)} weighted</p>
                        {renderBusinessActions(item)}
                      </article>
                    )) : <p className="py-4 text-center text-xs text-secondary">No deals in this stage.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <div className="hidden md:block"><DataTable columns={columns} rows={items} /></div>
            <div className="divide-y divide-border px-4 md:hidden">
              {items.map((item) => (
                <article key={item._id} className="flex items-start justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-heading">{item[config.nameField] || "Untitled"}</p>
                    <p className="mt-1 text-xs text-secondary">{formatLabel((resource === "deals" ? item.stage : item.status) || "new")}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {renderBusinessActions(item)}
                    {resource !== "leads" && <Button variant="subtle" size="sm" onClick={() => setDeleteItem(item)} className="text-danger">Archive</Button>}
                  </div>
                </article>
              ))}
            </div>
            <Pagination page={page} pageCount={pageCount} total={records.data?.total} onPageChange={setPage} />
          </>
        )}
      </section>

      <Modal open={createOpen} title={config.createLabel} description={`Create a new ${config.title.replace(/s$/, "").toLowerCase()} record for your organization.`} onClose={() => setCreateOpen(false)}>
        <form onSubmit={submitCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {requiredFields(resource).map((field) => (
              <Input
                key={field.name}
                label={field.label}
                type={field.type}
                min={field.min}
                step={field.step}
                maxLength={field.maxLength}
                value={form[field.name] ?? (field.name === "currency" ? defaultCurrency : "")}
                onChange={(event) => updateForm(field.name, field.name === "currency" ? event.target.value.toUpperCase() : event.target.value)}
                required={field.required}
              />
            ))}
          </div>
          {ticketFields(resource).map((field) => (
            field.multiline ? (
              <div key={field.name} className="space-y-1.5">
                <label htmlFor={field.name} className="block text-sm font-medium text-heading">{field.label}</label>
                <textarea
                  id={field.name}
                  value={form[field.name] || ""}
                  onChange={(event) => updateForm(field.name, event.target.value)}
                  required={field.required}
                  className="min-h-24 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>
            ) : null
          ))}
          {resource === "leads" && (
            <Input label="Schedule follow-up" type="datetime-local" value={form.followUpAt || ""} onChange={(event) => updateForm("followUpAt", event.target.value)} />
          )}
          {resource === "tickets" && (
            <Select label="Priority" value={form.priority || "medium"} onChange={(event) => updateForm("priority", event.target.value)}>
              {["low", "medium", "high", "urgent"].map((option) => <option key={option} value={option}>{formatLabel(option)}</option>)}
            </Select>
          )}
          {resource === "communications" && (
            <Select label="Communication type" value={form.type || "note"} onChange={(event) => updateForm("type", event.target.value)}>
              {["email", "call", "meeting", "note"].map((option) => <option key={option} value={option}>{formatLabel(option)}</option>)}
            </Select>
          )}
          {resource === "quotations" && (
            <>
              <Select label="Customer" value={form.customer || ""} onChange={(event) => updateForm("customer", event.target.value)} required>
                <option value="">Select a customer</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}{customer.company ? ` · ${customer.company}` : ""}</option>)}
              </Select>
              <div className="grid gap-4 sm:grid-cols-3">
                {(form.items || []).map((item, index) => (
                  <div key={`quotation-item-${index}`} className="col-span-full grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_140px_40px]">
                    <Input label={`Item ${index + 1}`} value={item.description} onChange={(event) => {
                      const items = [...form.items];
                      items[index] = { ...items[index], description: event.target.value };
                      updateForm("items", items);
                    }} required />
                    <Input label="Quantity" type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => {
                      const items = [...form.items];
                      items[index] = { ...items[index], quantity: event.target.value };
                      updateForm("items", items);
                    }} required />
                    <Input label="Unit price" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => {
                      const items = [...form.items];
                      items[index] = { ...items[index], unitPrice: event.target.value };
                      updateForm("items", items);
                    }} required />
                    <Button type="button" variant="subtle" aria-label={`Remove item ${index + 1}`} disabled={form.items.length <= 1} className="self-end px-2" onClick={() => updateForm("items", form.items.filter((_line, lineIndex) => lineIndex !== index))}><Trash2 size={16} aria-hidden="true" /></Button>
                  </div>
                ))}
                <Button type="button" variant="secondary" size="sm" icon={Plus} className="sm:col-span-3" onClick={() => updateForm("items", [...(form.items || []), { description: "", quantity: 1, unitPrice: "" }])}>Add line item</Button>
                <Input label="Discount %" type="number" min="0" max="100" value={form.discountPercent || "0"} onChange={(event) => updateForm("discountPercent", event.target.value)} />
                <Input label="Tax %" type="number" min="0" max="100" value={form.taxPercent || "0"} onChange={(event) => updateForm("taxPercent", event.target.value)} />
                <Input label="Currency (ISO code)" value={form.currency || defaultCurrency} maxLength={3} onChange={(event) => updateForm("currency", event.target.value.toUpperCase())} />
                <Input label="Valid until" type="date" value={form.validUntil || ""} onChange={(event) => updateForm("validUntil", event.target.value)} />
              </div>
            </>
          )}
          {resource === "contracts" && (
            <>
              <Select label="Customer" value={form.customer || ""} onChange={(event) => updateForm("customer", event.target.value)}>
                <option value="">Select a customer (optional)</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
              </Select>
              <Select label="Contract template" value={form.template || ""} onChange={(event) => updateForm("template", event.target.value)}>
                <option value="">Use the standard template</option>
                {(contractTemplates.data || []).map((template) => <option key={template._id} value={template.name}>{template.name}</option>)}
              </Select>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Start date" type="date" value={form.startDate || ""} onChange={(event) => updateForm("startDate", event.target.value)} />
                <Input label="Expiry date" type="date" value={form.endDate || ""} onChange={(event) => updateForm("endDate", event.target.value)} />
              </div>
            </>
          )}
          {resource === "deals" && (
            <>
              <Select label="Customer" value={form.customer || ""} onChange={(event) => updateForm("customer", event.target.value)}>
                <option value="">Select a customer (optional)</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
              </Select>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Probability %" type="number" min="0" max="100" value={form.probability ?? "0"} onChange={(event) => updateForm("probability", event.target.value)} />
                <Input label="Expected close date" type="datetime-local" value={form.expectedCloseDate || ""} onChange={(event) => updateForm("expectedCloseDate", event.target.value)} />
              </div>
              <Select label="Assign to employee" value={form.assignedTo || ""} onChange={(event) => updateForm("assignedTo", event.target.value)}>
                <option value="">Unassigned</option>
                {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
              </Select>
            </>
          )}
          {resource === "tickets" && (
            <Select label="Customer" value={form.customer || ""} onChange={(event) => updateForm("customer", event.target.value)}>
              <option value="">Select a customer (optional)</option>
              {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
            </Select>
          )}
          {resource === "leads" && (
            <Select label="Assign to employee" value={form.assignedTo || ""} onChange={(event) => updateForm("assignedTo", event.target.value)}>
              <option value="">Unassigned</option>
              {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
            </Select>
          )}
          {resource === "tickets" && (
            <Select label="Assign to employee" value={form.assignedTo || ""} onChange={(event) => updateForm("assignedTo", event.target.value)}>
              <option value="">Unassigned</option>
              {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
            </Select>
          )}
          {resource === "projects" && (
            <Select label="Project manager" value={form.projectManager || ""} onChange={(event) => updateForm("projectManager", event.target.value)}>
              <option value="">Choose a project manager</option>
              {(employees.data || []).filter((employee) => ["ADMIN", "PROJECT_MANAGER"].includes(employee.role)).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
            </Select>
          )}
          {resource === "communications" && form.type === "email" && (
            <Input label="Recipient email" type="email" value={form.recipient || ""} onChange={(event) => updateForm("recipient", event.target.value)} required />
          )}
          {resource === "communications" && (
            <>
              <Select label="Related customer" value={form.customer || ""} onChange={(event) => updateForm("customer", event.target.value)}>
                <option value="">None</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
              </Select>
              <Select label="Related lead" value={form.lead || ""} onChange={(event) => updateForm("lead", event.target.value)}>
                <option value="">None</option>
                {(leads.data || []).map((lead) => <option key={lead._id} value={lead._id}>{lead.name}</option>)}
              </Select>
              {form.type === "meeting" && <Input label="Meeting date and time" type="datetime-local" value={form.scheduledAt || ""} onChange={(event) => updateForm("scheduledAt", event.target.value)} />}
              <label className="flex items-center gap-2 text-sm text-secondary"><input type="checkbox" checked={Boolean(form.internal)} onChange={(event) => updateForm("internal", event.target.checked)} /> Internal note (do not email)</label>
            </>
          )}
          {!["leads", "deals", "tickets", "communications", "quotations"].includes(resource) && (
            <Select label="Status" value={form.status || config.statusOptions[0]} onChange={(event) => updateForm("status", event.target.value)}>
              {config.statusOptions.map((option) => <option key={option} value={option}>{formatLabel(option)}</option>)}
            </Select>
          )}
          {formError && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{formError}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createRecord.isPending}>{createRecord.isPending ? "Creating…" : "Create record"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteItem)}
        title={`Archive ${config.title.replace(/s$/, "").toLowerCase()}?`}
        description="This hides the record from active CRM lists and dashboards while preserving it in the database."
        confirmLabel="Archive record"
        loading={deleteRecord.isPending}
        onConfirm={() => deleteRecord.mutate(deleteItem._id)}
        onClose={() => setDeleteItem(null)}
      />
      <Modal
        open={Boolean(businessDialog)}
        title={{
          "lead-disqualify": "Disqualify lead",
          "lead-follow-up": "Schedule lead follow-up",
          "deal-lost": "Mark deal lost",
          "ticket-comment": "Add ticket comment",
          "ticket-resolve": "Resolve support ticket",
        }[businessDialog?.type] || "Update CRM record"}
        description={businessDialog?.item?.subject || businessDialog?.item?.name || businessDialog?.item?.title || "Provide the required business details."}
        onClose={() => { setBusinessDialog(null); setBusinessNote(""); setBusinessDate(""); }}
      >
        <form className="space-y-4" onSubmit={submitBusinessDialog}>
          {businessDialog?.type === "lead-follow-up" ? (
            <Input label="Follow-up date and time" type="datetime-local" value={businessDate} min={new Date().toISOString().slice(0, 16)} onChange={(event) => setBusinessDate(event.target.value)} required />
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="business-note" className="block text-sm font-medium text-heading">
                {businessDialog?.type === "lead-disqualify" ? "Disqualification reason"
                  : businessDialog?.type === "deal-lost" ? "Lost reason"
                    : businessDialog?.type === "ticket-resolve" ? "Resolution notes" : "Comment"}
              </label>
              <textarea id="business-note" value={businessNote} onChange={(event) => setBusinessNote(event.target.value)} required maxLength={businessDialog?.type === "ticket-comment" ? 2000 : 3000} className="min-h-28 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setBusinessDialog(null)}>Cancel</Button>
            <Button type="submit" loading={workflowAction.isPending}>Save</Button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(editItem)} title={`Edit ${config.title.replace(/s$/, "").toLowerCase()}`} description="Update editable record information. Lifecycle transitions stay in their dedicated workflow actions." onClose={() => setEditItem(null)}>
        <form className="max-h-[70vh] space-y-4 overflow-y-auto" onSubmit={submitEdit}>
          <div className="grid gap-3 sm:grid-cols-2">
            {requiredFields(resource).map((field) => (
              <Input key={field.name} label={field.label} type={field.type} min={field.min} step={field.step} maxLength={field.maxLength} value={editForm[field.name] ?? ""} onChange={(event) => setEditForm((value) => ({ ...value, [field.name]: field.name === "currency" ? event.target.value.toUpperCase() : event.target.value }))} required={field.required} />
            ))}
          </div>
          {resource === "deals" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Probability %" type="number" min="0" max="100" value={editForm.probability ?? 0} onChange={(event) => setEditForm((value) => ({ ...value, probability: event.target.value }))} />
                <Input label="Expected close date" type="datetime-local" value={editForm.expectedCloseDate || ""} onChange={(event) => setEditForm((value) => ({ ...value, expectedCloseDate: event.target.value }))} />
              </div>
              <Select label="Customer" value={editForm.customer || ""} onChange={(event) => setEditForm((value) => ({ ...value, customer: event.target.value }))}>
                <option value="">No customer linked</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
              </Select>
              <Select label="Deal owner" value={editForm.assignedTo || ""} onChange={(event) => setEditForm((value) => ({ ...value, assignedTo: event.target.value }))}>
                <option value="">Unassigned</option>
                {(employees.data || []).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
              </Select>
            </>
          )}
          {["contracts", "tickets", "projects"].includes(resource) && (
            <Select label="Customer" value={editForm.customer || ""} onChange={(event) => setEditForm((value) => ({ ...value, customer: event.target.value }))}>
              <option value="">No customer linked</option>
              {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
            </Select>
          )}
          {resource === "contracts" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Start date" type="date" value={editForm.startDate || ""} onChange={(event) => setEditForm((value) => ({ ...value, startDate: event.target.value }))} />
              <Input label="Expiry date" type="date" value={editForm.endDate || ""} onChange={(event) => setEditForm((value) => ({ ...value, endDate: event.target.value }))} />
              <Select label="Contract template" value={editForm.template || ""} onChange={(event) => setEditForm((value) => ({ ...value, template: event.target.value }))}>
                <option value="">Use the standard template</option>
                {(contractTemplates.data || []).map((template) => <option key={template._id} value={template.name}>{template.name}</option>)}
              </Select>
            </div>
          )}
          {resource === "projects" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Start date" type="date" value={editForm.startDate || ""} onChange={(event) => setEditForm((value) => ({ ...value, startDate: event.target.value }))} />
              <Input label="End date" type="date" value={editForm.endDate || ""} onChange={(event) => setEditForm((value) => ({ ...value, endDate: event.target.value }))} />
              <Select label="Project manager" value={editForm.projectManager || ""} onChange={(event) => setEditForm((value) => ({ ...value, projectManager: event.target.value }))}>
                <option value="">Unassigned</option>
                {(employees.data || []).filter((employee) => ["ADMIN", "PROJECT_MANAGER"].includes(employee.role)).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
              </Select>
            </div>
          )}
          {resource === "tickets" && (
            <Select label="Priority" value={editForm.priority || "medium"} onChange={(event) => setEditForm((value) => ({ ...value, priority: event.target.value }))}>
              {["low", "medium", "high", "urgent"].map((priority) => <option key={priority} value={priority}>{formatLabel(priority)}</option>)}
            </Select>
          )}
          {resource === "communications" && (
            <>
              <Select label="Related customer" value={editForm.customer || ""} onChange={(event) => setEditForm((value) => ({ ...value, customer: event.target.value }))}>
                <option value="">No customer</option>
                {(customers.data || []).map((customer) => <option key={customer._id} value={customer._id}>{customer.name}</option>)}
              </Select>
              <Select label="Related lead" value={editForm.lead || ""} onChange={(event) => setEditForm((value) => ({ ...value, lead: event.target.value }))}>
                <option value="">No lead</option>
                {(leads.data || []).map((lead) => <option key={lead._id} value={lead._id}>{lead.name}</option>)}
              </Select>
              {editForm.scheduledAt !== undefined && <Input label="Meeting date and time" type="datetime-local" value={editForm.scheduledAt} onChange={(event) => setEditForm((value) => ({ ...value, scheduledAt: event.target.value }))} />}
            </>
          )}
          {resource === "quotations" && (
            <>
              <div className="space-y-3">
                {(editForm.items || []).map((line, index) => (
                  <div key={`edit-quotation-line-${index}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_100px_130px]">
                    <Input label={`Item ${index + 1}`} value={line.description} onChange={(event) => setEditForm((value) => {
                      const items = [...value.items];
                      items[index] = { ...items[index], description: event.target.value };
                      return { ...value, items };
                    })} required />
                    <Input label="Quantity" type="number" min="0.01" step="0.01" value={line.quantity} onChange={(event) => setEditForm((value) => {
                      const items = [...value.items];
                      items[index] = { ...items[index], quantity: event.target.value };
                      return { ...value, items };
                    })} required />
                    <Input label="Unit price" type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => setEditForm((value) => {
                      const items = [...value.items];
                      items[index] = { ...items[index], unitPrice: event.target.value };
                      return { ...value, items };
                    })} required />
                  </div>
                ))}
                <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => setEditForm((value) => ({ ...value, items: [...(value.items || []), { description: "", quantity: 1, unitPrice: "" }] }))}>Add line item</Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input label="Discount %" type="number" min="0" max="100" value={editForm.discountPercent ?? 0} onChange={(event) => setEditForm((value) => ({ ...value, discountPercent: event.target.value }))} />
                <Input label="Tax %" type="number" min="0" max="100" value={editForm.taxPercent ?? 0} onChange={(event) => setEditForm((value) => ({ ...value, taxPercent: event.target.value }))} />
                <Input label="Valid until" type="date" value={editForm.validUntil || ""} onChange={(event) => setEditForm((value) => ({ ...value, validUntil: event.target.value }))} />
              </div>
            </>
          )}
          {ticketFields(resource).map((field) => (
            <div key={`edit-${field.name}`} className="space-y-1.5">
              <label htmlFor={`edit-${field.name}`} className="block text-sm font-medium text-heading">{field.label}</label>
              {field.multiline
                ? <textarea id={`edit-${field.name}`} value={editForm[field.name] || ""} onChange={(event) => setEditForm((value) => ({ ...value, [field.name]: event.target.value }))} className="min-h-24 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
                : <Input id={`edit-${field.name}`} value={editForm[field.name] || ""} onChange={(event) => setEditForm((value) => ({ ...value, [field.name]: event.target.value }))} required={field.required} />}
            </div>
          ))}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setEditItem(null)}>Cancel</Button>
            <Button type="submit" loading={updateRecord.isPending}>Save changes</Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={Boolean(handoverDeal)}
        title="Project handover"
        description={`Create a delivery project from ${handoverDeal?.title || "this won deal"} and assign its team.`}
        onClose={() => setHandoverDeal(null)}
      >
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          handoverProject.mutate({ dealId: handoverDeal._id, payload: handoverForm });
        }}>
          <Select label="Project manager" value={handoverForm.projectManager} onChange={(event) => setHandoverForm((value) => ({ ...value, projectManager: event.target.value }))} required>
            <option value="">Select a project manager</option>
            {(employees.data || []).filter((employee) => ["ADMIN", "PROJECT_MANAGER"].includes(employee.role)).map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName}</option>)}
          </Select>
          <div className="space-y-2">
            <p className="text-sm font-medium text-heading">Development team members</p>
            {(employees.data || []).filter((employee) => employee.role !== "ADMIN" && employee.role !== "PROJECT_MANAGER").map((employee) => (
              <label key={employee._id} className="flex items-center gap-2 text-sm text-secondary">
                <input type="checkbox" checked={handoverForm.teamMembers.includes(employee._id)} onChange={(event) => setHandoverForm((value) => ({
                  ...value,
                  teamMembers: event.target.checked ? [...value.teamMembers, employee._id] : value.teamMembers.filter((id) => id !== employee._id),
                }))} />
                {employee.firstName} {employee.lastName} · {formatLabel(employee.role)}
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Project name (optional)" value={handoverForm.name || ""} onChange={(event) => setHandoverForm((value) => ({ ...value, name: event.target.value }))} />
            <Input label="Project code (optional)" value={handoverForm.code || ""} onChange={(event) => setHandoverForm((value) => ({ ...value, code: event.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setHandoverDeal(null)}>Cancel</Button>
            <Button type="submit" loading={handoverProject.isPending}>Create project</Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={Boolean(detailProject)}
        title={projectDetails.data?.name || detailProject?.name || "Project details"}
        description="Manage the delivery team and project milestones."
        onClose={() => setDetailProject(null)}
      >
        {projectDetails.isPending ? <p className="py-6 text-sm text-secondary">Loading project details…</p>
          : projectDetails.isError ? <ErrorState title="Project details could not be loaded" onRetry={() => projectDetails.refetch()} />
            : (
              <div className="max-h-[70vh] space-y-5 overflow-y-auto">
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div><dt className="text-xs text-secondary">Status</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatLabel(projectDetails.data.status)}</dd></div>
                  <div><dt className="text-xs text-secondary">Progress</dt><dd className="mt-1 text-sm font-semibold text-heading">{projectDetails.data.progress}%</dd></div>
                  <div><dt className="text-xs text-secondary">Manager</dt><dd className="mt-1 text-sm font-semibold text-heading">{projectDetails.data.projectManager ? `${projectDetails.data.projectManager.firstName} ${projectDetails.data.projectManager.lastName}` : "Unassigned"}</dd></div>
                  <div><dt className="text-xs text-secondary">Budget</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatCurrency(projectDetails.data.budget, projectDetails.data.currency || defaultCurrency)}</dd></div>
                </dl>
                <section>
                  <h3 className="text-sm font-bold text-heading">Project team</h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(employees.data || []).map((employee) => (
                      <label key={employee._id} className="flex items-center gap-2 text-sm text-secondary">
                        <input type="checkbox" checked={projectTeam.includes(employee._id)} onChange={(event) => setProjectTeam((current) => event.target.checked ? [...current, employee._id] : current.filter((id) => id !== employee._id))} />
                        {employee.firstName} {employee.lastName}
                      </label>
                    ))}
                  </div>
                  <Button size="sm" className="mt-3" loading={saveProjectTeam.isPending} onClick={() => saveProjectTeam.mutate({ id: projectDetails.data._id, teamMembers: projectTeam })}>Save team</Button>
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Milestones</h3>
                  {projectDetails.data.milestones?.length ? (
                    <ul className="mt-2 space-y-2">
                      {projectDetails.data.milestones.map((milestone) => (
                        <li key={milestone._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                          <div>
                            <p className="text-sm font-semibold text-heading">{milestone.title}</p>
                            <p className="text-xs text-secondary">{milestone.dueDate ? new Date(milestone.dueDate).toLocaleDateString() : "No due date"}</p>
                          </div>
                          <Select aria-label={`Update milestone ${milestone.title}`} value={milestone.status} onChange={(event) => updateMilestone.mutate({ projectId: projectDetails.data._id, milestoneId: milestone._id, status: event.target.value })}>
                            {["pending", "in_progress", "completed"].map((statusValue) => <option key={statusValue} value={statusValue}>{formatLabel(statusValue)}</option>)}
                          </Select>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-secondary">No milestones have been created.</p>}
                  <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
                    event.preventDefault();
                    const payload = { ...milestoneForm };
                    if (payload.dueDate) payload.dueDate = new Date(payload.dueDate).toISOString();
                    createMilestone.mutate({ id: projectDetails.data._id, payload });
                  }}>
                    <Input label="Milestone title" value={milestoneForm.title} onChange={(event) => setMilestoneForm((value) => ({ ...value, title: event.target.value }))} required />
                    <Input label="Due date" type="datetime-local" value={milestoneForm.dueDate} onChange={(event) => setMilestoneForm((value) => ({ ...value, dueDate: event.target.value }))} />
                    <Input label="Description" value={milestoneForm.description} onChange={(event) => setMilestoneForm((value) => ({ ...value, description: event.target.value }))} />
                    <Button type="submit" size="sm" loading={createMilestone.isPending} className="self-end">Add milestone</Button>
                  </form>
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Transferred customer documents</h3>
                  {projectDetails.data.documents?.length ? <ul className="mt-2 list-disc pl-5 text-sm text-secondary">{projectDetails.data.documents.map((document) => <li key={document.publicId}>{document.name}</li>)}</ul> : <p className="mt-2 text-sm text-secondary">No client document references were transferred.</p>}
                </section>
              </div>
            )}
      </Modal>
      <Modal
        open={Boolean(detailTicket)}
        title={detailTicket?.subject || "Ticket details"}
        description={detailTicket?.customer?.name || "Support ticket, SLA and resolution history"}
        onClose={() => setDetailTicket(null)}
      >
        {detailTicket && (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="text-xs text-secondary">Priority</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatLabel(detailTicket.priority)}</dd></div>
              <div><dt className="text-xs text-secondary">SLA deadline</dt><dd className="mt-1 text-sm font-semibold text-heading">{detailTicket.slaDueAt ? new Date(detailTicket.slaDueAt).toLocaleString() : "Not set"}</dd></div>
            </dl>
            {detailTicket.isOverdue && <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">This ticket has exceeded its SLA response target.</p>}
            <p className="whitespace-pre-wrap text-sm text-secondary">{detailTicket.description}</p>
            <section>
              <h3 className="text-sm font-bold text-heading">Comments</h3>
              {detailTicket.comments?.length ? <ul className="mt-2 space-y-2">{detailTicket.comments.map((comment) => <li key={comment._id} className="rounded-lg border border-border p-3 text-sm text-secondary">{comment.message}<span className="mt-1 block text-xs">{new Date(comment.createdAt).toLocaleString()}{comment.internal ? " · Internal note" : ""}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No comments yet.</p>}
            </section>
            <section>
              <h3 className="text-sm font-bold text-heading">Resolution history</h3>
              {detailTicket.resolutionHistory?.length ? <ul className="mt-2 space-y-2">{detailTicket.resolutionHistory.map((entry) => <li key={entry._id} className="text-sm text-secondary">{entry.note}<span className="mt-1 block text-xs">{new Date(entry.resolvedAt).toLocaleString()}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No resolution recorded.</p>}
            </section>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(detailQuotation)} title={detailQuotation?.title || "Quotation details"} description={detailQuotation?.quotationNumber || "Quotation items, approval, and version history"} onClose={() => setDetailQuotation(null)}>
        {detailQuotation && (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div><dt className="text-xs text-secondary">Approval</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatLabel(detailQuotation.approvalStatus)}</dd></div>
              <div><dt className="text-xs text-secondary">Status</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatLabel(detailQuotation.status)}</dd></div>
              <div><dt className="text-xs text-secondary">Version</dt><dd className="mt-1 text-sm font-semibold text-heading">{detailQuotation.version || 1}</dd></div>
            </dl>
            <section>
              <h3 className="text-sm font-bold text-heading">Items and totals</h3>
              <ul className="mt-2 space-y-2">
                {(detailQuotation.items || []).map((item, index) => <li key={`${item.description}-${index}`} className="flex justify-between gap-3 border-b border-border py-2 text-sm"><span>{item.description} · {item.quantity} × {formatCurrency(item.unitPrice, detailQuotation.currency)}</span><span className="font-semibold">{formatCurrency(item.lineTotal, detailQuotation.currency)}</span></li>)}
              </ul>
              <p className="mt-3 text-right text-sm text-secondary">Subtotal {formatCurrency(detailQuotation.subtotal || 0, detailQuotation.currency)} · Discount {detailQuotation.discountPercent}% · Tax {detailQuotation.taxPercent}%</p>
              <p className="mt-1 text-right text-lg font-bold text-heading">Total {formatCurrency(detailQuotation.total || detailQuotation.amount || 0, detailQuotation.currency)}</p>
            </section>
            <section>
              <h3 className="text-sm font-bold text-heading">Version history</h3>
              {detailQuotation.versionHistory?.length ? <ul className="mt-2 space-y-2">{[...detailQuotation.versionHistory].reverse().map((entry) => <li key={`${entry.version}-${entry.changedAt}`} className="rounded-lg border border-border p-3 text-sm text-secondary"><span className="font-semibold text-heading">Version {entry.version}</span><span className="ml-2 text-xs">{new Date(entry.changedAt).toLocaleString()}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No previous versions.</p>}
            </section>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(detailContract)} title={detailContract?.title || "Contract details"} description={detailContract?.contractNumber || "Contract document repository"} onClose={() => setDetailContract(null)}>
        {detailContract && (
          <div className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="text-xs text-secondary">Start date</dt><dd className="mt-1 text-sm text-heading">{detailContract.startDate ? new Date(detailContract.startDate).toLocaleDateString() : "—"}</dd></div>
              <div><dt className="text-xs text-secondary">Expiry date</dt><dd className="mt-1 text-sm text-heading">{detailContract.endDate ? new Date(detailContract.endDate).toLocaleDateString() : "—"}</dd></div>
            </dl>
            <h3 className="text-sm font-bold text-heading">Contract documents</h3>
            {detailContract.documents?.length ? <ul className="space-y-2">{detailContract.documents.map((document) => <li key={document._id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"><span className="text-sm text-heading">{document.name}{document.signed ? " · Signed" : ""}</span><Button size="sm" variant="subtle" onClick={async () => {
              try {
                const { data } = await api.get(`/crm/contracts/${detailContract._id}/documents/${document._id}`);
                window.open(data.data.url, "_blank", "noopener,noreferrer");
              } catch (error) {
                toast.error(error.response?.data?.message || "Protected contract document could not be opened.");
              }
            }}>Open</Button></li>)}</ul> : <p className="text-sm text-secondary">No contract files uploaded.</p>}
          </div>
        )}
      </Modal>
      <Modal open={templateManagerOpen} title="Contract templates" description="Create, edit, or archive reusable contract text. Available fields include customer, contractNumber, title, value, startDate, endDate, and notes." onClose={() => setTemplateManagerOpen(false)}>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto">
          {contractTemplates.isError && <ErrorState title="Contract templates could not be loaded" onRetry={() => contractTemplates.refetch()} />}
          <ul className="space-y-2">
            {(contractTemplates.data || []).map((template) => (
              <li key={template._id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-3">
                <span className="truncate text-sm font-semibold text-heading">{template.name}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => { setEditingTemplateId(template._id); setTemplateDraft({ name: template.name, body: template.body, isActive: true }); }}>Edit</Button>
                  <Button size="sm" variant="subtle" className="text-danger" onClick={() => archiveContractTemplate.mutate(template)}>Archive</Button>
                </div>
              </li>
            ))}
          </ul>
          <form className="space-y-3 border-t border-border pt-4" onSubmit={(event) => { event.preventDefault(); saveContractTemplate.mutate(); }}>
            <Input label="Template name" value={templateDraft.name} onChange={(event) => setTemplateDraft((value) => ({ ...value, name: event.target.value }))} required />
            <div className="space-y-1.5">
              <label htmlFor="contract-template-body" className="block text-sm font-medium text-heading">Template body</label>
              <textarea id="contract-template-body" value={templateDraft.body} onChange={(event) => setTemplateDraft((value) => ({ ...value, body: event.target.value }))} required maxLength={12000} className="min-h-40 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
            </div>
            <div className="flex justify-end gap-2">
              {editingTemplateId && <Button variant="secondary" onClick={() => { setEditingTemplateId(null); setTemplateDraft({ name: "", body: "", isActive: true }); }}>Cancel edit</Button>}
              <Button type="submit" loading={saveContractTemplate.isPending}>{editingTemplateId ? "Save template" : "Add template"}</Button>
            </div>
          </form>
        </div>
      </Modal>
      <Modal open={Boolean(editLead)} title="Edit lead" description="Update lead information without changing its qualification status or history." onClose={() => setEditLead(null)}>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          const payload = { ...leadForm, value: Number(leadForm.value || 0) };
          updateLead.mutate({ id: editLead._id, payload });
        }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Lead name" value={leadForm.name || ""} onChange={(event) => setLeadForm((value) => ({ ...value, name: event.target.value }))} required />
            <Input label="Company" value={leadForm.company || ""} onChange={(event) => setLeadForm((value) => ({ ...value, company: event.target.value }))} />
            <Input label="Email" type="email" value={leadForm.email || ""} onChange={(event) => setLeadForm((value) => ({ ...value, email: event.target.value }))} />
            <Input label="Phone" value={leadForm.phone || ""} onChange={(event) => setLeadForm((value) => ({ ...value, phone: event.target.value }))} />
            <Select label="Source" value={leadForm.source || "manual"} onChange={(event) => setLeadForm((value) => ({ ...value, source: event.target.value }))}>
              {["website", "referral", "campaign", "social", "manual", "other"].map((source) => <option key={source} value={source}>{formatLabel(source)}</option>)}
            </Select>
            <Input label="Potential value" type="number" min="0" step="0.01" value={leadForm.value ?? ""} onChange={(event) => setLeadForm((value) => ({ ...value, value: event.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lead-edit-notes" className="block text-sm font-medium text-heading">Notes</label>
            <textarea id="lead-edit-notes" value={leadForm.notes || ""} onChange={(event) => setLeadForm((value) => ({ ...value, notes: event.target.value }))} className="min-h-24 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setEditLead(null)}>Cancel</Button>
            <Button type="submit" loading={updateLead.isPending}>Save changes</Button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(detailLead)} title={detailLead?.name || "Lead details"} description={detailLead?.company || detailLead?.email || "Lead profile, score and history"} onClose={() => setDetailLead(null)}>
        {leadDetails.isPending ? <p className="py-6 text-sm text-secondary">Loading lead details…</p>
          : leadDetails.isError ? <ErrorState title="Lead details could not be loaded" onRetry={() => leadDetails.refetch()} />
            : (
              <div className="max-h-[65vh] space-y-5 overflow-y-auto">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div><dt className="text-xs text-secondary">Status</dt><dd className="mt-1 text-sm font-semibold text-heading">{formatLabel(leadDetails.data.lead.status)}</dd></div>
                  <div><dt className="text-xs text-secondary">Lead score</dt><dd className="mt-1 text-sm font-semibold text-heading">{leadDetails.data.lead.score}/100</dd></div>
                  <div><dt className="text-xs text-secondary">Assigned to</dt><dd className="mt-1 text-sm font-semibold text-heading">{leadDetails.data.lead.assignedTo ? `${leadDetails.data.lead.assignedTo.firstName} ${leadDetails.data.lead.assignedTo.lastName}` : "Unassigned"}</dd></div>
                  <div><dt className="text-xs text-secondary">Follow-up</dt><dd className="mt-1 text-sm font-semibold text-heading">{leadDetails.data.lead.followUpAt ? new Date(leadDetails.data.lead.followUpAt).toLocaleString() : "Not scheduled"}</dd></div>
                  <div><dt className="text-xs text-secondary">Email</dt><dd className="mt-1 text-sm text-heading">{leadDetails.data.lead.email || "—"}</dd></div>
                  <div><dt className="text-xs text-secondary">Phone</dt><dd className="mt-1 text-sm text-heading">{leadDetails.data.lead.phone || "—"}</dd></div>
                </dl>
                {leadDetails.data.lead.disqualificationReason && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Disqualification reason: {leadDetails.data.lead.disqualificationReason}</p>}
                <section>
                  <h3 className="text-sm font-bold text-heading">Lead history</h3>
                  {leadDetails.data.lead.history?.length ? <ul className="mt-2 space-y-2">{[...leadDetails.data.lead.history].reverse().map((entry, index) => <li key={`${entry.action}-${entry.createdAt}-${index}`} className="text-sm text-secondary"><span className="font-medium text-heading">{formatLabel(entry.action)}</span>{entry.note ? ` · ${entry.note}` : ""}<span className="ml-2 text-xs">{new Date(entry.createdAt).toLocaleString()}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No lead history recorded.</p>}
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Activity timeline</h3>
                  {leadDetails.data.activities.length ? <ul className="mt-2 space-y-2">{leadDetails.data.activities.map((activity) => <li key={activity._id} className="text-sm text-secondary"><span className="font-medium text-heading">{activity.summary}</span><span className="ml-2 text-xs">{new Date(activity.createdAt).toLocaleString()}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No activity recorded yet.</p>}
                </section>
              </div>
            )}
      </Modal>
      <Modal open={Boolean(detailCustomer)} title={detailCustomer?.name || "Customer details"} description={detailCustomer?.company || detailCustomer?.email || "Customer profile and related activity"} onClose={() => setDetailCustomer(null)}>
        {customerDetails.isPending ? <p className="py-6 text-sm text-secondary">Loading customer details…</p>
          : customerDetails.isError ? <ErrorState title="Customer details could not be loaded" onRetry={() => customerDetails.refetch()} />
            : (
              <div className="max-h-[65vh] space-y-5 overflow-y-auto">
                <section>
                  <h3 className="text-sm font-bold text-heading">Contact persons</h3>
                  <div className="mt-2 space-y-2">
                    {(customerDetails.data?.customer.contacts || []).length ? customerDetails.data.customer.contacts.map((contact, index) => (
                      <p key={`${contact.email}-${index}`} className="text-sm text-secondary">{contact.name}{contact.title ? ` · ${contact.title}` : ""}{contact.email ? ` · ${contact.email}` : ""}</p>
                    )) : <p className="text-sm text-secondary">No additional contacts.</p>}
                  </div>
                  <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
                    event.preventDefault();
                    const contacts = customerDetails.data.customer.contacts || [];
                    const next = contactForm.isPrimary ? contacts.map((contact) => ({ ...contact, isPrimary: false })) : [...contacts];
                    next.push(contactForm);
                    saveContact.mutate(next);
                  }}>
                    <Input label="Contact name" value={contactForm.name} onChange={(event) => setContactForm((value) => ({ ...value, name: event.target.value }))} required />
                    <Input label="Job title" value={contactForm.title} onChange={(event) => setContactForm((value) => ({ ...value, title: event.target.value }))} />
                    <Input label="Email" type="email" value={contactForm.email} onChange={(event) => setContactForm((value) => ({ ...value, email: event.target.value }))} />
                    <Input label="Phone" value={contactForm.phone} onChange={(event) => setContactForm((value) => ({ ...value, phone: event.target.value }))} />
                    <label className="flex items-center gap-2 text-xs text-secondary sm:col-span-2"><input type="checkbox" checked={contactForm.isPrimary} onChange={(event) => setContactForm((value) => ({ ...value, isPrimary: event.target.checked }))} /> Primary contact</label>
                    <Button type="submit" size="sm" loading={saveContact.isPending} className="sm:col-span-2">Add contact</Button>
                  </form>
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Purchase history</h3>
                  {customerDetails.data?.customer.purchaseHistory?.length ? <ul className="mt-2 space-y-1">{customerDetails.data.customer.purchaseHistory.map((purchase) => <li key={purchase._id || purchase.payment} className="text-sm text-secondary">{formatCurrency(purchase.amount, purchase.currency)} · {new Date(purchase.purchasedAt).toLocaleDateString()}</li>)}</ul> : <p className="mt-2 text-sm text-secondary">No payments recorded.</p>}
                  <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
                    event.preventDefault();
                    recordPayment.mutate();
                  }}>
                    <Input label="Payment amount" type="number" min="0.01" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm((value) => ({ ...value, amount: event.target.value }))} required />
                    <Select label="Payment method" value={paymentForm.method} onChange={(event) => setPaymentForm((value) => ({ ...value, method: event.target.value }))}>
                      {["cash", "bank_transfer", "card", "check", "other"].map((method) => <option key={method} value={method}>{formatLabel(method)}</option>)}
                    </Select>
                    <Input label="Currency (ISO code)" value={paymentForm.currency || defaultCurrency} maxLength={3} onChange={(event) => setPaymentForm((value) => ({ ...value, currency: event.target.value.toUpperCase() }))} />
                    <Input label="Payment note" value={paymentForm.notes} maxLength={1000} onChange={(event) => setPaymentForm((value) => ({ ...value, notes: event.target.value }))} />
                    <Button type="submit" size="sm" loading={recordPayment.isPending} className="sm:col-span-2">Record payment</Button>
                  </form>
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Documents</h3>
                  {customerDetails.data?.customer.documents?.length ? <ul className="mt-2 space-y-1">{customerDetails.data.customer.documents.map((document) => <li key={document.publicId}><button type="button" className="text-sm font-medium text-primary hover:underline" onClick={async () => {
                    try {
                      const { data } = await api.get(`/crm/customers/${detailCustomer._id}/documents/${document._id}`);
                      window.open(data.data.url, "_blank", "noopener,noreferrer");
                    } catch (error) {
                      toast.error(error.response?.data?.message || "Protected document could not be opened.");
                    }
                  }}>{document.name}</button></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No documents uploaded.</p>}
                  <label className="mt-3 block text-xs font-medium text-secondary">Upload protected document
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) uploadDocument.mutate(file);
                      event.target.value = "";
                    }} className="mt-1 block w-full text-sm" />
                  </label>
                  {uploadDocument.isPending && <p role="status" className="mt-2 text-xs text-secondary">Uploading document…</p>}
                </section>
                {[
                  ["Quotations", customerDetails.data?.quotations, "title", "status"],
                  ["Contracts", customerDetails.data?.contracts, "title", "status"],
                  ["Projects", customerDetails.data?.projects, "name", "status"],
                  ["Support tickets", customerDetails.data?.tickets, "subject", "status"],
                ].map(([label, related, titleField, statusField]) => (
                  <section key={label}>
                    <h3 className="text-sm font-bold text-heading">{label}</h3>
                    {related?.length ? <ul className="mt-2 space-y-1.5">{related.map((record) => <li key={record._id} className="flex justify-between gap-3 text-sm text-secondary"><span className="truncate">{record[titleField]}</span><span>{formatLabel(record[statusField])}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No related records.</p>}
                  </section>
                ))}
                <section>
                  <h3 className="text-sm font-bold text-heading">Communications and meetings</h3>
                  {customerDetails.data?.communications?.length ? (
                    <ul className="mt-2 space-y-2">
                      {customerDetails.data.communications.map((communication) => (
                        <li key={communication._id} className="rounded-lg border border-border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium text-heading">{communication.subject}</span>
                            <Badge>{formatLabel(communication.type)}</Badge>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-secondary">{communication.message}</p>
                          <p className="mt-1 text-xs text-secondary">
                            {communication.scheduledAt
                              ? `Scheduled ${new Date(communication.scheduledAt).toLocaleString()}`
                              : new Date(communication.createdAt).toLocaleString()}
                            {communication.emailStatus === "sent" ? " · Email sent" : ""}
                            {communication.emailStatus === "failed" ? " · Email delivery failed" : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-secondary">No communications or meetings recorded.</p>}
                </section>
                <section>
                  <h3 className="text-sm font-bold text-heading">Activity timeline</h3>
                  {customerDetails.data?.activities?.length ? <ul className="mt-2 space-y-2">{customerDetails.data.activities.map((activity) => <li key={activity._id} className="text-sm text-secondary"><span className="font-medium text-heading">{activity.summary}</span><span className="ml-2 text-xs">{new Date(activity.createdAt).toLocaleString()}</span></li>)}</ul> : <p className="mt-2 text-sm text-secondary">No activity recorded yet.</p>}
                </section>
              </div>
            )}
      </Modal>
    </section>
  );
}
