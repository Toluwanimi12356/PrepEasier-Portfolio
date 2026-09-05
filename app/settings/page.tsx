"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { sendPasswordResetViaBackend } from "@/lib/authEmails";
import { formatCourseOfStudy } from "@/lib/courses";

function SettingCard({
  title,
  description,
  children,
  tone = "default",
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  tone?: "default" | "danger";
}) {
  return (
    <div
      className={[
        "rounded-2xl border bg-white/85 p-5 shadow-sm dark:bg-slate-900/75",
        tone === "danger"
          ? "border-rose-300/30 dark:border-rose-300/20"
          : "border-vault/10 dark:border-white/10",
      ].join(" ")}
    >
      <div>
        <h2 className="text-base font-semibold text-ink dark:text-white">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-vault/10 bg-slate-50/80 px-4 py-3 dark:border-white/10 dark:bg-slate-950/35">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 pv-safe-text text-sm font-semibold text-ink dark:text-white">{value}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { profile } = useProfile();
  const { user, logout } = useAuth();
  const router = useRouter();
  const [resetState, setResetState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const email = profile?.email ?? user?.email ?? "-";
  const accountRole = profile?.isAdmin ? "Admin" : "Student";
  const canResetPassword = email !== "-";

  const handlePasswordReset = async () => {
    if (!canResetPassword || resetState === "sending") {
      return;
    }

    setResetState("sending");
    try {
      await sendPasswordResetViaBackend(email);
      setResetState("sent");
    } catch {
      setResetState("error");
    }
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">Settings</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Control your account, appearance, and sign-in options.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-3xl border border-vault/10 bg-gradient-to-br from-white via-white to-cyan-50/70 p-5 shadow-sm dark:border-white/10 dark:from-slate-900/90 dark:via-slate-900/80 dark:to-cyan-950/20">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-vault/10 bg-vault/10 text-lg font-bold text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                  {(profile?.username ?? "S").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="pv-safe-text text-xl font-semibold text-ink dark:text-white">
                    {profile?.username ?? "Student"}
                  </div>
                  <div className="mt-1 break-all text-sm text-slate-600 dark:text-slate-300">{email}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full border border-vault/10 bg-white/70 px-3 py-1.5 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                  Level {profile?.level ?? "-"}
                </span>
                <span className="rounded-full border border-vault/10 bg-white/70 px-3 py-1.5 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                  {accountRole}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <SettingCard
              title="Profile"
              description="Your main PrepEasier account details. These are used across dashboard, attempts, and rankings."
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <DetailRow label="Username" value={profile?.username ?? "-"} />
                <DetailRow label="Email" value={email} />
                <DetailRow label="Level" value={profile?.level ?? "-"} />
                <DetailRow label="Course" value={formatCourseOfStudy(profile?.courseOfStudy)} />
              </div>
            </SettingCard>

            <SettingCard
              title="Appearance"
              description="Switch between light and dark mode for this device."
            >
              <div className="flex items-center justify-between rounded-2xl border border-vault/10 bg-slate-50/80 px-4 py-3 dark:border-white/10 dark:bg-slate-950/35">
                <div>
                  <div className="text-sm font-semibold text-ink dark:text-white">Theme</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Applies immediately.</div>
                </div>
                <ThemeToggle />
              </div>
            </SettingCard>

            <SettingCard
              title="Password Reset"
              description="Send a reset link to your email if you want to change your password."
            >
              <div className="rounded-2xl border border-vault/10 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-slate-950/35">
                <div className="text-sm font-semibold text-ink dark:text-white">{email}</div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  We will send the recovery link to this email address.
                </div>
                <button
                  type="button"
                  className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-vault px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-vault/90 disabled:pointer-events-none disabled:opacity-60 dark:bg-vaultLight dark:text-slate-950 dark:hover:bg-cyan-200"
                  disabled={!canResetPassword || resetState === "sending"}
                  onClick={handlePasswordReset}
                >
                  {resetState === "sending" ? "Sending..." : "Send reset email"}
                </button>
                {resetState === "sent" ? (
                  <div className="mt-3 rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Password reset email sent.
                  </div>
                ) : null}
                {resetState === "error" ? (
                  <div className="mt-3 rounded-xl border border-rose-300/40 bg-rose-400/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    Unable to send reset email. Try again.
                  </div>
                ) : null}
              </div>
            </SettingCard>

            <SettingCard
              title="Session"
              description="Log out of this browser when you are done practicing."
              tone="danger"
            >
              <div className="flex flex-col gap-3 rounded-2xl border border-vault/10 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-slate-950/35 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-ink dark:text-white">Current session</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">You are signed in on this device.</div>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-vault/20 px-5 text-sm font-semibold text-vault transition hover:-translate-y-0.5 hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
                  onClick={async () => {
                    await logout();
                    router.push("/");
                  }}
                >
                  Logout
                </button>
              </div>
            </SettingCard>
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
