"use client";

import Link from "next/link";

import { AppIconTile } from "@/components/AppIcon";
import { buttonVariants } from "@/components/ui/button";
import { type CourseNote, formatFileSize } from "@/lib/courseNotes";

export default function NoteCard({ note, courseId }: { note: CourseNote; courseId: string }) {
  const sizeLabel = formatFileSize(note.fileSize);
  const uploadedLabel = note.uploadedAt?.toDate
    ? note.uploadedAt.toDate().toLocaleDateString("en-NG", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <article className="rounded-xl border border-vault/10 bg-white/90 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-vault/25 hover:shadow-lg hover:shadow-cyan-500/10 dark:border-white/10 dark:bg-slate-900/80 dark:hover:border-cyan-300/30">
      <div className="flex items-start gap-3">
        <AppIconTile name="notes" tone="cyan" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
            Lecture {note.lectureNumber}
          </div>
          <h2 className="mt-1 text-base font-semibold leading-6 text-ink dark:text-white">
            {note.title}
          </h2>
          {note.description ? (
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {note.description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
          PDF Slide
        </span>
        {sizeLabel ? (
          <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
            {sizeLabel}
          </span>
        ) : null}
        {uploadedLabel ? (
          <span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
            Uploaded {uploadedLabel}
          </span>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href={`/courses/${courseId}/notes/${note.id}`} className={buttonVariants({ size: "sm" })}>
          Read Now
        </Link>
      </div>
    </article>
  );
}
