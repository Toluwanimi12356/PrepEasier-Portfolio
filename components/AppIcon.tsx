"use client";

import type React from "react";

import { cn } from "@/lib/utils";

export type AppIconName =
  | "activity"
  | "ai"
  | "admin"
  | "attempts"
  | "calendar"
  | "courses"
  | "dashboard"
  | "help"
  | "leaderboard"
  | "notes"
  | "plus"
  | "reviews"
  | "settings"
  | "shield"
  | "trend";

const iconPaths: Record<AppIconName, React.ReactNode> = {
  activity: (
    <>
      <path d="M4 12h3l2-5 4 10 2-5h5" />
      <path d="M4 19h16" />
    </>
  ),
  ai: (
    <>
      <path d="M12 3v3" />
      <path d="M12 18v3" />
      <path d="M3 12h3" />
      <path d="M18 12h3" />
      <path d="m5.6 5.6 2.1 2.1" />
      <path d="m16.3 16.3 2.1 2.1" />
      <path d="m18.4 5.6-2.1 2.1" />
      <path d="m7.7 16.3-2.1 2.1" />
      <path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z" />
    </>
  ),
  admin: (
    <>
      <path d="M12 3.5 20 7v5.5c0 4-3.4 6.8-8 8-4.6-1.2-8-4-8-8V7l8-3.5Z" />
      <path d="m9.5 12 1.7 1.7 3.5-4" />
    </>
  ),
  attempts: (
    <>
      <path d="M4 12a8 8 0 1 0 8-8" />
      <path d="M4 5v7h7" />
    </>
  ),
  calendar: (
    <>
      <path d="M7 3v3" />
      <path d="M17 3v3" />
      <path d="M4 9h16" />
      <path d="M5 5h14v15H5z" />
    </>
  ),
  courses: (
    <>
      <path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4V4Z" />
      <path d="M9 4v16" />
      <path d="M12 8h4" />
    </>
  ),
  dashboard: (
    <>
      <path d="m4 11 8-7 8 7" />
      <path d="M7 10.5V20h10v-9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9.8 9.4a2.3 2.3 0 0 1 4.4 1c0 1.8-2.2 2-2.2 3.7" />
      <path d="M12 17h.01" />
    </>
  ),
  leaderboard: (
    <>
      <path d="M6 20v-7" />
      <path d="M12 20V5" />
      <path d="M18 20v-10" />
      <path d="M4 20h16" />
    </>
  ),
  notes: (
    <>
      <path d="M6 3.5h9l3 3V20H6z" />
      <path d="M15 3.5V7h3" />
      <path d="M9 11h6" />
      <path d="M9 14h6" />
      <path d="M9 17h3" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  reviews: (
    <>
      <path d="M5 5h14v10H8l-3 3V5Z" />
      <path d="M9 9h6" />
      <path d="M9 12h4" />
    </>
  ),
  settings: (
    <>
      <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />
      <path d="M18.3 13.7c.1-.5.1-.9.1-1.4s0-.9-.1-1.4l2-1.5-2-3.4-2.4 1a8 8 0 0 0-2.4-1.4L13.2 3H9.3L9 5.6A8 8 0 0 0 6.6 7L4.2 6l-2 3.4 2 1.5a7.5 7.5 0 0 0 0 2.8l-2 1.5 2 3.4 2.4-1A8 8 0 0 0 9 18.9l.3 2.6h3.9l.3-2.6a8 8 0 0 0 2.4-1.4l2.4 1 2-3.4-2-1.4Z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 20 7v5.5c0 4-3.4 6.8-8 8-4.6-1.2-8-4-8-8V7l8-3.5Z" />
      <path d="M9.5 12h5" />
    </>
  ),
  trend: (
    <>
      <path d="M4 18V6" />
      <path d="M4 18h16" />
      <path d="m7 14 4-4 3 3 5-7" />
    </>
  ),
};

export function AppIcon({
  name,
  className,
}: {
  name: AppIconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-4 w-4", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {iconPaths[name]}
    </svg>
  );
}

export function AppIconTile({
  name,
  tone = "vault",
  className,
}: {
  name: AppIconName;
  tone?: "amber" | "cyan" | "emerald" | "vault";
  className?: string;
}) {
  const tones = {
    amber: "bg-amber-400/10 text-amber-700 ring-amber-400/15 dark:text-amber-300",
    cyan: "bg-cyan-400/10 text-cyan-700 ring-cyan-400/15 dark:text-cyan-200",
    emerald: "bg-emerald-400/10 text-emerald-700 ring-emerald-400/15 dark:text-emerald-300",
    vault: "bg-vault/10 text-vault ring-vault/15 dark:text-vaultLight",
  };

  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1",
        tones[tone],
        className
      )}
    >
      <AppIcon name={name} />
    </span>
  );
}
