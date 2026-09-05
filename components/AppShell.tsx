"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import ThemeToggle from "@/components/ThemeToggle";
import MaintenanceNotice from "@/components/MaintenanceNotice";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { formatCourseOfStudy, SUPPORTED_COURSES } from "@/lib/courses";
import { APP_MAINTENANCE_MODE } from "@/lib/maintenance";

type NavItem = {
  label: string;
  href: string;
  adminOnly?: boolean;
  shortLabel?: string;
};

const NAV_SECTIONS: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Courses", href: "/courses" },
      { label: "Attempts", href: "/attempts" },
      ...(SUPPORTED_COURSES[0]
        ? [{ label: "Leaderboards", href: `/leaderboard/${SUPPORTED_COURSES[0].id}` }]
        : []),
    ],
  },
  {
    title: "Settings",
    items: [
      { label: "Settings", href: "/settings" },
      { label: "Help", href: "/help" },
    ],
  },
  {
    title: "Admin",
    items: [
      { label: "Admin", href: "/admin/questions", adminOnly: true },
      { label: "Reviews", href: "/admin/reviews", adminOnly: true },
      { label: "Notes", href: "/admin/notes", adminOnly: true },
    ],
  },
];

function navIcon(label: string) {
  const icons: Record<string, AppIconName> = {
    Admin: "admin",
    Attempts: "attempts",
    "Battle Room": "activity",
    Battle: "activity",
    Courses: "courses",
    Dashboard: "dashboard",
    Help: "help",
    Leaderboards: "leaderboard",
    Notes: "notes",
    Reviews: "reviews",
    Settings: "settings",
  };

  return <AppIcon name={icons[label] ?? "help"} />;
}

