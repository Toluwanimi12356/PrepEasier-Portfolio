"use client";

import { useEffect, useState } from "react";

import NoteCard from "@/components/course-notes/NoteCard";
import { Skeleton } from "@/components/ui/skeleton";
import { getCourseNotes, type CourseNote } from "@/lib/courseNotes";

export default function CourseNotesList({ courseId }: { courseId: string }) {
  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await getCourseNotes(courseId);
        if (!cancelled) {
          setNotes(rows);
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
  }, [courseId]);

  if (loading) {
    return (
      <div className="mt-5 space-y-3" aria-live="polite" aria-busy="true">
        <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">Loading course notes...</div>
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-200">
        {error}
      </div>
    );
  }

  if (notes.length === 0) {
    return (
      <div className="mt-5 rounded-xl border border-cyan-300/25 bg-cyan-50/70 p-5 text-sm text-slate-600 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-300/[0.045] dark:text-slate-300">
        <div className="text-base font-semibold text-ink dark:text-white">No notes/slides have been uploaded for this course yet.</div>
      </div>
    );
  }

  return (
    <div className="mt-5 grid gap-3 lg:grid-cols-2">
      {notes.map((note) => (
        <NoteCard key={note.id} note={note} courseId={courseId} />
      ))}
    </div>
  );
}
