"use client";

import { useEffect, useMemo, useState } from "react";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { Timestamp, collection, getCountFromServer, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { SUPPORTED_COURSES } from "@/lib/courses";
import { Skeleton } from "@/components/ui/skeleton";
import { AppIconTile } from "@/components/AppIcon";
import Link from "next/link";

type Attempt = {
  id: string;
  courseId: string;
  scorePercent: number;
  totalQuestions?: number;
  finishedAt?: { seconds: number };
};

type AdminCourseTodayStat = {
  courseId: string;
  attemptsTodayRaw: number;
  attemptsTodayValid: number;
  uniqueUsersToday: number;
};

type AdminDashboardStats = {
  profilesCount: number;
  usernamesCount: number;
  questionsCount: number;
  attemptsTodayGlobalRaw: number;
  attemptsTodayGlobalValid: number;
  uniqueUsersToday: number;
  perCourseToday: AdminCourseTodayStat[];
};

export default function DashboardPage() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminStats, setAdminStats] = useState<AdminDashboardStats | null>(null);
  const [adminStatsLoading, setAdminStatsLoading] = useState(false);
  const [adminStatsError, setAdminStatsError] = useState<string | null>(null);
  const isAdmin = Boolean(profile?.isAdmin);

  useEffect(() => {
    if (!isAdmin) {
      setAdminStats(null);
      setAdminStatsLoading(false);
      setAdminStatsError(null);
      return;
    }

    const fetchAdminStats = async () => {
      setAdminStatsLoading(true);
      setAdminStatsError(null);
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const startOfDayTs = Timestamp.fromDate(startOfDay);

      const [profilesCountSnap, usernamesCountSnap, questionsCountSnap, attemptsTodaySnapshot] = await Promise.all([
        getCountFromServer(collection(db, "profiles")),
        getCountFromServer(collection(db, "usernames")),
        getCountFromServer(collection(db, "questions")),
        getDocs(
          query(
            collection(db, "attempts"),
            where("finishedAt", ">=", startOfDayTs)
          )
        ),
      ]);

      const MIN_VALID_DURATION_SECONDS = 20;
      const attemptsTodayGlobalRaw = attemptsTodaySnapshot.size;
      let attemptsTodayGlobalValid = 0;
      const uniqueUsersToday = new Set<string>();
      const perCourseRaw = new Map<string, number>();
      const perCourseValid = new Map<string, number>();
      const perCourseUnique = new Map<string, Set<string>>();

      for (const docSnap of attemptsTodaySnapshot.docs) {
        const data = docSnap.data() as { courseId?: string; userId?: string; durationSec?: number };
        if (!data.courseId) {
          continue;
        }
        perCourseRaw.set(data.courseId, (perCourseRaw.get(data.courseId) ?? 0) + 1);

        const durationSec = typeof data.durationSec === "number" ? data.durationSec : 0;
        if (durationSec < MIN_VALID_DURATION_SECONDS) {
          continue;
        }

        attemptsTodayGlobalValid += 1;
        perCourseValid.set(data.courseId, (perCourseValid.get(data.courseId) ?? 0) + 1);
        if (data.userId) {
          uniqueUsersToday.add(data.userId);
          if (!perCourseUnique.has(data.courseId)) {
            perCourseUnique.set(data.courseId, new Set<string>());
          }
          perCourseUnique.get(data.courseId)?.add(data.userId);
        }
      }

      const perCourseCounts: AdminCourseTodayStat[] = SUPPORTED_COURSES.map((course) => ({
        courseId: course.id,
        attemptsTodayRaw: perCourseRaw.get(course.id) ?? 0,
        attemptsTodayValid: perCourseValid.get(course.id) ?? 0,
        uniqueUsersToday: perCourseUnique.get(course.id)?.size ?? 0,
      }));

      setAdminStats({
        profilesCount: profilesCountSnap.data().count,
        usernamesCount: usernamesCountSnap.data().count,
        questionsCount: questionsCountSnap.data().count,
        attemptsTodayGlobalRaw,
        attemptsTodayGlobalValid,
        uniqueUsersToday: uniqueUsersToday.size,
        perCourseToday: perCourseCounts,
      });
      setAdminStatsLoading(false);
    };

    fetchAdminStats().catch(() => {
      setAdminStats(null);
      setAdminStatsLoading(false);
      setAdminStatsError("Admin analytics unavailable (check Firestore rules and redeploy).");
    });
  }, [isAdmin]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const fetchAttempts = async () => {
      const attemptRef = collection(db, "attempts");
      const q = query(attemptRef, where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Omit<Attempt, "id">) }));
      setAttempts(rows);
      setLoading(false);
    };

    fetchAttempts().catch(() => setLoading(false));
  }, [user]);

  const bestScores = useMemo(() => {
    const best = new Map<string, number>();
    for (const attempt of attempts) {
      const prev = best.get(attempt.courseId) ?? 0;
      if (attempt.scorePercent > prev) {
        best.set(attempt.courseId, attempt.scorePercent);
      }
    }
    return best;
  }, [attempts]);

  const attemptsUsed = useMemo(() => {
    const used = new Map<string, number>();
    for (const attempt of attempts) {
      used.set(attempt.courseId, (used.get(attempt.courseId) ?? 0) + 1);
    }
    return used;
  }, [attempts]);

  const recentAttempts = useMemo(() => {
    return [...attempts]
      .filter((attempt) => typeof attempt.finishedAt?.seconds === "number")
      .sort((a, b) => (b.finishedAt?.seconds ?? 0) - (a.finishedAt?.seconds ?? 0))
      .slice(0, 5);
  }, [attempts]);

  const supportedCourseIds = useMemo(() => new Set(SUPPORTED_COURSES.map((course) => course.id)), []);

  const practicedTodayCount = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfDaySeconds = Math.floor(startOfDay.getTime() / 1000);
    return attempts.filter((attempt) => (attempt.finishedAt?.seconds ?? 0) >= startOfDaySeconds).length;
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

  const bestOverallScore = attempts.length ? Math.max(...attempts.map((attempt) => attempt.scorePercent)) : 0;
  const getCourseStatus = (courseId: string) => {
    if (supportedCourseIds.has(courseId)) {
      return "Active";
    }
    return "Saved";
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="pv-reveal -m-1 rounded-2xl border-0 bg-transparent p-1 shadow-none dark:bg-transparent sm:m-0 sm:rounded-3xl sm:border sm:border-vault/10 sm:bg-white/90 sm:p-6 sm:shadow-sm sm:dark:border-white/10 sm:dark:bg-slate-900/80">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">
                  Practice Overview
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Track attempts, scores, and course activity from one place.
                </p>
              </div>
              <span className="rounded-full border border-vault/15 bg-vault/5 px-3 py-1 text-xs font-semibold text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                {attempts.length} total attempts
              </span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-vault/10 bg-slate-50/70 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.035]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase text-slate-500">Access</div>
                  <AppIconTile name="shield" tone="amber" />
                </div>
                <div className="mt-3 flex items-center gap-2">
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-200">
                    Admin
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-500/40 dark:bg-slate-500/10 dark:text-slate-200">
                    Full access
                  </span>
                )}
                </div>
                <div className="mt-2 text-xs text-slate-500">Current workspace access</div>
              </div>

              <div className="rounded-2xl border border-vault/10 bg-slate-50/70 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.035]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase text-slate-500">Best Score</div>
                  <AppIconTile name="trend" tone="cyan" />
                </div>
              {loading ? (
                <Skeleton className="mt-3 h-6 w-24" />
              ) : (
                <>
                  <div className="mt-2 text-3xl font-semibold text-ink dark:text-white">{bestOverallScore}%</div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div className="h-full rounded-full bg-cyan-500 dark:bg-cyan-300" style={{ width: `${Math.min(100, Math.max(0, bestOverallScore))}%` }} />
                  </div>
                  <div className="mt-2 text-xs text-slate-500">Highest recorded attempt</div>
                </>
              )}
            </div>

              <div className="rounded-2xl border border-vault/10 bg-slate-50/70 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.035]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase text-slate-500">Attempts Used</div>
                  <AppIconTile name="attempts" tone="vault" />
                </div>
              {loading ? (
                <Skeleton className="mt-3 h-6 w-24" />
              ) : (
                <div className="mt-2 text-2xl font-semibold text-ink dark:text-white">
                  {attempts.length}
                </div>
              )}
                <div className="mt-2 text-xs text-slate-500">All-time attempts</div>
            </div>

              <div className="rounded-2xl border border-vault/10 bg-slate-50/70 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.035]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase text-slate-500">Practiced Today</div>
                  <AppIconTile name="calendar" tone="emerald" />
                </div>
              {loading ? (
                <Skeleton className="mt-3 h-6 w-24" />
              ) : (
                <div className="mt-2 text-2xl font-semibold text-ink dark:text-white">
                  {practicedTodayCount}
                </div>
              )}
                <div className="mt-2 text-xs text-slate-500">Attempts completed today</div>
              </div>
            </div>
          </div>

          {isAdmin ? (
            <div className="mt-6 rounded-2xl border border-vault/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Admin Analytics
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    projectId: {db.app.options.projectId ?? "unknown"}
                  </div>
                </div>
                {adminStatsLoading ? (
                  <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-500 dark:border-white/10">
                    Loading
                  </span>
                ) : null}
              </div>
              {adminStatsError ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
                  {adminStatsError}
                </div>
              ) : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border border-vault/10 bg-white px-3 py-3 dark:border-white/10 dark:bg-slate-900/80">
                  <div className="text-xs uppercase text-slate-500">Users (Verified)</div>
                  <div className="mt-1 text-lg font-semibold text-ink dark:text-white">
                    {adminStatsLoading ? "-" : adminStats?.usernamesCount ?? 0}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Profiles: {adminStatsLoading ? "-" : adminStats?.profilesCount ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-vault/10 bg-white px-3 py-3 dark:border-white/10 dark:bg-slate-900/80">
                  <div className="text-xs uppercase text-slate-500">Questions</div>
                  <div className="mt-1 text-lg font-semibold text-ink dark:text-white">
                    {adminStatsLoading ? "-" : adminStats?.questionsCount ?? 0}
                  </div>
                  {!adminStatsLoading && (adminStats?.questionsCount ?? 0) === 0 ? (
                    <div className="mt-2 inline-flex rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      New questions pending import
                    </div>
                  ) : null}
                </div>
                <div className="rounded-lg border border-vault/10 bg-white px-3 py-3 dark:border-white/10 dark:bg-slate-900/80">
                  <div className="text-xs uppercase text-slate-500">Attempts Today (Valid)</div>
                  <div className="mt-1 text-lg font-semibold text-ink dark:text-white">
                    {adminStatsLoading ? "-" : adminStats?.attemptsTodayGlobalValid ?? 0}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Raw: {adminStatsLoading ? "-" : adminStats?.attemptsTodayGlobalRaw ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-vault/10 bg-white px-3 py-3 dark:border-white/10 dark:bg-slate-900/80">
                  <div className="text-xs uppercase text-slate-500">Active Users Today</div>
                  <div className="mt-1 text-lg font-semibold text-ink dark:text-white">
                    {adminStatsLoading ? "-" : adminStats?.uniqueUsersToday ?? 0}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Per-Course Today
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {(adminStats?.perCourseToday ?? []).length === 0 && !adminStatsLoading ? (
                    <div className="rounded-lg border border-vault/10 bg-white px-3 py-3 text-xs text-slate-500 dark:border-white/10 dark:bg-slate-900/80">
                      No active course questions yet.
                    </div>
                  ) : null}
                  {(adminStats?.perCourseToday ?? []).map((courseStat) => (
                    <div
                      key={courseStat.courseId}
                      className="rounded-lg border border-vault/10 bg-white px-3 py-3 dark:border-white/10 dark:bg-slate-900/80"
                    >
                      <div className="text-xs font-semibold uppercase text-slate-500">{courseStat.courseId}</div>
                      <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Valid attempts:{" "}
                        <span className="font-semibold text-ink dark:text-white">
                          {adminStatsLoading ? "-" : courseStat.attemptsTodayValid}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Raw: {adminStatsLoading ? "-" : courseStat.attemptsTodayRaw} • Unique users:{" "}
                        {adminStatsLoading ? "-" : courseStat.uniqueUsersToday}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <div className="mt-8 pv-reveal pv-delay-1">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight text-ink dark:text-white">Quick Actions</h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Link
                href="/courses"
                className="group rounded-xl border border-vault/10 bg-white/90 p-4 text-sm font-semibold text-ink shadow-sm pv-hover-lift dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
              >
                <div className="flex items-center gap-3">
                  <AppIconTile name="plus" tone="vault" className="transition group-hover:bg-vault/20" />
                  <div>
                    <div>Start TMC/DLD practice</div>
                    <div className="text-xs text-slate-500">Pick a practice course</div>
                  </div>
                </div>
              </Link>
              <Link
                href="/attempts"
                className="group rounded-xl border border-vault/10 bg-white/90 p-4 text-sm font-semibold text-ink shadow-sm pv-hover-lift dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
              >
                <div className="flex items-center gap-3">
                  <AppIconTile name="attempts" tone="vault" className="transition group-hover:bg-vault/20" />
                  <div>
                    <div>View Attempts</div>
                    <div className="text-xs text-slate-500">Review your history</div>
                  </div>
                </div>
              </Link>
              {SUPPORTED_COURSES[0] ? (
                <Link
                  href={`/leaderboard/${SUPPORTED_COURSES[0].id}`}
                  className="group rounded-xl border border-vault/10 bg-white/90 p-4 text-sm font-semibold text-ink shadow-sm pv-hover-lift dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                >
                  <div className="flex items-center gap-3">
                    <AppIconTile name="leaderboard" tone="vault" className="transition group-hover:bg-vault/20" />
                    <div>
                      <div>View Leaderboard</div>
                      <div className="text-xs text-slate-500">See top scores</div>
                    </div>
                  </div>
                </Link>
              ) : null}
              {isAdmin ? (
                <>
                  <Link
                    href="/admin/questions"
                    className="group rounded-xl border border-amber-300/30 bg-amber-50/60 p-4 text-sm font-semibold text-ink shadow-sm pv-hover-lift dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-white"
                  >
                    <div className="flex items-center gap-3">
                      <AppIconTile name="courses" tone="amber" />
                      <div>
                        <div>Manage Questions</div>
                        <div className="text-xs text-slate-500">Import and review questions</div>
                      </div>
                    </div>
                  </Link>
                  <Link
                    href="/admin/reviews"
                    className="group rounded-xl border border-amber-300/30 bg-amber-50/60 p-4 text-sm font-semibold text-ink shadow-sm pv-hover-lift dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-white"
                  >
                    <div className="flex items-center gap-3">
                      <AppIconTile name="reviews" tone="amber" />
                      <div>
                        <div>Review Feedback</div>
                        <div className="text-xs text-slate-500">Handle student reports</div>
                      </div>
                    </div>
                  </Link>
                </>
              ) : null}
            </div>
          </div>

          <div className="mt-10 border-t border-vault/10 pt-8 dark:border-white/10 pv-reveal pv-delay-1">
            <h2 className="text-lg font-semibold tracking-tight text-ink dark:text-white">Course Overview</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {SUPPORTED_COURSES.length === 0 ? (
                <div className="rounded-2xl border border-cyan-300/25 bg-cyan-50/70 p-5 text-sm text-slate-600 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-300/[0.045] dark:text-slate-300 sm:col-span-2 xl:col-span-3">
                  <div className="text-base font-semibold text-ink dark:text-white">
                    Courses are being refreshed
                  </div>
                  <p className="mt-2 max-w-2xl leading-6">
                    New TMC and DLD questions will appear here soon. Your previous attempts are still kept in your history.
                  </p>
                </div>
              ) : SUPPORTED_COURSES.map((course, index) => {
                const best = bestScores.get(course.id) ?? 0;
                return (
                  <Link
                    key={course.id}
                    href={`/quiz/${course.id}`}
                    className="group pv-card-compact pv-hover-lift pv-stagger-item"
                    style={{ animationDelay: `${0.05 + index * 0.05}s` }}
                  >
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      {course.id}
                    </div>
                    <div className="mt-2 text-base font-semibold text-ink dark:text-white">
                      Best: {best}%
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span>Attempts: {attemptsUsed.get(course.id) ?? 0}</span>
                    </div>
                    <div className="mt-2 text-xs text-slate-500">Unlimited attempts</div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-10 border-t border-vault/10 pt-8 dark:border-white/10 pv-reveal pv-delay-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight text-ink dark:text-white">Recent Attempts</h2>
              <Link href="/attempts" className="text-xs font-semibold text-vault hover:underline dark:text-vaultLight">
                View all ({attempts.length})
              </Link>
            </div>
            <div className="mt-4 space-y-3">
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : recentAttempts.length === 0 ? (
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  No attempts yet. Start a quiz to see your history here.
                </div>
              ) : (
                recentAttempts.map((attempt, index) => {
                  const status = getCourseStatus(attempt.courseId);
                  return (
                  <Link
                    key={`${attempt.courseId}-${index}`}
                    href={`/attempts/${attempt.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vault/10 bg-white px-4 py-3 text-sm text-slate-700 pv-stagger-item transition hover:border-vault/30 hover:bg-vault/5 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.04]"
                    style={{ animationDelay: `${0.05 + index * 0.06}s` }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink dark:text-white">
                        {attempt.courseId}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{formatDate(attempt.finishedAt?.seconds)}</span>
                        <span
                          className={[
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                            status === "Active"
                              ? "border-emerald-300/40 text-emerald-600 dark:text-emerald-300"
                              : "border-slate-300 text-slate-500 dark:border-white/15 dark:text-slate-400",
                          ].join(" ")}
                        >
                          {status === "Active" ? "Active course" : "Saved history"}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-full border border-vault/20 px-3 py-1 text-base font-semibold text-vault dark:border-vaultLight/20 dark:text-vaultLight">
                      {attempt.scorePercent}%
                    </div>
                    <div className="text-xs font-semibold text-slate-500">Review</div>
                  </Link>
                );
                })
              )}
            </div>
          </div>
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}

