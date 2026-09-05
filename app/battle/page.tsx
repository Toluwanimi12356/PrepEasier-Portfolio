"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";

export default function BattleRoomsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="rounded-xl border border-vault/10 bg-white p-4 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            Battle Room is temporarily unavailable. Redirecting to dashboard...
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
