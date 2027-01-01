"use client";

import React, { startTransition, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { getAuditLog } from "@/lib/api/auditLog";
import { changePassword, deleteAccount, updateProfile } from "@/lib/api/auth";
import { useAnalysisUsage } from "@/lib/hooks/useAnalysisUsage";
import { formatRelativeTime } from "@/lib/utils/formatDate";
import { validatePasswordChange } from "@/lib/utils/validatePasswordChange";
import { ApiError } from "@/types/api";
import type { AuditLogEntry } from "@/types/auditLog";

type Tab = "account" | "activity" | "notifications" | "plan" | "api";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("account");

  return (
    <div className="w-full max-w-[800px]">
      <h1 className="font-sans text-[22px] font-semibold text-[#1A1A18] mb-6">Settings</h1>

      <div className="flex items-center overflow-x-auto whitespace-nowrap border-b border-[#E3DFD8] mb-8">
        {(["account", "activity", "notifications", "plan", "api"] as Tab[]).map((tab) => {
          const labels: Record<Tab, string> = {
            account: "Account",
            activity: "Activity",
            notifications: "Notifications",
            plan: "Plan",
            api: "API Access",
          };
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-3 font-sans text-[14px] transition-colors ${
                isActive
                  ? "font-semibold text-[#1A1A18] border-b-2 border-[#1C3558]"
                  : "text-[#7A786F] border-b-2 border-transparent hover:text-[#1A1A18]"
              }`}
            >
              {labels[tab]}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-8">
        {activeTab === "account" && <AccountTab />}
        {activeTab === "activity" && <ActivityTab />}
        {activeTab === "notifications" && <NotificationsTab />}
        {activeTab === "plan" && <PlanTab />}
        {activeTab === "api" && (
          <div className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6">
            <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A786F] mb-4">API ACCESS</h2>
            <p className="font-sans text-[14px] text-[#7A786F]">API access isn&apos;t available yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function AccountTab() {
  return (
    <>
      <ProfileForm />
      <PasswordForm />
      <DeleteAccountSection />
    </>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmedName = fullName.trim();
  const canSave = !!trimmedName && trimmedName !== (user?.full_name ?? "").trim();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || isSaving) return;

    setIsSaving(true);
    setError(null);
    try {
      const updatedUser = await updateProfile(trimmedName);
      setUser(updatedUser);
      setFullName(updatedUser.full_name ?? "");
      showToast("Profile updated.", "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update your profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-card p-6">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-6">PROFILE</h2>
      <div className="flex flex-col md:flex-row gap-6 mb-6">
        <Input
          id="settings-full-name"
          label="Full Name"
          autoComplete="name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          disabled={isSaving}
        />
        <Input
          id="settings-email"
          label="Work Email"
          type="email"
          value={user?.email ?? ""}
          readOnly
          className="!bg-canvas !text-text-secondary"
          hint="Email changes aren't available yet."
        />
      </div>
      {error && <p role="alert" className="mb-4 font-sans text-[13px] text-risk-high">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" disabled={!canSave} isLoading={isSaving}>Save Changes</Button>
      </div>
    </form>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
}

function PasswordField({ id, label, value, onChange, autoComplete, disabled }: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="font-sans text-[12px] font-semibold text-text-primary mb-[6px]">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={isVisible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className={`w-full h-[44px] pl-3 pr-12 font-sans text-[14px] text-text-primary bg-surface border border-border focus:border-navy rounded-btn outline-none transition-colors duration-fast ease-out disabled:bg-canvas ${isVisible ? "" : "tracking-widest"}`}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={`${isVisible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setIsVisible((visible) => !visible)}
          className="absolute right-3 top-1/2 -translate-y-1/2 font-sans text-[12px] text-navy hover:underline focus-visible:outline-none focus-visible:underline"
        >
          {isVisible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

function PasswordForm() {
  const { showToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const validationError = validatePasswordChange(currentPassword, newPassword, confirmation);
    setError(validationError);
    if (validationError) return;

    setIsSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      showToast("Password updated.", "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change your password. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-card p-6">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-6">PASSWORD</h2>
      <div className="flex flex-col gap-4 mb-6 max-w-[400px]">
        <PasswordField id="settings-current-password" label="Current Password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" disabled={isSaving} />
        <PasswordField id="settings-new-password" label="New Password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" disabled={isSaving} />
        <PasswordField id="settings-confirm-password" label="Confirm New Password" value={confirmation} onChange={setConfirmation} autoComplete="new-password" disabled={isSaving} />
      </div>
      {error && <p role="alert" className="mb-4 font-sans text-[13px] text-risk-high">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" isLoading={isSaving}>Update Password</Button>
      </div>
    </form>
  );
}

function DeleteAccountSection() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = !!password && confirmation === "DELETE";

  function closeModal() {
    if (isDeleting) return;
    setIsOpen(false);
    setPassword("");
    setConfirmation("");
    setError(null);
  }

  async function handleDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDelete || isDeleting) return;

    setIsDeleting(true);
    setError(null);
    try {
      await deleteAccount(password);
      startTransition(() => {
        setUser(null);
        router.replace("/");
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete your account. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <>
      <section className="bg-surface border border-risk-high rounded-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-2">DANGER ZONE</h2>
          <div className="font-sans text-[14px] font-semibold text-risk-high mb-1">Delete Account</div>
          <p className="font-sans text-[13px] text-text-secondary leading-[1.6]">
            Permanently delete your account and all associated data. This action cannot be reversed.
          </p>
        </div>
        <Button type="button" variant="destructive" className="self-start md:self-auto whitespace-nowrap" onClick={() => setIsOpen(true)}>
          Delete Account
        </Button>
      </section>
      <Modal
        isOpen={isOpen}
        onClose={closeModal}
        title="Delete account"
        size="sm"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={closeModal} disabled={isDeleting}>Cancel</Button>
            <Button type="submit" form="delete-account-form" variant="destructive" disabled={!canDelete} isLoading={isDeleting}>Delete Account</Button>
          </>
        }
      >
        <form id="delete-account-form" onSubmit={handleDelete} className="flex flex-col gap-4">
          <p className="font-sans text-[13px] text-text-secondary">
            Enter your password and type <strong>DELETE</strong> to permanently delete your account.
          </p>
          <Input
            id="settings-delete-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isDeleting}
          />
          <Input
            id="settings-delete-confirmation"
            label="Type DELETE to confirm"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            disabled={isDeleting}
          />
          {error && <p role="alert" className="font-sans text-[13px] text-risk-high">{error}</p>}
        </form>
      </Modal>
    </>
  );
}

const ACTION_LABELS: Record<string, string> = {
  register: "Account created",
  login: "Signed in",
  logout: "Signed out",
  analysis_run: "Ran analysis",
  watchlist_add: "Added to watchlist",
  watchlist_remove: "Removed from watchlist",
};

function describeAction(entry: AuditLogEntry): string {
  const label = ACTION_LABELS[entry.action] ?? entry.action;
  const ticker = entry.detail && typeof entry.detail.ticker === "string" ? entry.detail.ticker : null;
  return ticker ? `${label} — ${ticker}` : label;
}

function ActivityTab() {
  const [entries, setEntries] = useState<AuditLogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAuditLog()
      .then((data) => { if (!cancelled) setEntries(data); })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load activity."); });
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] overflow-hidden">
      <div className="p-6 pb-4">
        <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A786F] mb-2">ACCOUNT ACTIVITY</h2>
        <p className="font-sans text-[12px] text-[#B0ADA7]">Security-relevant actions on your account, most recent first.</p>
      </div>

      {error ? (
        <div className="px-6 pb-6">
          <div className="font-sans text-[13px] text-[#B03028]">{error}</div>
        </div>
      ) : entries === null ? (
        <div className="flex flex-col">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex items-center px-6 h-[52px] border-t border-[#E3DFD8]">
              <Skeleton className="w-[40%] h-[14px] mr-4" />
              <Skeleton className="w-[20%] h-[14px] mr-4" />
              <Skeleton className="w-[20%] h-[14px]" />
            </div>
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="px-6 pb-6">
          <p className="font-sans text-[13px] text-[#7A786F]">No activity recorded yet.</p>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-[#E3DFD8]">
          {entries.map((entry) => (
            <div key={entry.id} className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="font-sans text-[14px] text-[#1A1A18]">{describeAction(entry)}</div>
              <div className="flex items-center gap-4 shrink-0">
                {entry.ip_address && (
                  <span className="font-mono text-[12px] text-[#B0ADA7]">{entry.ip_address}</span>
                )}
                <span className="font-sans text-[12px] text-[#7A786F]">{formatRelativeTime(entry.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function NotificationsTab() {
  return (
    <section className="bg-surface border border-border rounded-card p-6">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-4">ALERTS</h2>
      <p className="font-sans text-[14px] text-text-secondary mb-4">
        When a company on your watchlist moves into a different risk band, an in-app alert appears on the Alerts page. Watched companies are re-analyzed automatically about once a day.
      </p>
      <Link href="/alerts" className="font-sans text-[14px] text-navy hover:underline">View alerts →</Link>
      <p className="mt-4 font-sans text-[12px] text-text-muted">Email notifications aren&apos;t available yet.</p>
    </section>
  );
}

const resetDateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function PlanTab() {
  const { user } = useAuth();
  const { usage, isLoading, error, refetch } = useAnalysisUsage();
  const tier = usage?.tier ?? user?.tier ?? "free";
  const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);

  return (
    <>
      <section className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6">
        <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A786F] mb-4">CURRENT PLAN</h2>
        <div className="font-sans text-[20px] font-semibold text-[#1A1A18] mb-1">{tierLabel}</div>
        <div className="mb-6 space-y-2 font-sans text-[13px] text-text-secondary">
          {isLoading ? (
            <Skeleton className="h-4 w-full max-w-[280px]" />
          ) : error ? (
            <div className="flex flex-wrap items-center gap-x-3">
              <p role="alert" className="text-risk-high">{error}</p>
              <Button type="button" variant="link" onClick={refetch}>Try again</Button>
            </div>
          ) : usage && (
            <p>
              <span className="font-mono">{usage.used}</span>
              {usage.limit !== null && <> of <span className="font-mono">{usage.limit}</span></>}
              {" analyses used this month · resets "}
              <span className="font-mono">{resetDateFormat.format(new Date(usage.resets_at))}</span>
              {usage.limit === null && " · Unlimited analyses"}
            </p>
          )}
          <p>Watchlist: up to <span className="font-mono">10</span> companies</p>
          <p className="text-text-muted">Re-runs within <span className="font-mono">6</span> hours reuse the last result and don&apos;t count.</p>
        </div>

        <div className="flex flex-col items-start gap-2">
          <Button variant="primary" disabled>Upgrade to Pro</Button>
          <span className="font-sans text-[12px] text-[#7A786F]">Unlimited analyses, full report export, API access. Coming soon.</span>
        </div>
      </section>

      <section className="bg-[#FFFFFF] border border-[#E3DFD8] rounded-[8px] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A786F] mb-4">PRO PLAN</h2>
          <div className="flex items-baseline gap-2 mb-4">
            <span className="font-mono text-[24px] font-bold text-[#1A1A18]">$19</span>
            <span className="font-sans text-[14px] text-[#7A786F]">/month</span>
          </div>
          <ul className="flex flex-col gap-2 font-sans text-[14px] text-[#1A1A18]">
            <li className="flex"><span className="text-[#B0ADA7] mr-2">—</span>Unlimited company analyses</li>
            <li className="flex"><span className="text-[#B0ADA7] mr-2">—</span>Full PDF report export</li>
            <li className="flex"><span className="text-[#B0ADA7] mr-2">—</span>API access</li>
            <li className="flex"><span className="text-[#B0ADA7] mr-2">—</span>Priority analysis queue</li>
            <li className="flex"><span className="text-[#B0ADA7] mr-2">—</span><span>Historical comparison (<span className="font-mono">12</span> months)</span></li>
          </ul>
        </div>
        <div className="self-start md:self-end flex flex-col items-end gap-1">
          <Button variant="primary" disabled>Upgrade to Pro</Button>
          <span className="font-sans text-[11px] text-[#B0ADA7] italic">Coming soon.</span>
        </div>
      </section>
    </>
  );
}