function BrandLogo({ className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-slate-950 dark:text-white", className)}>
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/90 p-2 shadow-sm ring-1 ring-white/10 dark:bg-slate-900 min-[600px]:h-8 min-[600px]:w-8 min-[600px]:rounded-lg min-[600px]:p-1.5">
        <Image
          src="/brand/p-mark-512.png"
          alt=""
          aria-hidden="true"
          width={512}
          height={512}
          className="h-full w-full object-contain"
        />
      </span>
      <span className="text-[1.6rem] font-semibold leading-none tracking-[-0.035em] min-[600px]:text-lg">PrepEasier</span>
    </span>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const { profile } = useProfile();
  const username = profile?.username ?? "Student";
  const displayInitial = username.trim().charAt(0).toUpperCase() || "S";
  const displayCourse = profile?.courseOfStudy ? formatCourseOfStudy(profile.courseOfStudy) : "Course pending";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = Boolean(profile?.isAdmin);
  const maintenanceForUser = APP_MAINTENANCE_MODE && !isAdmin;

  const sourceSections = maintenanceForUser
    ? [{ items: [{ label: "Courses", href: "/courses" }] }]
    : NAV_SECTIONS;

  const filteredSections = sourceSections.map((section) => {
    const items = section.items.filter((item) => {
      if (item.adminOnly && !isAdmin) {
        return false;
      }
      return true;
    });
    return { ...section, items };
  }).filter((section) => section.items.length > 0);

  const filteredItems = filteredSections.flatMap((section) => section.items);
  const mobileItems = filteredItems.filter((item) =>
    ["/dashboard", "/courses", "/attempts"].includes(item.href)
  );
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const scrollKey = `prepeasier:scroll:${pathname}`;
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";

    const savedScroll = Number(window.sessionStorage.getItem(scrollKey) ?? 0);
    let restoreTimer: number | null = null;
    let restoreAttempts = 0;

    if (savedScroll > 0) {
      const restore = () => {
        restoreAttempts += 1;
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const targetScroll = Math.min(savedScroll, maxScroll);

        if (targetScroll > 0) {
          window.scrollTo({ top: targetScroll, left: 0, behavior: "auto" });
        }

        const closeEnough = Math.abs(window.scrollY - targetScroll) < 8;
        const pageReady = maxScroll >= savedScroll || restoreAttempts > 20;
        if ((closeEnough && pageReady) || restoreAttempts > 40) {
          if (restoreTimer) {
            window.clearInterval(restoreTimer);
            restoreTimer = null;
          }
        }
      };

      restore();
      window.requestAnimationFrame(restore);
      restoreTimer = window.setInterval(restore, 100);
    }

    const saveScroll = () => {
      window.sessionStorage.setItem(scrollKey, String(window.scrollY));
    };

    let ticking = false;
    const saveScrollOnScroll = () => {
      if (ticking) {
        return;
      }
      ticking = true;
      window.requestAnimationFrame(() => {
        saveScroll();
        ticking = false;
      });
    };

    window.addEventListener("scroll", saveScrollOnScroll, { passive: true });
    window.addEventListener("pagehide", saveScroll);
    window.addEventListener("beforeunload", saveScroll);
    document.addEventListener("visibilitychange", saveScroll);

    return () => {
      saveScroll();
      if (restoreTimer) {
        window.clearInterval(restoreTimer);
      }
      window.history.scrollRestoration = previousScrollRestoration;
      window.removeEventListener("scroll", saveScrollOnScroll);
      window.removeEventListener("pagehide", saveScroll);
      window.removeEventListener("beforeunload", saveScroll);
      document.removeEventListener("visibilitychange", saveScroll);
    };
  }, [pathname]);

  return (
    <div className="min-h-screen page-gradient">
      <div className="container-wide flex min-w-0 gap-3 py-4 min-[600px]:gap-4 sm:py-5 lg:gap-6 lg:py-6 max-[599px]:px-5">
        <aside className="hidden w-[17.5rem] flex-shrink-0 lg:block">
          <div className="sticky top-6 flex max-h-[calc(100vh-3rem)] flex-col overflow-hidden rounded-3xl border border-vault/10 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/80">
          <div className="space-y-3">
            <Link
              href="/dashboard"
              className="flex w-full items-center rounded-2xl border border-vault/10 bg-white/65 px-3 py-3 transition hover:border-vault/25 hover:bg-vault/5 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]"
              aria-label="PrepEasier dashboard"
            >
              <BrandLogo className="text-vault dark:text-white" />
            </Link>
            <div className="rounded-2xl border border-vault/10 bg-vault/5 p-3 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-ink dark:text-white">{username}</div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{displayCourse}</div>
                </div>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.12)]" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-vault/10 bg-white/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">Appearance</span>
              <ThemeToggle />
            </div>
          </div>
          <div className="mt-5 flex-1 space-y-4 overflow-y-auto pr-1">
            {filteredSections.map((section, sectionIndex) => (
              <div key={section.title ?? `section-${sectionIndex}`} className="space-y-2">
                {section.title ? (
                  <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {section.title}
                  </div>
                ) : null}
                {section.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition",
                        active
                          ? "bg-vault text-white shadow-sm dark:bg-vaultLight dark:text-slate-950"
                          : "text-slate-600 hover:bg-vault/10 hover:text-vault dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                      )}
                    >
                      <span className={cn("transition group-hover:scale-110", active ? "text-current" : "text-slate-400 dark:text-slate-500")}>
                        {navIcon(item.label)}
                      </span>
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="mt-5 w-full rounded-2xl border border-vault/20 px-3 py-3 text-sm font-semibold text-vault transition hover:-translate-y-0.5 hover:bg-vault/10 hover:shadow-sm dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
          >
            Logout
          </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-3 pb-32 min-[600px]:pb-0 sm:gap-5 lg:gap-6">
          <div className="flex min-w-0 items-center justify-between gap-3 border-b border-vault/10 bg-transparent px-0 pb-5 pt-2 dark:border-white/10 lg:hidden">
            <Link href="/dashboard" className="inline-flex flex-shrink-0 items-center" aria-label="PrepEasier dashboard">
              <BrandLogo />
            </Link>
            <div className="flex shrink-0 items-center gap-1.5 min-[380px]:gap-2">
              <ThemeToggle />
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-vault/10 hover:text-vault dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 7h16" />
                  <path d="M4 12h16" />
                  <path d="M4 17h16" />
                </svg>
              </button>
            </div>
          </div>

          <div className="relative max-w-full overflow-hidden rounded-[1.45rem] border border-vault/10 bg-gradient-to-br from-white via-white to-vaultLight/20 px-4 py-4 shadow-sm dark:border-white/10 dark:from-slate-900/95 dark:via-slate-900/90 dark:to-cyan-950/25 sm:px-4 sm:py-3.5">
            <div className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-cyan-300/20 blur-3xl dark:bg-cyan-300/10" />
            <div className="relative flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 max-w-full items-start gap-3 sm:items-center">
                <div className="relative flex h-[3.75rem] w-[3.75rem] shrink-0 items-center justify-center rounded-[1.35rem] border border-cyan-300/25 bg-gradient-to-br from-vault/20 via-cyan-300/10 to-slate-950/5 text-lg font-bold text-vault shadow-sm shadow-cyan-950/5 ring-1 ring-white/60 dark:border-cyan-300/20 dark:from-cyan-300/18 dark:via-vault/15 dark:to-slate-950 dark:text-cyan-100 dark:shadow-black/20 dark:ring-white/10 sm:h-11 sm:w-11 sm:rounded-2xl sm:text-sm">
                  <span className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/20 to-transparent dark:from-white/10" />
                  <span className="relative">{displayInitial}</span>
                  <span className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full border-2 border-white bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.12)] dark:border-slate-950 sm:h-3.5 sm:w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="max-w-full pv-safe-text text-[1.45rem] font-semibold leading-tight text-slate-800 dark:text-white sm:text-base">@{username}</span>
                    <span className="rounded-full border border-emerald-300/40 bg-emerald-400/10 px-3 py-1 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-300 sm:px-2 sm:py-0.5 sm:text-[10px]">
                      Online
                    </span>
                  </div>
                  <div className="mt-2 flex min-w-0 max-w-full flex-col items-start gap-2 text-base font-semibold text-slate-500 dark:text-slate-300 sm:mt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 sm:text-[11px]">
                    <span className="shrink-0 rounded-full border border-vault/10 bg-white/70 px-4 py-2 leading-none dark:border-white/10 dark:bg-white/[0.04] sm:px-2.5 sm:py-1">
                      {profile?.level ? `${profile.level} level` : "Level -"}
                    </span>
                    <span className="max-w-full rounded-full border border-vault/10 bg-white/70 px-4 py-2 leading-none dark:border-white/10 dark:bg-white/[0.04] sm:max-w-[320px] sm:px-2.5 sm:py-1 sm:leading-4">
                      <span className="block pv-safe-text sm:truncate">{displayCourse}</span>
                    </span>
                  </div>
                </div>
              </div>
              <div
                className={[
                  "max-w-full rounded-full border px-4 py-2 text-base font-semibold uppercase tracking-wide sm:px-3 sm:py-1.5 sm:text-[11px]",
                  isAdmin
                    ? "border-amber-300/40 bg-amber-400/10 text-amber-700 dark:text-amber-300"
                    : "border-vault/15 bg-vault/5 text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200",
                ].join(" ")}
              >
                {isAdmin ? "Admin workspace" : "Student workspace"}
              </div>
            </div>
          </div>

          <div className="pv-card">
            {maintenanceForUser ? <MaintenanceNotice /> : children}
          </div>

          <nav className="fixed bottom-3 left-1/2 z-50 w-[calc(100%-2rem)] max-w-[36rem] -translate-x-1/2 rounded-[2rem] border border-vault/10 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur dark:border-white/10 dark:bg-slate-900/95 dark:shadow-black/30 min-[600px]:hidden">
            <div className="grid grid-cols-4 gap-1.5">
              {mobileItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex min-h-16 flex-col items-center justify-center gap-1 rounded-3xl px-2 py-2 text-sm font-semibold transition",
                      active
                        ? "bg-vault text-white shadow-sm dark:bg-vaultLight dark:text-slate-950"
                        : "text-slate-500 hover:bg-vault/10 hover:text-vault dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    {navIcon(item.label)}
                    <span>{item.shortLabel ?? item.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-3xl px-2 py-2 text-sm font-semibold text-slate-500 transition hover:bg-vault/10 hover:text-vault dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="5" cy="12" r="1.5" />
                  <circle cx="12" cy="12" r="1.5" />
                  <circle cx="19" cy="12" r="1.5" />
                </svg>
                <span>More</span>
              </button>
            </div>
          </nav>
          {mobileMenuOpen ? (
            <div className="fixed inset-0 z-[60] flex flex-col bg-white text-ink dark:bg-slate-950 dark:text-white lg:hidden">
              <div className="flex items-center justify-between border-b border-vault/10 bg-white/95 px-5 py-5 dark:border-white/10 dark:bg-slate-950/95">
                <BrandLogo />
                <button
                  type="button"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-vault/10 hover:text-vault dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 6l12 12" />
                    <path d="M18 6L6 18" />
                  </svg>
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-br from-white via-white to-vaultLight/20 px-5 py-5 dark:from-slate-950 dark:via-slate-950 dark:to-cyan-950/20">
                <div className="mb-5 rounded-2xl border border-vault/10 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
                  <div className="flex items-center gap-2">
                    <div className="font-semibold">@{username}</div>
                    <span className="rounded-full border border-emerald-300/40 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                      Online
                    </span>
                  </div>
                  <div className="mt-1 pv-safe-text text-sm text-slate-500 dark:text-slate-400">
                    {displayCourse}
                  </div>
                </div>

                <div className="space-y-6">
                  {filteredSections.map((section, sectionIndex) => (
                    <div key={`mobile-${section.title ?? sectionIndex}`}>
                      {section.title ? (
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                          {section.title}
                        </div>
                      ) : null}
                      <div className="overflow-hidden rounded-2xl border border-vault/10 bg-white/75 shadow-sm dark:border-white/10 dark:bg-slate-900/65">
                        {section.items.map((item) => (
                          <Link
                            key={`mobile-menu-${item.href}`}
                            href={item.href}
                            className="group flex min-h-[3.25rem] items-center justify-between border-b border-vault/10 px-4 py-3 text-base font-semibold tracking-[-0.02em] text-slate-900 transition last:border-b-0 hover:bg-vault/5 hover:text-vault dark:border-white/10 dark:text-white dark:hover:bg-white/[0.04] dark:hover:text-vaultLight"
                            onClick={() => setMobileMenuOpen(false)}
                          >
                            <span className="flex items-center gap-3">
                              <span className="text-slate-500 dark:text-slate-400">{navIcon(item.label)}</span>
                              {item.label}
                            </span>
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-vault/10 bg-vault/5 text-slate-400 transition group-hover:border-vault/25 group-hover:text-vault dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-500 dark:group-hover:text-vaultLight">
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="m9 18 6-6-6-6" />
                              </svg>
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-vault/10 bg-white/95 p-5 dark:border-white/10 dark:bg-slate-950/95">
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center justify-center rounded-xl border border-vault/10 bg-slate-50 px-4 text-sm font-semibold text-vault transition hover:bg-vault/10 dark:border-white/10 dark:bg-white/[0.05] dark:text-vaultLight dark:hover:bg-white/10"
                  onClick={async () => {
                    await logout();
                    router.push("/");
                  }}
                >
                  Logout
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
