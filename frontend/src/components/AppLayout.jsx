import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  FileSignature,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  Search,
  Settings,
  ShieldCheck,
  Target,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useCurrentUser, useLogout, usePermissions } from "../features/auth/hooks";
import { Avatar, Breadcrumbs } from "./ui";
import { api } from "../api/client";
import { getNotificationPath } from "../utils/notificationRoutes";

const navigationGroups = (can, isAdmin) => [
  {
    label: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, visible: true },
      { to: "/notifications", label: "Notifications", icon: Bell, visible: true },
    ],
  },
  {
    label: "Sales",
    items: [
      { to: "/crm/leads", label: "Leads", icon: Users, visible: can("leads:read") || can("leads:assigned:manage") },
      { to: "/crm/customers", label: "Customers", icon: Building2, visible: can("customers:read") || can("customers:assigned:manage") || can("customers:relevant:read") },
      { to: "/crm/sales-pipeline", label: "Sales Pipeline", icon: Target, visible: can("opportunities:manage") || can("opportunities:assigned:manage") },
      { to: "/crm/quotations", label: "Quotations", icon: FileText, visible: can("quotations:approve") || can("quotations:create") },
      { to: "/crm/contracts", label: "Contracts", icon: FileSignature, visible: isAdmin },
    ],
  },
  {
    label: "Operations",
    items: [
      { to: "/crm/projects", label: "Projects", icon: FolderKanban, visible: can("projects:assigned:manage") },
      { to: "/crm/communications", label: "Communication", icon: MessageSquare, visible: isAdmin || can("communications:manage") || can("tickets:assigned:manage") },
      { to: "/crm/tickets", label: "Support Tickets", icon: LifeBuoy, visible: can("tickets:assigned:manage") || can("tickets:resolve") },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/dashboard", label: "Analytics", icon: BarChart3, visible: can("sales-reports:read") },
      { to: "/reports", label: "Reports", icon: BarChart3, visible: can("sales-reports:read") || can("reports:read") },
    ],
  },
  {
    label: "Administration",
    items: [
      { to: "/employees", label: "Employees", icon: Users, visible: isAdmin },
      { to: "/roles", label: "Roles & permissions", icon: ShieldCheck, visible: isAdmin },
      { to: "/settings", label: "Settings", icon: Settings, visible: isAdmin },
      { to: "/security", label: "Security", icon: ShieldCheck, visible: true },
    ],
  },
];

function getPageTitle(pathname) {
  const knownTitles = {
    "/dashboard": "Dashboard",
    "/notifications": "Notifications",
    "/employees": "Employees",
    "/security": "Security",
    "/reports": "Reports",
    "/roles": "Roles & permissions",
    "/settings": "Settings",
    "/password": "Change password",
    "/403": "Access restricted",
  };
  if (knownTitles[pathname]) return knownTitles[pathname];
  if (pathname.startsWith("/crm/")) {
    const moduleName = pathname.split("/").at(-1);
    const crmTitles = {
      leads: "Leads",
      customers: "Customers",
      "sales-pipeline": "Sales Pipeline",
      quotations: "Quotations",
      contracts: "Contracts",
      projects: "Projects",
      communications: "Communication",
      tickets: "Support Tickets",
    };
    return crmTitles[moduleName] || "CRM";
  }
  if (pathname.startsWith("/coming-soon/")) {
    return pathname.split("/").at(-1).split("-").map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
  }
  return "Workspace";
}

