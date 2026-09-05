"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/firebase";
import { formatCourseOfStudy, SUPPORTED_COURSES } from "@/lib/courses";

type LeaderboardEntry = {
  uid: string;
  username: string;
  courseOfStudy: string;
  level: string;
  bestScorePercent: number;
  bestAttemptAtMs?: number;
};

const rankStyles = [
  {
    name: "Gold",
    ring: "border-amber-300/70 bg-amber-100/70 text-amber-700 shadow-amber-400/15 dark:bg-amber-300/10 dark:text-amber-300",
    badge: "bg-amber-300 text-slate-950",
    glow: "from-amber-300/35 via-amber-200/5 to-transparent",
    bar: "bg-amber-300",
  },
  {
    name: "Silver",
    ring: "border-slate-300/70 bg-slate-100/80 text-slate-600 shadow-slate-300/10 dark:bg-slate-200/10 dark:text-slate-100",
    badge: "bg-slate-200 text-slate-950",
    glow: "from-slate-200/25 via-slate-100/5 to-transparent",
    bar: "bg-slate-300",
  },
  {
    name: "Bronze",
    ring: "border-orange-300/70 bg-orange-100/70 text-orange-700 shadow-orange-400/10 dark:bg-orange-300/10 dark:text-orange-200",
    badge: "bg-orange-300 text-slate-950",
    glow: "from-orange-300/25 via-orange-200/5 to-transparent",
    bar: "bg-orange-300",
  },
];

function MedalIcon({ rank }: { rank: number }) {
  if (rank > 3) {
    return null;
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <path d="M7 3h10l-2.4 5.3A6.4 6.4 0 0 1 18.5 14a6.5 6.5 0 1 1-9.1-5.9L7 3Zm3.1 2 1.2 2.7c.23-.03.46-.04.7-.04.24 0 .47.01.7.04L13.9 5h-3.8ZM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 1.6 1 1.9 2.1.3-1.5 1.5.4 2.1-2-1-1.9 1 .4-2.1L9 13.8l2.1-.3 1-1.9Z" />
    </svg>
  );
}

