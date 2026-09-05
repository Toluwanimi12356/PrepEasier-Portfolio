"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatFileSize, getCourseNoteById, type CourseNote } from "@/lib/courseNotes";
import { SUPPORTED_COURSES } from "@/lib/courses";

export default function PdfViewerPage() {
  const params = useParams();
  const courseId = String(params.courseId || "");
  const noteId = String(params.noteId || "");
  const course = SUPPORTED_COURSES.find((row) => row.id === courseId);
  const [note, setNote] = useState<CourseNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const row = await getCourseNoteById(noteId);
        if (!row || row.courseId !== courseId || !row.isActive) {
          if (!cancelled) {
            setError("Could not load notes. Please try again.");
            setNote(null);
            setLoading(false);
          }
          return;
        }
        if (!cancelled) {
          setNote(row);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError("Could not load notes. Please try again.");
          setLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [courseId, noteId]);

  const fileSizeLabel = formatFileSize(note?.fileSize);

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="rounded-2xl border border-vault/10 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/80 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
                  {courseId} Lecture Slide
                </div>
                <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink dark:text-white sm:text-2xl">
                  {loading ? "Loading course notes..." : note?.title ?? "Lecture note"}
                </h1>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {course ? (
                    <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                      {course.label}
                    </span>
                  ) : null}
                  {note ? (
                    <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                      Lecture {note.lectureNumber}
                    </span>
                  ) : null}
                  {fileSizeLabel ? (
                    <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                      {fileSizeLabel}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/courses/${courseId}/notes`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Back to Notes
                </Link>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="mt-5 space-y-3" aria-live="polite" aria-busy="true">
              <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">Loading course notes...</div>
              <Skeleton className="h-[70vh] w-full rounded-xl" />
            </div>
          ) : error ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-200">
              {error}
            </div>
          ) : note ? (
            <div className="mt-5 overflow-hidden rounded-xl border border-vault/10 bg-white shadow-sm dark:border-white/10 dark:bg-slate-950">
              <iframe
                src={note.fileUrl}
                className="h-[78vh] w-full bg-white"
                title={`${courseId} Lecture ${note.lectureNumber}: ${note.title}`}
              />
            </div>
          ) : null}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
