"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, query, where } from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { db } from "@/lib/firebase";
import { SUPPORTED_COURSES } from "@/lib/courses";
import { formatHmsFromSeconds } from "@/lib/time";
import { cn } from "@/lib/utils";

type AttemptRow = {
  id: string;
  courseId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  durationSec: number;
  finishedAt?: { seconds?: number };
};

const LONG_ATTEMPT_SECONDS = 3 * 60 * 60;

function scoreTone(score: number) {
  if (score >= 80) {
    return "border-emerald-300/40 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300";
  }
  if (score >= 50) {
    return "border-amber-300/40 bg-amber-400/10 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-300/40 bg-rose-400/10 text-rose-700 dark:text-rose-300";
}

function scoreBarTone(score: number) {
  if (score >= 80) {
    return "bg-emerald-500 dark:bg-emerald-300";
  }
  if (score >= 50) {
    return "bg-amber-500 dark:bg-amber-300";
  }
  return "bg-rose-500 dark:bg-rose-300";
}

export default function AttemptsPage() {
  const { user } = useAuth();
  useProfile();
  const router = useRouter();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user) {
      return;
    }

    const fetchAttempts = async () => {
      setLoading(true);
      setError(null);
      const attemptRef = collection(db, "attempts");
      const q = query(attemptRef, where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<AttemptRow, "id">),
      }));
      setAttempts(rows);
      setLoading(false);
    };

    fetchAttempts().catch(() => {
      setError("Unable to load attempts.");
      setLoading(false);
    });
  }, [user, reloadKey]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return attempts
      .filter((attempt) => courseFilter === "ALL" || attempt.courseId === courseFilter)
      .filter((attempt) => !term || attempt.courseId.toLowerCase().includes(term))
      .sort((a, b) => (b.finishedAt?.seconds ?? 0) - (a.finishedAt?.seconds ?? 0));
  }, [attempts, courseFilter, search]);

  const courseOptions = useMemo(() => {
    const ids = new Set(attempts.map((attempt) => attempt.courseId).filter(Boolean));
    SUPPORTED_COURSES.forEach((course) => ids.add(course.id));
    return Array.from(ids).sort();
  }, [attempts]);

  const summary = useMemo(() => {
    const bestScore = attempts.length ? Math.max(...attempts.map((attempt) => attempt.scorePercent || 0)) : 0;
    const averageScore = attempts.length
      ? Math.round(attempts.reduce((total, attempt) => total + (attempt.scorePercent || 0), 0) / attempts.length)
      : 0;
    const latest = [...attempts].sort((a, b) => (b.finishedAt?.seconds ?? 0) - (a.finishedAt?.seconds ?? 0))[0];

    return {
      total: attempts.length,
      bestScore,
      averageScore,
      latestCourse: latest?.courseId ?? "-",
    };
  }, [attempts]);

  const formatDate = (seconds?: number) => {
    if (!seconds) {
      return "-";
    }
    return new Date(seconds * 1000).toLocaleDateString("en-NG", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatDuration = (durationSec?: number) => {
    const seconds = durationSec ?? 0;
    if (seconds <= 0) {
      return "Not recorded";
    }
    if (seconds > LONG_ATTEMPT_SECONDS) {
      return "Over time";
    }
    return formatHmsFromSeconds(seconds);
  };

  const getCourseLabel = (courseId: string) => {
    return SUPPORTED_COURSES.find((course) => course.id === courseId)?.label ?? "Saved attempt";
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">Attempt History</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Review your completed sessions, scores, and missed questions.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total attempts", value: summary.total, helper: "Completed sessions" },
              { label: "Best score", value: `${summary.bestScore}%`, helper: "Highest recorded score" },
              { label: "Average score", value: `${summary.averageScore}%`, helper: "Across all attempts" },
              { label: "Latest course", value: summary.latestCourse, helper: "Most recent session" },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-vault/10 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/70"
              >
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</div>
                <div className="mt-2 truncate text-2xl font-semibold text-ink dark:text-white">{item.value}</div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.helper}</div>
              </div>
            ))}
          </div>


          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-vault/10 bg-white/70 p-3 dark:border-white/10 dark:bg-slate-900/60">
            <select
              className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white sm:w-56"
              value={courseFilter}
              onChange={(event) => setCourseFilter(event.target.value)}
            >
              <option value="ALL">All courses</option>
              {courseOptions.map((courseId) => (
                <option key={courseId} value={courseId}>
                  {courseId}
                </option>
              ))}
            </select>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by course"
              className="w-full rounded-xl py-6 sm:w-64"
            />
            <span className="rounded-full border border-vault/10 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-white/10">
              {filtered.length} attempts
            </span>
            <button
              type="button"
              className="rounded-xl border border-vault/20 px-4 py-2.5 text-xs font-semibold text-vault transition hover:-translate-y-0.5 hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
              onClick={() => setReloadKey((prev) => prev + 1)}
            >
              Refresh
            </button>
          </div>

          <div className="mt-6 space-y-3">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
                <button
                  type="button"
                  className="ml-2 font-semibold text-vault underline"
                  onClick={() => setReloadKey((prev) => prev + 1)}
                >
                  Retry
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-vault/20 bg-white/70 p-8 text-center dark:border-white/10 dark:bg-slate-900/60">
                <div className="text-lg font-semibold text-ink dark:text-white">No attempts yet</div>
                <div className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">
                  Your completed quizzes will appear here after your first practice session.
                </div>
              </div>
            ) : (
              filtered.map((attempt, index) => {
                const latest = index === 0 && courseFilter === "ALL" && !search.trim();
                const durationLabel = formatDuration(attempt.durationSec);

                return (
                  <div
                    key={attempt.id}
                    className="group rounded-2xl border border-vault/10 bg-white/85 p-4 text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-vault/20 hover:shadow-lg dark:border-white/10 dark:bg-slate-900/80 dark:hover:border-white/20"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-base font-semibold text-ink dark:text-white">{attempt.courseId}</div>
                          {latest ? (
                            <span className="rounded-full border border-cyan-300/40 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-700 dark:text-cyan-300">
                              Latest
                            </span>
                          ) : null}
                          <span className="rounded-full border border-emerald-300/40 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                            Review ready
                          </span>
                        </div>
                        <div className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
                          {getCourseLabel(attempt.courseId)}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{attempt.correctCount}/{attempt.totalQuestions} correct</span>
                          <span>/</span>
                          <span>{formatDate(attempt.finishedAt?.seconds)}</span>
                          <span>/</span>
                          <span>{durationLabel}</span>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[180px_auto] sm:items-center">
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <span className={cn("rounded-full border px-3 py-1 text-sm font-semibold", scoreTone(attempt.scorePercent))}>
                              {attempt.scorePercent}%
                            </span>
                            <span className="text-xs font-semibold text-slate-500">Score</span>
                          </div>
                          <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-white/10">
                            <div
                              className={cn("h-full rounded-full transition-all", scoreBarTone(attempt.scorePercent))}
                              style={{ width: `${Math.min(100, Math.max(0, attempt.scorePercent))}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-vault px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-vault/90 hover:shadow-lg dark:bg-vaultLight dark:text-slate-950 dark:hover:bg-cyan-200"
                          onClick={() => router.push(`/attempts/${attempt.id}`)}
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}

