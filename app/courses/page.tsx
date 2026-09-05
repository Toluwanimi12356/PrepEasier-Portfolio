"use client";

import Link from "next/link";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { SUPPORTED_COURSES } from "@/lib/courses";
import { buttonVariants } from "@/components/ui/button";

export default function CoursesPage() {
  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="rounded-2xl border border-vault/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/80 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
                  New semester questions
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink dark:text-white">
                  TMC/DLD Practice
                </h1>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Start a timed TMC or DLD practice session with randomized questions and full answer review.
                </p>
              </div>
              <div className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs font-semibold text-vault dark:text-cyan-200">
                15Q / 30Q / 50Q / 70Q
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {SUPPORTED_COURSES.length === 0 ? (
              <div className="rounded-3xl border border-cyan-300/25 bg-cyan-50/70 p-6 text-sm text-slate-600 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-300/[0.045] dark:text-slate-300 sm:col-span-2 xl:col-span-3">
                <div className="text-lg font-semibold text-ink dark:text-white">
                  Course questions are being refreshed
                </div>
                <p className="mt-2 max-w-2xl leading-6">
                  New TMC and DLD questions will appear here soon. Your previous attempts remain available in Attempt History.
                </p>
              </div>
            ) : SUPPORTED_COURSES.map((course, index) => (
              <div
                key={course.id}
                className="group relative overflow-hidden rounded-xl border border-vault/10 bg-white/90 p-4 shadow-sm transition duration-200 pv-stagger-item hover:-translate-y-0.5 hover:border-vault/30 hover:bg-cyan-50/60 hover:shadow-lg hover:shadow-cyan-500/10 dark:border-white/10 dark:bg-slate-900/80 dark:hover:border-cyan-300/35 dark:hover:bg-cyan-300/[0.06]"
                style={{ animationDelay: `${0.04 + index * 0.04}s` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
                      {course.id}
                    </div>
                    <h2 className="mt-2 text-lg font-semibold leading-7 text-ink dark:text-white">
                      {course.label}
                    </h2>
                  </div>
                  <span className="rounded-full border border-vault/15 bg-vault/5 px-2.5 py-1 text-[11px] font-semibold text-vault transition group-hover:bg-vault group-hover:text-white dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                    Start
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                    Timed
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                    Random questions
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                    Full review
                  </span>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Link href={`/quiz/${course.id}`} className={buttonVariants({ size: "sm" })}>
                    Start practice
                  </Link>
                  <Link href={`/courses/${course.id}/notes`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Notes / Slides
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
