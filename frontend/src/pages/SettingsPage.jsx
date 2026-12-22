import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import { queryClient } from "../api/queryClient";
import { useAuth } from "../features/auth/authContext";
import { usePermissions } from "../features/auth/hooks";
import { Button, ErrorState, Input, PageHeader, Select, SkeletonLoader } from "../components/ui";
import { getErrorMessage } from "../utils/errors";

const defaultPreferences = { assignments: true, reminders: true, approvals: true, activity: true };
const currencyOptions = ["USD", "EUR", "GBP", "PKR", "AED", "CAD", "AUD"];
const preferenceDescriptions = {
  assignments: "Lead, project and support-ticket assignments",
  reminders: "Follow-up, meeting and contract-expiry reminders",
  approvals: "Quotation approval decisions",
  activity: "Lead and customer activity updates",
};

export function SettingsPage() {
  const { isAdmin } = usePermissions();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await api.get("/settings");
      return data.data;
    },
  });
  if (settings.isPending) {
    return <section className="space-y-5"><PageHeader eyebrow="Workspace" title="Settings" /><SkeletonLoader rows={5} /></section>;
  }
  if (settings.isError) {
    return <section className="space-y-5"><PageHeader eyebrow="Workspace" title="Settings" /><ErrorState title="Settings could not be loaded" description={getErrorMessage(settings.error)} onRetry={() => settings.refetch()} /></section>;
  }
  return <SettingsForm key={settings.data.user._id} settingsData={settings.data} isAdmin={isAdmin} />;
}

function SettingsForm({ settingsData, isAdmin }) {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState({
    firstName: settingsData.user.firstName || "",
    lastName: settingsData.user.lastName || "",
    phone: settingsData.user.phone || "",
  });
  const [organization, setOrganization] = useState({
    name: settingsData.organization.name || "",
    email: settingsData.organization.email || "",
    phone: settingsData.organization.phone || "",
    address: settingsData.organization.address || "",
    defaultCurrency: settingsData.organization.defaultCurrency || "USD",
  });
  const [preferences, setPreferences] = useState({ ...defaultPreferences, ...settingsData.user.notificationPreferences });
  const refreshSettings = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["settings"] }),
      queryClient.invalidateQueries({ queryKey: ["crm"] }),
      refreshUser(),
    ]);
  };
  const saveProfile = useMutation({
    mutationFn: () => api.patch("/settings/profile", profile),
    onSuccess: async () => {
      await refreshSettings();
      toast.success("Profile updated");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const savePreferences = useMutation({
    mutationFn: () => api.patch("/settings/notifications", preferences),
    onSuccess: async () => {
      await refreshSettings();
      toast.success("Notification preferences updated");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const saveOrganization = useMutation({
    mutationFn: () => api.patch("/settings/organization", organization),
    onSuccess: async () => {
      await refreshSettings();
      toast.success("Organization settings updated");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  return (
    <section className="space-y-5">
      <PageHeader eyebrow="Workspace" title="Settings" description="Manage your profile, organization defaults and CRM notification preferences." />

      <section className="rounded-card border border-border bg-white p-5 card-shadow sm:p-6">
        <header className="mb-5">
          <h2 className="font-heading text-base font-bold text-heading">Your profile</h2>
          <p className="mt-1 text-sm text-secondary">Update the name and phone number shown to your team. Email changes require a separate verification flow.</p>
        </header>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); saveProfile.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" value={profile.firstName} maxLength={80} required onChange={(event) => setProfile((value) => ({ ...value, firstName: event.target.value }))} />
            <Input label="Last name" value={profile.lastName} maxLength={80} required onChange={(event) => setProfile((value) => ({ ...value, lastName: event.target.value }))} />
            <Input label="Email address" type="email" value={settingsData.user.email} readOnly disabled />
            <Input label="Phone number" type="tel" value={profile.phone} maxLength={40} onChange={(event) => setProfile((value) => ({ ...value, phone: event.target.value }))} />
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button type="submit" loading={saveProfile.isPending}>Save profile</Button>
            <Link to="/password" className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold text-heading transition hover:bg-slate-50">Change password</Link>
            <Link to="/security" className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold text-heading transition hover:bg-slate-50">Security settings</Link>
          </div>
        </form>
      </section>

      <section className="rounded-card border border-border bg-white p-5 card-shadow sm:p-6">
        <header className="mb-5">
          <h2 className="font-heading text-base font-bold text-heading">Notification preferences</h2>
          <p className="mt-1 text-sm text-secondary">Choose which CRM in-app notifications are saved and delivered to your account.</p>
        </header>
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); savePreferences.mutate(); }}>
          {Object.entries(preferenceDescriptions).map(([key, description]) => (
            <label key={key} className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border p-3.5">
              <span>
                <span className="block text-sm font-semibold capitalize text-heading">{key === "activity" ? "Customer and lead activity" : key}</span>
                <span className="mt-1 block text-xs text-secondary">{description}</span>
              </span>
              <input
                type="checkbox"
                checked={Boolean(preferences[key])}
                onChange={(event) => setPreferences((value) => ({ ...value, [key]: event.target.checked }))}
                className="mt-1 h-4 w-4 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
          ))}
          <div className="border-t border-border pt-4">
            <Button type="submit" loading={savePreferences.isPending}>Save preferences</Button>
          </div>
        </form>
      </section>

      <section className="rounded-card border border-border bg-white p-5 card-shadow sm:p-6">
        <header className="mb-5">
          <h2 className="font-heading text-base font-bold text-heading">Organization</h2>
          <p className="mt-1 text-sm text-secondary">{isAdmin ? "Manage the organization profile and default currency for new quotations and payments." : "Organization details are managed by an administrator."}</p>
        </header>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); saveOrganization.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Organization name" value={organization.name} maxLength={120} required disabled={!isAdmin} onChange={(event) => setOrganization((value) => ({ ...value, name: event.target.value }))} />
            <Input label="Organization email" type="email" value={organization.email} maxLength={254} disabled={!isAdmin} onChange={(event) => setOrganization((value) => ({ ...value, email: event.target.value }))} />
            <Input label="Organization phone" type="tel" value={organization.phone} maxLength={40} disabled={!isAdmin} onChange={(event) => setOrganization((value) => ({ ...value, phone: event.target.value }))} />
            <Select label="Default currency" value={organization.defaultCurrency} disabled={!isAdmin} onChange={(event) => setOrganization((value) => ({ ...value, defaultCurrency: event.target.value }))}>
              {!currencyOptions.includes(organization.defaultCurrency) && <option value={organization.defaultCurrency}>{organization.defaultCurrency}</option>}
              {currencyOptions.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="organization-address" className="block text-sm font-medium text-heading">Address</label>
            <textarea id="organization-address" value={organization.address} maxLength={500} disabled={!isAdmin} onChange={(event) => setOrganization((value) => ({ ...value, address: event.target.value }))} className="min-h-24 w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-heading outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:bg-slate-50 disabled:text-secondary" />
          </div>
          {isAdmin && <div className="border-t border-border pt-4"><Button type="submit" loading={saveOrganization.isPending}>Save organization</Button></div>}
        </form>
      </section>
    </section>
  );
}
