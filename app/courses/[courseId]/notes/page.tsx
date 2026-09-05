"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import AppShell from "@/components/AppShell";
import CourseNotesList from "@/components/course-notes/CourseNotesList";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { buttonVariants } from "@/components/ui/button";
import { SUPPORTED_COURSES } from "@/lib/courses";

export default function CourseNotesPage() {
  const params = useParams();
  const courseId = String(params.courseId || "");
  const course = SUPPORTED_COURSES.find((row) => row.id === courseId);

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-vault/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/80 sm:p-6">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
                {courseId} Notes / Slides
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink dark:text-white">
                Lecture Slides
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                {course?.label ?? "Course notes"} arranged by lecture number for quick revision.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/courses" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Back to Courses
              </Link>
              {course ? (
                <Link href={`/quiz/${courseId}`} className={buttonVariants({ size: "sm" })}>
                  Practice Questions
                </Link>
              ) : null}
            </div>
          </div>

          {!course ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-200">
              This course is not available.
            </div>
          ) : (
            <CourseNotesList courseId={courseId} />
          )}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
