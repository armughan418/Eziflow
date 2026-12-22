import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { DashboardLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoadingSpinner } from "./components/ui";
import { useCurrentUser } from "./features/auth/hooks";
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const MfaPage = lazy(() =>
  import("./pages/MfaPage").then((module) => ({ default: module.MfaPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/PasswordPages").then((module) => ({
    default: module.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("./pages/PasswordPages").then((module) => ({
    default: module.ResetPasswordPage,
  })),
);
const ChangePasswordPage = lazy(() =>
  import("./pages/PasswordPages").then((module) => ({
    default: module.ChangePasswordPage,
  })),
);
const InvitationPage = lazy(() =>
  import("./pages/InvitationPages").then((module) => ({
    default: module.InvitationPage,
  })),
);
const VerifyEmailPage = lazy(() =>
  import("./pages/InvitationPages").then((module) => ({
    default: module.VerifyEmailPage,
  })),
);
const SecurityPage = lazy(() =>
  import("./pages/SecurityPage").then((module) => ({
    default: module.SecurityPage,
  })),
);
const EmployeesPage = lazy(() =>
  import("./pages/EmployeesPage").then((module) => ({
    default: module.EmployeesPage,
  })),
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((module) => ({ default: module.ReportsPage })),
);
const NotificationsPage = lazy(() =>
  import("./pages/NotificationsPage").then((module) => ({ default: module.NotificationsPage })),
);
const RolesPage = lazy(() =>
  import("./pages/RolesPage").then((module) => ({ default: module.RolesPage })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((module) => ({ default: module.SettingsPage })),
);
const UnauthorizedPage = lazy(() =>
  import("./pages/UnauthorizedPage").then((module) => ({
    default: module.UnauthorizedPage,
  })),
);
const ComingSoonPage = lazy(() =>
  import("./pages/ComingSoonPage").then((module) => ({
    default: module.ComingSoonPage,
  })),
);
const CrmModulePage = lazy(() =>
  import("./pages/CrmModulePage").then((module) => ({
    default: module.CrmModulePage,
  })),
);
function GuestOnly() {
  const currentUser = useCurrentUser();
  if (currentUser.isPending) {
    return <main className="grid min-h-screen place-items-center"><LoadingSpinner label="Checking secure session" /></main>;
  }
  if (currentUser.data) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
function AdminOnly() {
  const currentUser = useCurrentUser();
  if (currentUser.isPending) {
    return <main className="grid min-h-screen place-items-center"><LoadingSpinner label="Checking access" /></main>;
  }
  if (currentUser.data?.role !== "ADMIN") return <Navigate to="/403" replace />;
  return <Outlet />;
}

function App() {
  return (
    <>
      <Suspense
        fallback={
          <main className="grid min-h-screen place-items-center"><LoadingSpinner label="Loading secure workspace" size="lg" /></main>
        }
      >
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/mfa" element={<MfaPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invitation" element={<InvitationPage />} />
          </Route>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/security" element={<SecurityPage />} />
              <Route path="/password" element={<ChangePasswordPage />} />
              <Route path="/crm/:module" element={<CrmModulePage />} />
              <Route path="/coming-soon/:module" element={<ComingSoonPage />} />
              <Route element={<AdminOnly />}>
                <Route path="/employees" element={<EmployeesPage />} />
                <Route path="/roles" element={<RolesPage />} />
              </Route>
              <Route path="/403" element={<UnauthorizedPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default App;
