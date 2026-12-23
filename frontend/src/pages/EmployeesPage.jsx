import { useDeferredValue, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { api } from "../api/client";
import { queryClient } from "../api/queryClient";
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
import { getErrorMessage } from "../utils/errors";

const roles = ["ADMIN", "SALES_MANAGER", "SALES_EXECUTIVE", "PROJECT_MANAGER", "SUPPORT_AGENT"];
const pageSize = 8;
const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid work email."),
  firstName: z.string().trim().min(1, "Enter a first name.").max(80),
  lastName: z.string().trim().min(1, "Enter a last name.").max(80),
  role: z.enum(roles),
}).strict();

function formatRole(role = "") {
  return role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function EmployeeActions({ employee, onSelectRole, onSelectStatus }) {
  const nextStatus = employee.status === "active" ? "inactive" : "active";
  const menuButton = "w-full rounded-md px-2.5 py-2 text-left text-xs font-medium text-heading transition hover:bg-slate-50";

  return (
    <Dropdown label={`Actions for ${employee.firstName} ${employee.lastName}`}>
      {(closeMenu) => (
        <>
          <div className="px-2.5 py-2">
            <label htmlFor={`role-${employee._id}`} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-secondary">Change role</label>
            <select
              id={`role-${employee._id}`}
              value={employee.role}
              onChange={(event) => {
                if (event.target.value === employee.role) return;
                closeMenu();
                onSelectRole(event.target.value);
              }}
              className="h-9 w-full rounded-md border border-border bg-white px-2 text-xs text-heading outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            >
              {roles.map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}
            </select>
          </div>
          <button
            type="button"
            className={`${menuButton} ${nextStatus === "inactive" ? "text-danger hover:bg-red-50" : "text-success hover:bg-green-50"}`}
            onClick={() => {
              closeMenu();
              onSelectStatus(nextStatus);
            }}
          >
            {nextStatus === "inactive" ? "Deactivate account" : "Reactivate account"}
          </button>
        </>
      )}
    </Dropdown>
  );
}

export function EmployeesPage() {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pendingAction, setPendingAction] = useState(null);
  const [error, setError] = useState("");
  const deferredSearch = useDeferredValue(search.trim());

  const employees = useQuery({
    queryKey: ["employees", page, deferredSearch, roleFilter, statusFilter],
    queryFn: async () => {
      const params = { page, limit: pageSize };
      if (deferredSearch) params.search = deferredSearch;
      if (roleFilter !== "all") params.role = roleFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      const { data } = await api.get("/users", { params });
      return data.data;
    },
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: "SALES_EXECUTIVE", email: "", firstName: "", lastName: "" },
  });

  const invite = useMutation({
    mutationFn: (values) => api.post("/auth/invite", values),
    onSuccess: async () => {
      reset({ role: "SALES_EXECUTIVE", email: "", firstName: "", lastName: "" });
      setInviteOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast.success("Employee invitation sent");
    },
    onError: (cause) => setError(getErrorMessage(cause)),
  });

  const changeRole = useMutation({
    mutationFn: ({ id, role }) => api.patch(`/users/${id}/role`, { role }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast.success("Employee role updated");
    },
  });

  const changeStatus = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/users/${id}/status`, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast.success("Employee account status updated");
    },
  });

  const pageEmployees = employees.data?.users || [];
  const totalEmployees = employees.data?.total || 0;
  const pageCount = Math.max(1, employees.data?.pages || 1);

  function updateSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function closeInvite() {
    setInviteOpen(false);
    setError("");
    invite.reset();
    reset({ role: "SALES_EXECUTIVE", email: "", firstName: "", lastName: "" });
  }

  function submitInvite(values) {
    setError("");
    invite.mutate(values);
  }

  async function confirmAction() {
    if (!pendingAction) return;
    setError("");
    try {
      if (pendingAction.type === "role") {
        await changeRole.mutateAsync({ id: pendingAction.employee._id, role: pendingAction.value });
      } else {
        await changeStatus.mutateAsync({ id: pendingAction.employee._id, status: pendingAction.value });
      }
      setPendingAction(null);
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  const columns = [
    {
      key: "employee",
      label: "Employee",
      render: (employee) => (
        <div className="flex items-center gap-3">
          <Avatar firstName={employee.firstName} lastName={employee.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-heading">{employee.firstName} {employee.lastName}</p>
            <p className="mt-0.5 truncate text-xs text-secondary">{employee.email}</p>
          </div>
        </div>
      ),
    },
    { key: "role", label: "Role", render: (employee) => <Badge tone={employee.role === "ADMIN" ? "primary" : "neutral"}>{formatRole(employee.role)}</Badge> },
    {
      key: "status",
      label: "Account status",
      render: (employee) => <Badge tone={employee.status === "active" ? "success" : "neutral"}>{employee.status}</Badge>,
    },
    {
      key: "verification",
      label: "Email",
      render: (employee) => <Badge tone={employee.isEmailVerified ? "success" : "warning"}>{employee.isEmailVerified ? "Verified" : "Pending"}</Badge>,
    },
    {
      key: "actions",
      label: "",
      render: (employee) => (
        <EmployeeActions
          employee={employee}
          onSelectRole={(role) => setPendingAction({ type: "role", employee, value: role })}
          onSelectStatus={(status) => setPendingAction({ type: "status", employee, value: status })}
        />
      ),
    },
  ];

  const actionDescription = pendingAction?.type === "role"
    ? `Change ${pendingAction.employee.firstName} ${pendingAction.employee.lastName}'s role to ${formatRole(pendingAction.value)}?`
    : `${pendingAction?.value === "inactive" ? "Deactivate" : "Reactivate"} ${pendingAction?.employee.firstName} ${pendingAction?.employee.lastName}'s account?`;
  const actionTitle = pendingAction?.type === "role" ? "Confirm role change" : "Confirm account status";
  const actionLoading = changeRole.isPending || changeStatus.isPending;

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Employee management"
        description="Invite your team and manage organization-scoped roles and access."
        action={<Button icon={UserPlus} onClick={() => setInviteOpen(true)}>Add employee</Button>}
      />

      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-heading text-sm font-bold text-heading">Team members</h2>
              <p className="mt-1 text-xs text-secondary" aria-live="polite">
                {employees.data ? `${employees.data.total} employees match the current filters` : "Manage your organization's people and access"}
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(210px,1fr)_170px_145px] lg:w-auto">
              <SearchInput value={search} onChange={(event) => updateSearch(event.target.value)} placeholder="Search employees" />
              <Select aria-label="Filter by role" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1); }}>
                <option value="all">All roles</option>
                {roles.map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}
              </Select>
              <Select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
          </div>
          {error && <ErrorState title={error} />}
          {invite.error && !inviteOpen && <ErrorState title={getErrorMessage(invite.error)} />}
        </div>

        {employees.isPending ? (
          <div className="p-5"><SkeletonLoader rows={5} /></div>
        ) : employees.isError ? (
          <div className="p-4 sm:p-5"><ErrorState title="Employees could not be loaded" description={getErrorMessage(employees.error)} onRetry={() => employees.refetch()} /></div>
        ) : pageEmployees.length === 0 ? (
          <EmptyState
            title={search || roleFilter !== "all" || statusFilter !== "all" ? "No matching employees" : "No employees yet"}
            description={search || roleFilter !== "all" || statusFilter !== "all" ? "Try changing the search or filters." : "Invite a teammate to start building your organization workspace."}
            action={!search && roleFilter === "all" && statusFilter === "all" ? <Button icon={UserPlus} onClick={() => setInviteOpen(true)}>Add employee</Button> : undefined}
          />
        ) : (
          <>
            <div className="hidden sm:block">
              <DataTable columns={columns} rows={pageEmployees} />
            </div>
            <div className="divide-y divide-border px-4 sm:hidden">
              {pageEmployees.map((employee) => (
                <article key={employee._id} className="space-y-3 py-4 first:pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar firstName={employee.firstName} lastName={employee.lastName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-heading">{employee.firstName} {employee.lastName}</p>
                        <p className="truncate text-xs text-secondary">{employee.email}</p>
                      </div>
                    </div>
                    <EmployeeActions
                      employee={employee}
                      onSelectRole={(role) => setPendingAction({ type: "role", employee, value: role })}
                      onSelectStatus={(status) => setPendingAction({ type: "status", employee, value: status })}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pl-[42px]">
                    <Badge tone={employee.role === "ADMIN" ? "primary" : "neutral"}>{formatRole(employee.role)}</Badge>
                    <Badge tone={employee.status === "active" ? "success" : "neutral"}>{employee.status}</Badge>
                    <Badge tone={employee.isEmailVerified ? "success" : "warning"}>{employee.isEmailVerified ? "Email verified" : "Email pending"}</Badge>
                  </div>
                </article>
              ))}
            </div>
            <Pagination page={page} pageCount={pageCount} total={totalEmployees} onPageChange={setPage} />
          </>
        )}
      </section>

      <Modal open={inviteOpen} title="Add an employee" description="Send a secure invitation to join your organization." onClose={closeInvite}>
        <form className="space-y-4" onSubmit={handleSubmit(submitInvite)} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input {...register("firstName")} label="First name" autoComplete="given-name" error={errors.firstName?.message} required />
            <Input {...register("lastName")} label="Last name" autoComplete="family-name" error={errors.lastName?.message} required />
          </div>
          <Input {...register("email")} label="Work email" type="email" autoComplete="email" placeholder="name@company.com" error={errors.email?.message} required />
          <Select {...register("role")} label="Role" error={errors.role?.message}>
            {roles.map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}
          </Select>
          {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeInvite}>Cancel</Button>
            <Button type="submit" icon={UserPlus} loading={isSubmitting || invite.isPending}>Send invitation</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={actionTitle}
        description={actionDescription}
        confirmLabel={pendingAction?.type === "role" ? "Update role" : pendingAction?.value === "inactive" ? "Deactivate account" : "Reactivate account"}
        loading={actionLoading}
        onConfirm={confirmAction}
        onClose={() => setPendingAction(null)}
      />
    </section>
  );
}
