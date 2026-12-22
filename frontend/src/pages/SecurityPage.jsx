import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound, LockKeyhole, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import { queryClient } from "../api/queryClient";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, SkeletonLoader } from "../components/ui";
import { useAuth } from "../features/auth/authContext";
import { useCurrentUser, useRevokeSession, useSessions } from "../features/auth/hooks";
import { getErrorMessage } from "../utils/errors";

export function SecurityPage() {
  const [error, setError] = useState("");
  const [confirmType, setConfirmType] = useState("");
  const [sessionToRevoke, setSessionToRevoke] = useState(null);
  const sessions = useSessions();
  const currentUser = useCurrentUser();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const revokeSession = useRevokeSession();
  const logs = useQuery({
    queryKey: ["security", "logs"],
    queryFn: async () => {
      const { data } = await api.get("/auth/security-logs");
      return data.data.logs;
    },
    enabled: currentUser.data?.role === "ADMIN",
    retry: false,
  });

  const logoutOthers = useMutation({
    mutationFn: () => api.post("/auth/logout-others"),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["security", "sessions"] });
      setConfirmType("");
      toast.success("Other sessions have been signed out");
    },
    onError: (cause) => setError(getErrorMessage(cause)),
  });

  const logoutAll = useMutation({
    mutationFn: () => api.post("/auth/logout-all"),
    onSuccess: () => {
      setUser(null);
      setConfirmType("");
      navigate("/login", { replace: true });
      toast.success("All devices have been signed out");
    },
    onError: (cause) => setError(getErrorMessage(cause)),
  });

  async function confirmSessionRevoke() {
    if (!sessionToRevoke) return;
    setError("");
    try {
      await revokeSession.mutateAsync(sessionToRevoke._id);
      const current = sessionToRevoke.current;
      setSessionToRevoke(null);
      if (current) {
        setUser(null);
        navigate("/login", { replace: true });
        return;
      }
      toast.success("Device session revoked");
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function confirmLogoutOthers() {
    setError("");
    try {
      await logoutOthers.mutateAsync();
    } catch {
      setConfirmType("");
    }
  }

  async function confirmLogoutAll() {
    setError("");
    try {
      await logoutAll.mutateAsync();
    } catch {
      setConfirmType("");
    }
  }

  return (
    <section className="space-y-5">
      <PageHeader
        eyebrow="Account protection"
        title="Security & devices"
        description="Review sign-in protection and manage the devices connected to your account."
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="flex items-start gap-4 rounded-card border border-border bg-white p-5 card-shadow sm:p-6">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-heading">Email verification</h2>
              <Badge tone="success">Required</Badge>
            </div>
            <p className="mt-1.5 text-sm leading-5 text-secondary">
              A one-time code is emailed after every correct password sign-in.
            </p>
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-success">
              <LockKeyhole size={14} aria-hidden="true" /> Active on this account
            </p>
          </div>
        </article>

        <article className="flex items-start gap-4 rounded-card border border-border bg-white p-5 card-shadow sm:p-6">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <KeyRound size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-sm font-bold text-heading">Password</h2>
            <p className="mt-1.5 text-sm leading-5 text-secondary">
              Use a strong, unique passphrase and update it whenever you need to.
            </p>
            <Link to="/password" className="mt-3 inline-flex text-xs font-semibold text-primary transition hover:text-primary-hover">
              Change password <span aria-hidden="true" className="ml-1">→</span>
            </Link>
          </div>
        </article>
      </section>

      <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
              <MonitorSmartphone size={19} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-sm font-bold text-heading">Active sessions and devices</h2>
                {sessions.data && <Badge>{sessions.data.length} active</Badge>}
              </div>
              <p className="mt-1 text-xs text-secondary">Sessions expire automatically after 24 hours.</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmType("others")}
              disabled={logoutOthers.isPending || !sessions.data?.some((session) => !session.current)}
            >
              Sign out other devices
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmType("all")}
              disabled={logoutAll.isPending || !sessions.data?.length}
            >
              Sign out all devices
            </Button>
          </div>
        </div>

        {error && <div className="p-4 sm:px-5"><ErrorState title={error} /></div>}

        {sessions.isPending ? (
          <div className="p-5"><SkeletonLoader rows={3} /></div>
        ) : sessions.isError ? (
          <div className="p-4 sm:p-5"><ErrorState title="Sessions could not be loaded" description={getErrorMessage(sessions.error)} onRetry={() => sessions.refetch()} /></div>
        ) : sessions.data.length === 0 ? (
          <EmptyState icon={MonitorSmartphone} title="No active sessions found" description="Your signed-in devices will appear here." />
        ) : (
          <div className="divide-y divide-border">
            {sessions.data.map((session) => (
              <SessionRow
                key={session._id}
                session={session}
                onRevoke={() => setSessionToRevoke(session)}
                disabled={revokeSession.isPending}
              />
            ))}
          </div>
        )}
      </section>

      {currentUser.data?.role === "ADMIN" && (
        <section className="overflow-hidden rounded-card border border-border bg-white card-shadow">
          <header className="border-b border-border px-5 py-4">
            <h2 className="font-heading text-sm font-bold text-heading">Recent security activity</h2>
            <p className="mt-1 text-xs text-secondary">Recent account events for your organization</p>
          </header>
          {logs.isPending ? (
            <div className="p-5"><SkeletonLoader rows={3} /></div>
          ) : logs.isError ? (
            <div className="p-4 sm:p-5"><ErrorState title="Security activity could not be loaded" description={getErrorMessage(logs.error)} onRetry={() => logs.refetch()} /></div>
          ) : logs.data.length === 0 ? (
            <EmptyState title="No recent security activity" description="New account events will appear here." />
          ) : (
            <ul className="divide-y divide-border px-5">
              {logs.data.map((entry) => (
                <li key={entry._id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm font-medium capitalize text-heading">{entry.action.replaceAll(".", " ")}</span>
                  <time className="text-xs text-secondary" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmType === "others"}
        title="Sign out other devices?"
        description="All other active sessions for your account will be revoked. This device will remain signed in."
        confirmLabel="Sign out other devices"
        loading={logoutOthers.isPending}
        onConfirm={confirmLogoutOthers}
        onClose={() => setConfirmType("")}
      />
      <ConfirmDialog
        open={confirmType === "all"}
        title="Sign out all devices?"
        description="This will end every active session, including the device you are using now."
        confirmLabel="Sign out all devices"
        loading={logoutAll.isPending}
        onConfirm={confirmLogoutAll}
        onClose={() => setConfirmType("")}
      />
      <ConfirmDialog
        open={Boolean(sessionToRevoke)}
        title="Sign out this device?"
        description={sessionToRevoke?.current ? "You will be signed out of this device." : `This will revoke the session for ${sessionToRevoke?.deviceName || "this device"}.`}
        confirmLabel="Sign out device"
        loading={revokeSession.isPending}
        onConfirm={confirmSessionRevoke}
        onClose={() => setSessionToRevoke(null)}
      />
    </section>
  );
}

function SessionRow({ session, onRevoke, disabled }) {
  const signedIn = new Date(session.createdAt).toLocaleString();
  const lastActive = new Date(session.lastActivity).toLocaleString();

  return (
    <article className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${session.current ? "bg-primary-light text-primary" : "bg-slate-100 text-slate-600"}`}>
          <MonitorSmartphone size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-heading">{session.deviceName || "Unknown device"}</p>
            {session.current && <Badge tone="success">Current device</Badge>}
          </div>
          <p className="mt-1 truncate text-xs text-secondary">
            {[session.browser, session.operatingSystem, session.deviceType].filter(Boolean).join(" · ") || "Device details unavailable"}
          </p>
          <p className="mt-1 break-words text-xs text-secondary">
            {session.ipAddress ? `IP ${session.ipAddress} · ` : ""}Signed in {signedIn} · Last active {lastActive}
          </p>
        </div>
      </div>
      <Button variant="secondary" size="sm" onClick={onRevoke} disabled={disabled} className="self-start sm:self-center">
        Sign out
      </Button>
    </article>
  );
}