function SidebarLink({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/dashboard"}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? `${item.label}${item.to.startsWith("/coming-soon/") ? ", coming soon" : ""}` : undefined}
      className={({ isActive }) => `group flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${collapsed ? "lg:justify-center lg:px-0" : ""} ${isActive ? "bg-white font-semibold text-primary" : "font-medium text-white/90 hover:bg-white/15 hover:text-white"}`}
    >
      <Icon size={18} aria-hidden="true" className="shrink-0" />
      <span className={`min-w-0 flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
      {item.to.startsWith("/coming-soon/") && !collapsed && (
        <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/80">Soon</span>
      )}
    </NavLink>
  );
}

export function DashboardLayout() {
  const { data: user } = useCurrentUser();
  const { isAdmin, can } = usePermissions();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [workspaceSearch, setWorkspaceSearch] = useState("");
  const [searchState, setSearchState] = useState({ open: false, path: "" });
  const profileMenuRef = useRef(null);
  const searchOpen = searchState.open && searchState.path === location.pathname;
  const deferredSearch = useDeferredValue(workspaceSearch.trim());
  const globalSearch = useQuery({
    queryKey: ["workspace-search", deferredSearch],
    queryFn: async () => {
      const { data } = await api.get("/crm/search", { params: { q: deferredSearch } });
      return data.data.items;
    },
    enabled: deferredSearch.length >= 2,
    staleTime: 10_000,
  });
  const notifications = useQuery({
    queryKey: ["crm", "notifications"],
    queryFn: async () => {
      const { data } = await api.get("/crm/notifications", { params: { limit: 8 } });
      return data.data;
    },
  });
  const markRead = useMutation({
    mutationFn: (id) => api.patch(`/crm/notifications/${id}/read`),
    onSuccess: async () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crm", "notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["crm", "notification-history"] }),
    ]),
  });
  const title = getPageTitle(location.pathname);
  const searchResults = globalSearch.data || [];
  function setSearchOpen(open) {
    setSearchState({ open, path: location.pathname });
  }

  function openSearchResult(result) {
    const modulePath = result.resource === "deals" ? "sales-pipeline" : result.resource;
    navigate(`/crm/${modulePath}?search=${encodeURIComponent(workspaceSearch.trim())}`);
    setWorkspaceSearch("");
    setSearchOpen(false);
  }
  useEffect(() => {
    if (!user?._id) return undefined;
    const apiBase = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? "/api/v1" : "http://localhost:5000/api/v1");
    const socket = io(new URL(apiBase, window.location.origin).origin, {
      path: "/api/v1/socket.io",
      withCredentials: true,
    });
    socket.on("notification:new", () => {
      queryClient.invalidateQueries({ queryKey: ["crm", "notifications"] });
      queryClient.invalidateQueries({ queryKey: ["crm", "notification-history"] });
    });
    return () => socket.disconnect();
  }, [queryClient, user?._id]);
  useEffect(() => {
    function closeProfileMenu(event) {
      if (event.type === "keydown") {
        if (event.key !== "Escape" || !profileMenuRef.current?.open) return;
        profileMenuRef.current?.querySelector("summary")?.focus();
      }
      if (event.type === "pointerdown" && profileMenuRef.current?.contains(event.target)) return;
      if (profileMenuRef.current) profileMenuRef.current.open = false;
    }

    document.addEventListener("pointerdown", closeProfileMenu);
    document.addEventListener("keydown", closeProfileMenu);
    return () => {
      document.removeEventListener("pointerdown", closeProfileMenu);
      document.removeEventListener("keydown", closeProfileMenu);
    };
  }, []);
  const groups = useMemo(
    () => navigationGroups(can, isAdmin).map((group) => ({
      ...group,
      items: group.items.filter((item) => item.visible),
    })).filter((group) => group.items.length),
    [can, isAdmin],
  );

  async function handleLogout() {
    try {
      await logout.mutateAsync();
      toast.success("You have been signed out");
    } catch {
      toast.error("Your session could not be ended cleanly");
    } finally {
      navigate("/login", { replace: true });
    }
  }

  function sidebarContents() {
    const isDesktopCollapsed = collapsed && !mobileOpen;
    return (
      <>
        <div className={`flex h-[72px] shrink-0 items-center justify-between border-b border-white/20 px-4 ${isDesktopCollapsed ? "lg:justify-center lg:px-2" : ""}`}>
          <Link to="/dashboard" aria-label="Ezitech Workflow dashboard" className={`flex min-w-0 items-center gap-3 ${isDesktopCollapsed ? "lg:justify-center" : ""}`} onClick={() => setMobileOpen(false)}>
            <img src="/images/logo.jpg" alt="Ezitech Workflow logo" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            <span className={`min-w-0 ${isDesktopCollapsed ? "lg:hidden" : ""}`}>
              <span className="block truncate font-heading text-sm font-bold text-white">Ezitech Workflow</span>
              <span className="mt-0.5 block truncate text-[11px] text-white/75">Workflow workspace</span>
            </span>
          </Link>
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-white/80 hover:bg-white/15 hover:text-white lg:hidden">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Main navigation" className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {groups.map((group) => (
            <section key={group.label}>
              <h2 className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.13em] text-white/60 ${isDesktopCollapsed ? "lg:sr-only" : ""}`}>
                {group.label}
              </h2>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <SidebarLink key={item.to} item={item} collapsed={isDesktopCollapsed} onNavigate={() => setMobileOpen(false)} />
                ))}
              </div>
            </section>
          ))}
        </nav>
        <div className={`border-t border-white/20 px-4 py-4 text-[11px] text-white/75 ${isDesktopCollapsed ? "lg:hidden" : ""}`}>
          <span className="font-semibold text-white">Ezitech Workflow</span>
          <span className="mt-0.5 block">Secure organization workspace</span>
        </div>
      </>
    );
  }

  const breadcrumbItems = location.pathname === "/dashboard"
    ? [{ label: "Dashboard" }]
    : [{ label: "Dashboard", to: "/dashboard" }, { label: title }];

  return (
    <div className="min-h-dvh bg-app text-heading lg:flex">
      {mobileOpen && (
        <button type="button" aria-label="Close navigation drawer" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden" />
      )}
      <aside className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-[270px] shrink-0 flex-col border-r border-white/15 bg-sidebar transition-[width,transform] duration-200 lg:sticky lg:inset-auto lg:top-0 lg:z-auto lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full invisible pointer-events-none lg:visible lg:pointer-events-auto"} ${collapsed ? "lg:w-[72px]" : "lg:w-[250px]"}`}>
        {sidebarContents()}
      </aside>
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[72px] shrink-0 items-center gap-3 border-b border-border bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:pl-5">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-secondary transition hover:bg-slate-50 hover:text-heading lg:hidden">
            <Menu size={19} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg text-secondary transition hover:bg-slate-100 hover:text-heading lg:inline-flex">
            {collapsed ? <ChevronLeft size={19} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-base font-bold text-heading">{title}</h1>
            <p className="hidden text-[11px] text-secondary sm:block">Ezitech Workflow</p>
          </div>
          <div className="relative w-28 shrink-0 sm:w-40 xl:w-56 2xl:w-64">
            <label className="relative block">
              <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Search CRM workspace"
                aria-autocomplete="list"
                aria-expanded={searchOpen && workspaceSearch.trim().length >= 2}
                aria-controls="workspace-search-results"
                placeholder="Search records"
                value={workspaceSearch}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => { setWorkspaceSearch(event.target.value); setSearchOpen(true); }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearchOpen(false);
                  if (event.key === "Enter" && searchResults[0]) {
                    event.preventDefault();
                    openSearchResult(searchResults[0]);
                  }
                }}
                className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-xs text-heading outline-none placeholder:text-slate-400 focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
            </label>
            {searchOpen && workspaceSearch.trim().length >= 2 && (
              <section id="workspace-search-results" role="listbox" aria-label="CRM search results" className="absolute right-0 z-30 mt-2 max-h-[min(70vh,28rem)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-border bg-white py-1 shadow-xl">
                {globalSearch.isFetching ? <p className="px-4 py-4 text-xs text-secondary">Searching CRM records…</p>
                  : globalSearch.isError ? <p role="alert" className="px-4 py-4 text-xs text-danger">{globalSearch.error.response?.data?.message || "Search is unavailable."}</p>
                    : searchResults.length ? searchResults.map((result) => (
                      <button
                        key={`${result.resource}-${result.id}`}
                        type="button"
                        role="option"
                        aria-selected="false"
                        onClick={() => openSearchResult(result)}
                        className="block w-full border-b border-border px-4 py-3 text-left last:border-0 hover:bg-slate-50 focus-visible:bg-primary-light focus-visible:outline-none"
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-semibold text-heading">{result.title}</span>
                          <span className="shrink-0 rounded bg-primary-light px-2 py-0.5 text-[10px] font-semibold text-primary">{result.label}</span>
                        </span>
                        {result.subtitle && <span className="mt-1 block truncate text-xs text-secondary">{result.subtitle}</span>}
                      </button>
                    )) : <p className="px-4 py-4 text-xs text-secondary">No matching records found.</p>}
              </section>
            )}
          </div>
          <div className="relative">
            <button type="button" onClick={() => setNotificationsOpen((open) => !open)} aria-expanded={notificationsOpen} aria-label={`Notifications, ${notifications.data?.unreadCount || 0} unread`} className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-secondary transition hover:bg-slate-100 hover:text-heading">
              <Bell size={18} aria-hidden="true" />
              {notifications.data?.unreadCount > 0 && <span className="absolute right-1 top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">{notifications.data.unreadCount > 9 ? "9+" : notifications.data.unreadCount}</span>}
            </button>
            {notificationsOpen && (
              <section aria-label="Notification history" className="absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-white shadow-xl">
                <header className="flex items-center justify-between border-b border-border px-4 py-3">
                  <h2 className="text-sm font-bold text-heading">Notifications</h2>
                  <span className="text-xs text-secondary">{notifications.data?.unreadCount || 0} unread</span>
                </header>
                <div className="max-h-96 overflow-y-auto">
                  {notifications.isPending ? <p className="px-4 py-6 text-center text-sm text-secondary">Loading notifications…</p>
                    : notifications.isError ? <p role="alert" className="px-4 py-6 text-center text-sm text-danger">Notifications could not be loaded.</p>
                      : notifications.data?.items?.length ? notifications.data.items.map((item) => (
                        <article key={item._id} className={`border-b border-border px-4 py-3 last:border-0 ${item.readAt ? "" : "bg-primary-light/50"}`}>
                          <div className="flex items-start gap-3">
                            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-slate-300" : "bg-primary"}`} />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-heading">
                                {getNotificationPath(item)
                                  ? <Link to={getNotificationPath(item)} onClick={() => setNotificationsOpen(false)} className="hover:text-primary">{item.title}</Link>
                                  : item.title}
                              </p>
                              <p className="mt-1 text-xs leading-5 text-secondary">{item.message}</p>
                              <p className="mt-1 text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</p>
                            </div>
                            {!item.readAt && <button type="button" onClick={() => markRead.mutate(item._id)} disabled={markRead.isPending} className="text-[10px] font-semibold text-primary hover:underline">Mark read</button>}
                          </div>
                        </article>
                      )) : <p className="px-4 py-6 text-center text-sm text-secondary">No notifications yet.</p>}
                </div>
                <footer className="border-t border-border px-4 py-3 text-right">
                  <Link to="/notifications" onClick={() => setNotificationsOpen(false)} className="text-xs font-semibold text-primary hover:underline">View all notifications</Link>
                </footer>
              </section>
            )}
          </div>
          <details ref={profileMenuRef} className="group relative">
            <summary aria-label="Open profile menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
              <Avatar firstName={user?.firstName} lastName={user?.lastName} size="sm" />
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-border bg-white p-2 shadow-xl">
              <div className="border-b border-border px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-heading">{user?.firstName} {user?.lastName}</p>
                <p className="mt-1 truncate text-xs text-secondary">{user?.email}</p>
              </div>
              <Link to="/security" onClick={() => { profileMenuRef.current.open = false; }} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-heading transition hover:bg-slate-50">
                <ShieldCheck size={16} aria-hidden="true" /> Security settings
              </Link>
              <Link to="/settings" onClick={() => { profileMenuRef.current.open = false; }} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-heading transition hover:bg-slate-50">
                <Settings size={16} aria-hidden="true" /> Profile & workspace settings
              </Link>
              <Link to="/password" onClick={() => { profileMenuRef.current.open = false; }} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-heading transition hover:bg-slate-50">
                <Settings size={16} aria-hidden="true" /> Change password
              </Link>
              <div className="my-1 border-t border-border" />
              <button type="button" onClick={(event) => { profileMenuRef.current.open = false; handleLogout(event); }} disabled={logout.isPending} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-danger transition hover:bg-red-50 disabled:opacity-50">
                <LogOut size={16} aria-hidden="true" /> {logout.isPending ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </details>
        </header>
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <div className="mx-auto w-full max-w-[1500px]">
            <Breadcrumbs items={breadcrumbItems} />
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export const AppLayout = DashboardLayout;
