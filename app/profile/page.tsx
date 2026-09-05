"use client";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useProfile } from "@/context/ProfileContext";
import { formatCourseOfStudy } from "@/lib/courses";

function ProfileDetail({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-vault/10 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-2 pv-safe-text text-base font-semibold text-ink dark:text-white">{value}</div>
    </div>
  );
}

export default function ProfilePage() {
  const { profile } = useProfile();
  const username = profile?.username ?? "Student";
  const role = profile?.isAdmin ? "Admin" : "Student";

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">Profile</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Your PrepEasier account details.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-3xl border border-vault/10 bg-gradient-to-br from-white via-white to-cyan-50/70 p-5 shadow-sm dark:border-white/10 dark:from-slate-900/90 dark:via-slate-900/80 dark:to-cyan-950/20">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-vault/10 bg-vault/10 text-lg font-bold text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                {username.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="pv-safe-text text-xl font-semibold text-ink dark:text-white">{username}</div>
                <div className="mt-1 pv-safe-text text-sm text-slate-600 dark:text-slate-300">
                  {formatCourseOfStudy(profile?.courseOfStudy)}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <ProfileDetail label="Username" value={username} />
            <ProfileDetail label="Role" value={role} />
            <ProfileDetail label="Level" value={profile?.level ?? "-"} />
            <ProfileDetail label="College" value={profile?.college ?? "-"} />
            <ProfileDetail label="Course of Study" value={formatCourseOfStudy(profile?.courseOfStudy)} />
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