export default function LeaderboardPage() {
  const params = useParams();
  const router = useRouter();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const courseId = useMemo(() => String(params.courseId || ""), [params.courseId]);
  const currentCourse = useMemo(
    () => SUPPORTED_COURSES.find((course) => course.id === courseId),
    [courseId]
  );
  const supported = Boolean(currentCourse);
  const podiumEntries = entries.slice(0, 3);
  const remainingEntries = entries.slice(3);

  useEffect(() => {
    if (!courseId || !supported) {
      setError("Unsupported course.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let cancelled = false;

    async function loadLeaderboard() {
      try {
        const entriesRef = collection(db, "leaderboards", courseId, "entries");
        const q = query(
          entriesRef,
          orderBy("bestScorePercent", "desc"),
          orderBy("bestAttemptAtMs", "asc"),
          limit(100)
        );
        const snapshot = await getDocs(q);
        const rows = snapshot.docs.map((docSnap) => docSnap.data() as LeaderboardEntry);
        const sorted = rows.sort((a, b) => {
          const scoreDiff = (b.bestScorePercent ?? 0) - (a.bestScorePercent ?? 0);
          if (scoreDiff != 0) {
            return scoreDiff;
          }
          return (a.bestAttemptAtMs ?? Number.MAX_SAFE_INTEGER) -
            (b.bestAttemptAtMs ?? Number.MAX_SAFE_INTEGER);
        });
        if (!cancelled) {
          setEntries(sorted);
          setLoading(false);
        }
      } catch (err) {
        console.error("Leaderboard snapshot error:", err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load leaderboard.");
          setLoading(false);
        }
      }
    }

    loadLeaderboard();

    return () => {
      cancelled = true;
    };
  }, [courseId, supported]);

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-ink dark:text-white">
                Leaderboard
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                See how students rank for each course based on their best practice score.
              </p>
              {currentCourse ? (
                <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-full border border-vault/15 bg-vault/10 px-3 py-1 text-xs font-semibold text-vault dark:border-vaultLight/20 dark:bg-vaultLight/10 dark:text-vaultLight">
                  <span>{currentCourse.id}</span>
                  <span className="h-1 w-1 rounded-full bg-current opacity-60" />
                  <span>{currentCourse.label}</span>
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden text-xs font-semibold uppercase tracking-wide text-slate-500 sm:inline">
                Course
              </span>
              <select
                className="rounded-xl border border-vault/15 bg-white px-3 py-2 text-sm font-semibold text-ink outline-none transition focus:border-vault dark:border-white/10 dark:bg-slate-900 dark:text-white"
                value={courseId}
                onChange={(event) => router.push(`/leaderboard/${event.target.value}`)}
              >
                {SUPPORTED_COURSES.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.id} - {course.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-6">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            ) : entries.length === 0 ? (
              <div className="rounded-2xl border border-vault/10 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-300">
                No attempts yet for this course.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid gap-3 lg:grid-cols-3">
                  {podiumEntries.map((entry, index) => {
                    const rank = index + 1;
                    const style = rankStyles[index];
                    return (
                      <div
                        key={`${entry.uid}-podium-${rank}`}
                        className={[
                          "leaderboard-podium group relative overflow-hidden rounded-2xl border p-4 shadow-xl transition duration-300 hover:-translate-y-1",
                          style.ring,
                          rank === 1 ? "lg:-mt-3 lg:pb-7" : "",
                        ].join(" ")}
                        style={{ animationDelay: `${0.05 + index * 0.08}s` }}
                      >
                        <div className={["absolute inset-0 bg-gradient-to-br opacity-80", style.glow].join(" ")} />
                        <div className="leaderboard-shine" />
                        <div className="relative flex items-start justify-between gap-3">
                          <div>
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-white/75 px-2.5 py-1 text-xs font-bold uppercase tracking-wide shadow-sm dark:bg-slate-950/35">
                              <MedalIcon rank={rank} />
                              {style.name}
                            </div>
                            <div className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">
                              {entry.username ?? "Student"}
                            </div>
                            <div className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                              {formatCourseOfStudy(entry.courseOfStudy)} - {entry.level ?? "-"} level
                            </div>
                          </div>
                          <div className={["flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-black shadow-lg", style.badge].join(" ")}>
                            #{rank}
                          </div>
                        </div>
                        <div className="relative mt-5">
                          <div className="flex items-end justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">Best score</span>
                            <span className="text-3xl font-black text-slate-950 dark:text-white">{entry.bestScorePercent ?? 0}%</span>
                          </div>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-950/10 dark:bg-white/10">
                            <div
                              className={["h-full rounded-full leaderboard-score-bar", style.bar].join(" ")}
                              style={{
                                width: `${Math.max(0, Math.min(100, entry.bestScorePercent ?? 0))}%`,
                                animationDelay: `${0.25 + index * 0.08}s`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="overflow-hidden rounded-2xl border border-vault/10 bg-white dark:border-white/10 dark:bg-slate-900/80">
                  <div className="grid grid-cols-[64px_1fr_90px] gap-3 border-b border-vault/10 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/10">
                    <div>Rank</div>
                    <div>Student</div>
                    <div className="text-right">Score</div>
                  </div>
                  <div className="divide-y divide-vault/10 dark:divide-white/10">
                    {remainingEntries.length > 0 ? remainingEntries.map((entry, index) => (
                      <div
                        key={`${entry.uid}-${index + 4}`}
                        className="grid grid-cols-[64px_1fr_90px] items-center gap-3 px-4 py-4 pv-stagger-item transition hover:bg-vault/5 dark:hover:bg-white/5"
                        style={{ animationDelay: `${0.05 + index * 0.04}s` }}
                      >
                        <div>
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-ink dark:bg-slate-800 dark:text-white">
                            {index + 4}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-ink dark:text-white">
                            {entry.username ?? "Student"}
                          </div>
                          <div className="truncate text-xs text-slate-600 dark:text-slate-300">
                            {formatCourseOfStudy(entry.courseOfStudy)} - {entry.level ?? "-"} level
                          </div>
                        </div>
                        <div className="text-right text-base font-semibold text-vault dark:text-vaultLight">
                          {entry.bestScorePercent ?? 0}%
                        </div>
                      </div>
                    )) : (
                      <div className="px-4 py-4 text-sm text-slate-500 dark:text-slate-400">
                        More students will appear here after they complete this course.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
