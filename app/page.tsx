"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { useAuth } from "@/context/AuthContext";

const previewCourses = [
  { id: "DLD 211", label: "Developmental Leadership Dynamics I", status: "Ready", tone: "cyan" },
  { id: "TMC 411", label: "Total Man Concept VII", status: "Ready", tone: "blue" },
  { id: "TMC 511", label: "Total Man Concept IX", status: "Ready", tone: "violet" },
];

const semesterCourseCount = 3;

const stats = [
  "3,000+ students",
  "Timed quizzes",
  "Full review",
  "Live leaderboards",
];

const features = [
  { title: "Timed practice", detail: "Practice under exam pressure." },
  { title: "Answer review", detail: "See missed answers immediately." },
  { title: "Attempt history", detail: "Track every completed session." },
  { title: "Fresh questions", detail: "New semester DLD and TMC questions are available." },
];

export default function HomePage() {
  const { user, loading } = useAuth();
  const [activeCourse, setActiveCourse] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveCourse((current) => (current + 1) % previewCourses.length);
    }, 2600);

    return () => window.clearInterval(timer);
  }, []);

  const selected = previewCourses[activeCourse];
  const ctaHref = user ? "/dashboard" : "/auth/signup";
  const ctaLabel = user ? "Open dashboard" : "Start practicing";

  const activityRows = useMemo(
    () => [
      { name: "Course questions", value: `${semesterCourseCount} courses` },
      { name: "Practice mode", value: "Random questions" },
      { name: "Review", value: "Full breakdown" },
    ],
    []
  );

  return (
    <section className="min-h-[calc(100vh-4rem)] overflow-hidden bg-[#f7f8fa] text-ink dark:bg-[#07101d] dark:text-white">
      <div className="home-grid-bg">
        <div className="container-wide py-6 sm:py-8 lg:py-9">
          <div className="grid min-h-[calc(100vh-13.5rem)] min-w-0 items-center gap-8 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="min-w-0 max-w-3xl">
              <div className="home-reveal inline-flex max-w-full items-center gap-2 rounded-full border border-cyan-500/20 bg-white/90 px-3 py-2 text-xs font-semibold uppercase text-cyan-700 shadow-sm dark:border-cyan-300/15 dark:bg-white/5 dark:text-cyan-200">
                <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.8)]" />
                <span className="pv-safe-text">Built for CU students</span>
              </div>

              <h1 className="home-reveal home-delay-1 mt-5 max-w-3xl text-[2.85rem] font-semibold leading-[1.02] tracking-[-0.065em] text-slate-950 dark:text-white min-[380px]:text-[3.25rem] sm:text-[4.25rem] lg:text-[4.65rem]">
                Practice TMC and DLD smarter
              </h1>

              <p className="home-reveal home-delay-2 mt-5 max-w-2xl text-[1rem] font-normal leading-7 text-slate-600 dark:text-slate-300 min-[380px]:text-[1.08rem] sm:text-[1.18rem] sm:leading-8">
                The all-in-one exam prep platform for CU students. TMC & DLD lecture slides,
                timed practice quizzes, instant review, and leaderboard rankings.
              </p>

              <div className="home-reveal home-delay-3 mt-6 flex flex-wrap items-center gap-3">
                {loading ? (
                  <div className="h-11 w-36 rounded-md bg-slate-200 dark:bg-white/10" />
                ) : (
                  <>
                    <Link href={ctaHref} className="home-action-primary">
                      {ctaLabel}
                    </Link>
                    {!user ? (
                      <Link href="/auth/login" className="home-action-secondary">
                        Log in
                      </Link>
                    ) : null}
                  </>
                )}
              </div>

              <div className="home-reveal home-delay-4 mt-6 flex max-w-2xl flex-wrap gap-2">
                {stats.map((stat) => (
                  <div
                    key={stat}
                    className="home-stat-pill rounded-full border border-slate-200 bg-white/80 px-4 py-2 text-sm font-medium text-slate-700 shadow-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                  >
                    {stat}
                  </div>
                ))}
              </div>
            </div>

            <div className="home-reveal home-delay-2 relative min-w-0 lg:pt-5">
              <div className="home-preview-shell">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
                  <div>
                    <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      Student workspace
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-950 dark:text-white">
                      Exam prep dashboard
                    </div>
                  </div>
                  <div className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-700 dark:text-cyan-200">
                    {semesterCourseCount} courses available
                  </div>
                </div>

                <div className="grid gap-4 p-4 sm:grid-cols-[0.88fr_1.12fr]">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Featured questions
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        DLD + TMC
                      </div>
                    </div>
                    <div className="grid gap-2">
                    {previewCourses.map((course, index) => {
                      const active = index === activeCourse;
                      return (
                        <button
                          key={course.id}
                          type="button"
                          className={[
                            "home-course-tile w-full rounded-lg border px-3 py-2.5 text-left",
                            active
                              ? "is-active border-cyan-400 bg-cyan-50 shadow-sm dark:border-cyan-300/40 dark:bg-cyan-300/10"
                              : "border-slate-200 bg-white/80 hover:border-cyan-300 dark:border-white/10 dark:bg-white/[0.03]",
                          ].join(" ")}
                          onClick={() => setActiveCourse(index)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-950 dark:text-white">
                              {course.id}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300">
                              {course.status}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {course.label}
                          </div>
                        </button>
                      );
                    })}
                    </div>
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white/70 px-3 py-2 text-xs text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
                      Current exam set: DLD 211, TMC 411, and TMC 511.
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-950/70">
                    <div key={selected.id} className="home-session-swap">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                          Active session
                        </div>
                        <div className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">
                          {selected.id}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950 px-3 py-2 text-right text-white dark:bg-white dark:text-slate-950">
                        <div className="text-[11px] uppercase opacity-70">Status</div>
                        <div className="text-sm font-semibold">{selected.status}</div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Quiz setup
                      </div>
                      <div className="mt-2 grid grid-cols-4 gap-2">
                        {[15, 30, 50, 70].map((count) => (
                          <div
                            key={count}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                          >
                            {count}Q
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Quiz setup</span>
                        <span>Randomized each attempt</span>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {["Timed", "Review", "Rank"].map((label, index) => (
                        <div
                          key={label}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-3 text-center dark:border-white/10 dark:bg-white/[0.04]"
                        >
                          <div className="text-sm font-semibold text-slate-950 dark:text-white">
                            {index === 0 ? "7-45m" : index === 1 ? "Full" : "Live"}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 space-y-2">
                      {activityRows.map((row) => (
                        <div
                          key={row.name}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-white/10"
                        >
                          <span className="text-slate-500 dark:text-slate-400">{row.name}</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="home-reveal home-delay-4 grid gap-3 pb-7 sm:grid-cols-2 lg:grid-cols-4 lg:pb-9">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="home-feature-card rounded-xl border border-slate-200 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="text-sm font-semibold text-slate-950 dark:text-white">
                  {feature.title}
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {feature.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
