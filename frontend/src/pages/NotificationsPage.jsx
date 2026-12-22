import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import { Button, EmptyState, ErrorState, PageHeader, Pagination, Select, SkeletonLoader } from "../components/ui";
import { getNotificationPath } from "../utils/notificationRoutes";

const pageSize = 20;

export function NotificationsPage() {
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: ["crm", "notification-history", page, status],
    queryFn: async () => {
      const { data } = await api.get("/crm/notifications", {
        params: { page, limit: pageSize, readStatus: status },
      });
      return data.data;
    },
  });
  const invalidateNotifications = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["crm", "notifications"] }),
    queryClient.invalidateQueries({ queryKey: ["crm", "notification-history"] }),
  ]);
  const markRead = useMutation({
    mutationFn: (id) => api.patch(`/crm/notifications/${id}/read`),
    onSuccess: async () => {
      await invalidateNotifications();
      toast.success("Notification marked as read");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Notification could not be updated."),
  });
  const markAllRead = useMutation({
    mutationFn: () => api.patch("/crm/notifications/read-all"),
    onSuccess: async () => {
      await invalidateNotifications();
      toast.success("All notifications marked as read");
    },
    onError: (error) => toast.error(error.response?.data?.message || "Notifications could not be updated."),
  });
  const items = notifications.data?.items || [];
  const pageCount = Math.max(1, notifications.data?.pages || 1);

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Notifications"
        description="Review assignments, reminders, approvals and other CRM activity."
        action={(
          <Button
            icon={CheckCheck}
            variant="secondary"
            loading={markAllRead.isPending}
            disabled={!notifications.data?.unreadCount}
            onClick={() => markAllRead.mutate()}
          >
            Mark all as read
          </Button>
        )}
      />
      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="font-heading text-sm font-bold text-heading">Notification history</h2>
            <p className="mt-1 text-xs text-secondary">
              {notifications.data ? `${notifications.data.total} notifications · ${notifications.data.unreadCount} unread` : "Notifications for your account"}
            </p>
          </div>
          <Select
            aria-label="Filter notifications"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="sm:w-44"
          >
            <option value="all">All notifications</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
          </Select>
        </div>
        {notifications.isPending ? (
          <div className="p-5"><SkeletonLoader rows={5} /></div>
        ) : notifications.isError ? (
          <div className="p-5"><ErrorState title="Notifications could not be loaded" onRetry={() => notifications.refetch()} /></div>
        ) : items.length === 0 ? (
          <EmptyState
            title={status === "all" ? "No notifications yet" : `No ${status} notifications`}
            description="New CRM activity and reminders will appear here."
          />
        ) : (
          <>
            <div className="divide-y divide-border">
              {items.map((item) => {
                const path = getNotificationPath(item);
                const title = path ? (
                  <Link to={path} onClick={() => { if (!item.readAt) markRead.mutate(item._id); }} className="font-semibold text-heading hover:text-primary focus-visible:outline-none focus-visible:underline">
                    {item.title}
                  </Link>
                ) : <span className="font-semibold text-heading">{item.title}</span>;
                return (
                  <article key={item._id} className={`flex items-start gap-3 px-4 py-4 sm:px-5 ${item.readAt ? "" : "bg-primary-light/35"}`}>
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.readAt ? "bg-slate-300" : "bg-primary"}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{title}</p>
                      <p className="mt-1 text-sm leading-6 text-secondary">{item.message}</p>
                      <p className="mt-2 text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</p>
                    </div>
                    {!item.readAt && (
                      <Button size="sm" variant="subtle" disabled={markRead.isPending} onClick={() => markRead.mutate(item._id)}>
                        Mark read
                      </Button>
                    )}
                  </article>
                );
              })}
            </div>
            <Pagination page={page} pageCount={pageCount} total={notifications.data.total} onPageChange={setPage} />
          </>
        )}
      </section>
    </section>
  );
}
