import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "../api/client";
import { queryClient } from "../api/queryClient";
import { useCurrentUser } from "../features/auth/hooks";
import {
  Avatar,
  Badge,
  ConfirmDialog,
  DataTable,
  ErrorState,
  PageHeader,
  Pagination,
  Select,
  SkeletonLoader,
} from "../components/ui";
import { getErrorMessage } from "../utils/errors";

const pageSize = 10;

function formatRole(role = "") {
  return role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function RolesPage() {
  const [page, setPage] = useState(1);
  const [pendingChange, setPendingChange] = useState(null);
  const { data: currentUser } = useCurrentUser();
  const roleDefinitions = useQuery({
    queryKey: ["roles"],
    queryFn: async () => {
      const { data } = await api.get("/users/roles");
      return data.data.items;
    },
  });
  const employees = useQuery({
    queryKey: ["employees", "roles"],
    queryFn: async () => {
      const { data: firstPage } = await api.get("/users", { params: { page: 1, limit: 100 } });
      const totalPages = Math.ceil(firstPage.data.total / firstPage.data.limit);
      const remainingPages = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
          api.get("/users", { params: { page: index + 2, limit: 100 } }),
        ),
      );
      return {
        ...firstPage.data,
        users: [
          ...firstPage.data.users,
          ...remainingPages.flatMap((response) => response.data.data.users),
        ],
      };
    },
  });
  const changeRole = useMutation({
    mutationFn: ({ id, role }) => api.patch(`/users/${id}/role`, { role }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast.success("Employee role updated");
      setPendingChange(null);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const employeeList = useMemo(() => employees.data?.users ?? [], [employees.data?.users]);
  const pageCount = Math.max(1, Math.ceil(employeeList.length / pageSize));
  const pageEmployees = useMemo(
    () => employeeList.slice((page - 1) * pageSize, page * pageSize),
    [employeeList, page],
  );
  const columns = [
    {
      key: "employee",
      label: "Employee",
      render: (employee) => (
        <div className="flex items-center gap-3">
          <Avatar firstName={employee.firstName} lastName={employee.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-heading">{employee.firstName} {employee.lastName}</p>
            <p className="truncate text-xs text-secondary">{employee.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      label: "Assigned role",
      render: (employee) => <Badge tone={employee.role === "ADMIN" ? "primary" : "neutral"}>{formatRole(employee.role)}</Badge>,
    },
    {
      key: "status",
      label: "Status",
      render: (employee) => <Badge tone={employee.status === "active" ? "success" : "neutral"}>{employee.status}</Badge>,
    },
    {
      key: "actions",
      label: "Change role",
      render: (employee) => (
        <Select
          aria-label={`Change role for ${employee.firstName} ${employee.lastName}`}
          value={employee.role}
          disabled={employee._id === currentUser?._id}
          onChange={(event) => setPendingChange({ employee, role: event.target.value })}
        >
          {(roleDefinitions.data || []).map((item) => <option key={item.role} value={item.role}>{formatRole(item.role)}</option>)}
        </Select>
      ),
    },
  ];

  if (roleDefinitions.isPending || employees.isPending) {
    return <section className="space-y-5"><PageHeader eyebrow="Administration" title="Roles & permissions" /><SkeletonLoader rows={6} /></section>;
  }
  if (roleDefinitions.isError || employees.isError) {
    return <section className="space-y-5"><PageHeader eyebrow="Administration" title="Roles & permissions" /><ErrorState title="Access details could not be loaded" description={getErrorMessage(roleDefinitions.error || employees.error)} onRetry={() => { roleDefinitions.refetch(); employees.refetch(); }} /></section>;
  }

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Roles & permissions"
        description="Review the permissions granted by each organization role and manage employee assignments."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        {roleDefinitions.data.map((definition) => {
          const assigned = employeeList.filter((employee) => employee.role === definition.role);
          return (
            <article key={definition.role} className="rounded-card border border-border bg-white p-5 card-shadow">
              <header className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary"><ShieldCheck size={19} aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-heading">{formatRole(definition.role)}</h2>
                    <p className="mt-1 text-xs text-secondary">{assigned.length} assigned employee{assigned.length === 1 ? "" : "s"}</p>
                  </div>
                </div>
                <Badge tone={definition.role === "ADMIN" ? "primary" : "neutral"}>{definition.permissions.length} permissions</Badge>
              </header>
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">Permissions</p>
                <div className="flex flex-wrap gap-1.5">
                  {definition.permissions.map((permission) => <Badge key={permission}>{permission}</Badge>)}
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">Assigned employees</p>
                {assigned.length ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-2">
                    {assigned.map((employee) => (
                      <li key={employee._id} className="flex items-center gap-2 text-xs text-heading">
                        <Avatar firstName={employee.firstName} lastName={employee.lastName} size="sm" />
                        <span>{employee.firstName} {employee.lastName}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-secondary">No employees currently have this role.</p>}
              </div>
            </article>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <header className="border-b border-border p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-heading">Organization role assignments</h2>
          <p className="mt-1 text-xs text-secondary">Role changes use the existing administrator-only, organization-scoped employee API.</p>
        </header>
        <div className="hidden sm:block"><DataTable columns={columns} rows={pageEmployees} /></div>
        <div className="divide-y divide-border px-4 sm:hidden">
          {pageEmployees.map((employee) => (
            <article key={employee._id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <Avatar firstName={employee.firstName} lastName={employee.lastName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-heading">{employee.firstName} {employee.lastName}</p>
                  <p className="truncate text-xs text-secondary">{employee.email}</p>
                </div>
              </div>
              <Select
                aria-label={`Change role for ${employee.firstName} ${employee.lastName}`}
                value={employee.role}
                disabled={employee._id === currentUser?._id}
                onChange={(event) => setPendingChange({ employee, role: event.target.value })}
              >
                {roleDefinitions.data.map((item) => <option key={item.role} value={item.role}>{formatRole(item.role)}</option>)}
              </Select>
            </article>
          ))}
        </div>
        <Pagination page={page} pageCount={pageCount} total={employeeList.length} onPageChange={setPage} />
      </section>

      <ConfirmDialog
        open={Boolean(pendingChange)}
        title="Confirm role change"
        description={pendingChange ? `Change ${pendingChange.employee.firstName} ${pendingChange.employee.lastName}'s role to ${formatRole(pendingChange.role)}? Their active sessions will be revoked.` : ""}
        confirmLabel="Update role"
        loading={changeRole.isPending}
        onConfirm={() => pendingChange && changeRole.mutate({ id: pendingChange.employee._id, role: pendingChange.role })}
        onClose={() => setPendingChange(null)}
      />
    </section>
  );
}
