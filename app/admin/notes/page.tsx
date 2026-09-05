"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProfile } from "@/context/ProfileContext";
import {
  deleteCourseNote,
  formatFileSize,
  getAdminCourseNotes,
  type CourseNote,
  uploadCourseNote,
} from "@/lib/courseNotes";
import { SUPPORTED_COURSES } from "@/lib/courses";

export default function AdminNotesPage() {
  const { profile } = useProfile();
  const isAdmin = Boolean(profile?.isAdmin);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [courseId, setCourseId] = useState(SUPPORTED_COURSES[0]?.id ?? "");
  const [lectureNumber, setLectureNumber] = useState("1");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectedCourse = useMemo(
    () => SUPPORTED_COURSES.find((course) => course.id === courseId),
    [courseId]
  );

  useEffect(() => {
    if (!isAdmin || !courseId) {
      return;
    }

    let cancelled = false;
    const run = async () => {
      setNotesLoading(true);
      setNotesError(null);
      try {
        const rows = await getAdminCourseNotes(courseId);
        if (!cancelled) {
          setNotes(rows);
          setNotesLoading(false);
        }
      } catch {
        if (!cancelled) {
          setNotesError("Unable to load uploaded notes.");
          setNotesLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [courseId, isAdmin, reloadKey]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatus(null);

    const parsedLectureNumber = Number(lectureNumber);
    if (!courseId) {
      setError("Course is required.");
      return;
    }
    if (!Number.isInteger(parsedLectureNumber) || parsedLectureNumber < 1) {
      setError("Lecture number must be a positive number.");
      return;
    }
    if (!title.trim()) {
      setError("Lecture title is required.");
      return;
    }
    if (!file) {
      setError("PDF file is required.");
      return;
    }
    if (file.type !== "application/pdf") {
      setError("Only PDF files are allowed.");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      await uploadCourseNote(
        {
          courseId,
          lectureNumber: parsedLectureNumber,
          title: title.trim(),
          description: description.trim() || undefined,
          downloadEnabled: true,
          isActive: true,
        },
        file,
        setProgress
      );
      setStatus("Course note uploaded.");
      setTitle("");
      setDescription("");
      setFile(null);
      setProgress(null);
      setLectureNumber(String(parsedLectureNumber + 1));
      if (formRef.current) {
        const fileInput = formRef.current.elements.namedItem("noteFile") as HTMLInputElement | null;
        if (fileInput) {
          fileInput.value = "";
        }
      }
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload course note.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (note: CourseNote) => {
    const confirmed = window.confirm(`Delete Lecture ${note.lectureNumber}: ${note.title}?`);
    if (!confirmed) {
      return;
    }

    setDeletingId(note.id);
    setError(null);
    setStatus(null);
    try {
      await deleteCourseNote(note);
      setStatus("Course note deleted.");
      setNotes((current) => current.filter((row) => row.id !== note.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete course note.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">Course Notes Admin</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Upload PDF slides and save metadata per course.
              </p>
            </div>
            <div className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold uppercase text-amber-700 dark:text-amber-300">
              Notes tool
            </div>
          </div>

          {!isAdmin ? (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Admin access required.
            </div>
          ) : (
            <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,0.8fr)]">
              <form
                ref={formRef}
                onSubmit={handleSubmit}
                className="space-y-5 rounded-2xl border border-vault/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/80"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-ink dark:text-white">
                    Course
                    <select
                      value={courseId}
                      onChange={(event) => setCourseId(event.target.value)}
                      className="mt-2 h-10 w-full rounded-xl border border-vault/10 bg-white px-3 text-sm text-ink outline-none focus:border-vault dark:border-white/10 dark:bg-slate-950 dark:text-white"
                      required
                    >
                      {SUPPORTED_COURSES.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.id} - {course.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm font-semibold text-ink dark:text-white">
                    Lecture number
                    <Input
                      className="mt-2"
                      min={1}
                      type="number"
                      value={lectureNumber}
                      onChange={(event) => setLectureNumber(event.target.value)}
                      required
                    />
                  </label>
                </div>

                <label className="block text-sm font-semibold text-ink dark:text-white">
                  Lecture title
                  <Input
                    className="mt-2"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Making Choices in Marriage"
                    required
                  />
                </label>

                <label className="block text-sm font-semibold text-ink dark:text-white">
                  Description
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="mt-2 min-h-28 w-full rounded-xl border border-vault/10 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-vault dark:border-white/10 dark:bg-slate-950 dark:text-white"
                    placeholder="Optional lecture description"
                  />
                </label>

                <label className="block text-sm font-semibold text-ink dark:text-white">
                  PDF file
                  <Input
                    name="noteFile"
                    className="mt-2"
                    type="file"
                    accept="application/pdf"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                    required
                  />
                </label>

                {progress !== null ? (
                  <div className="rounded-xl border border-vault/10 bg-vault/5 p-3 text-sm text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                    Upload progress: {progress}%
                  </div>
                ) : null}
                {error ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-200">
                    {error}
                  </div>
                ) : null}
                {status ? (
                  <div className="rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                    {status}
                  </div>
                ) : null}

                <Button type="submit" disabled={uploading}>
                  {uploading ? "Uploading..." : "Upload Note"}
                </Button>
              </form>

              <section className="rounded-2xl border border-vault/10 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/80">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-ink dark:text-white">Uploaded Notes</h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {selectedCourse ? `${courseId} - ${selectedCourse.label}` : courseId}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReloadKey((key) => key + 1)}
                    disabled={notesLoading}
                  >
                    Refresh
                  </Button>
                </div>

                {notesLoading ? (
                  <div className="mt-5 text-sm text-slate-600 dark:text-slate-300">Loading uploaded notes...</div>
                ) : notesError ? (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-200">
                    {notesError}
                  </div>
                ) : notes.length === 0 ? (
                  <div className="mt-5 rounded-xl border border-cyan-300/25 bg-cyan-50/70 p-4 text-sm text-slate-600 dark:border-cyan-300/15 dark:bg-cyan-300/[0.045] dark:text-slate-300">
                    No notes uploaded for this course yet.
                  </div>
                ) : (
                  <div className="mt-5 space-y-3">
                    {notes.map((note) => {
                      const sizeLabel = formatFileSize(note.fileSize);
                      return (
                        <article
                          key={note.id}
                          className="rounded-xl border border-vault/10 bg-white/75 p-4 text-sm shadow-sm dark:border-white/10 dark:bg-white/[0.04]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold uppercase tracking-wide text-vault dark:text-vaultLight">
                                Lecture {note.lectureNumber}
                              </div>
                              <div className="mt-1 font-semibold text-ink dark:text-white">{note.title}</div>
                              <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                                {note.fileName}{sizeLabel ? ` - ${sizeLabel}` : ""}
                              </div>
                              {!note.isActive ? (
                                <div className="mt-2 inline-flex rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                  Inactive
                                </div>
                              ) : null}
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDelete(note)}
                              disabled={deletingId === note.id}
                            >
                              {deletingId === note.id ? "Deleting..." : "Delete"}
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
