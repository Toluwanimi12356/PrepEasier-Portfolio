"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { APP_MAINTENANCE_MODE } from "@/lib/maintenance";

export default function OnboardingGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { loading: profileLoading, needsOnboarding, profile } = useProfile();
  const maintenanceForUser = APP_MAINTENANCE_MODE && !profile?.isAdmin;

  useEffect(() => {
    if (!maintenanceForUser && !authLoading && !profileLoading && user && needsOnboarding) {
      router.replace("/onboarding");
    }
  }, [authLoading, profileLoading, user, needsOnboarding, router, maintenanceForUser]);

  if (authLoading || profileLoading) {
    return (
      <div className="container-wide py-12 text-sm text-slate-500">
        Checking your profile...
      </div>
    );
  }

  if (user && needsOnboarding && !maintenanceForUser) {
    return null;
  }

  return <>{children}</>;
}
