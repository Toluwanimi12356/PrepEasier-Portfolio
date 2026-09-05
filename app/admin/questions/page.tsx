"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  where,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/context/ProfileContext";
import { db } from "@/lib/firebase";
import { SUPPORTED_COURSES } from "@/lib/courses";

type QuestionRow = {
  id: string;
  courseId?: string;
  prompt: string;
  type: string;
  difficulty?: "easy" | "medium" | "hard";
  priority?: "normal" | "high";
  options?: string[];
  explanation?: string;
};

export default function AdminQuestionsPage() {
  const { profile } = useProfile();
  const isAdmin = Boolean(profile?.isAdmin);
  const [courseId, setCourseId] = useState<string>(SUPPORTED_COURSES[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [difficultyFilter, setDifficultyFilter] = useState<"ALL" | "easy" | "medium" | "hard">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | "normal" | "high">("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | string>("ALL");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    if (!courseId) {
      setQuestions([]);
      setLastDoc(null);
      setHasMore(false);
      setLoading(false);
      return;
    }

    const fetchQuestions = async () => {
      setLoading(true);
      setError(null);
      setHasMore(true);
      setLastDoc(null);
      const questionsRef = collection(db, "questions");
      const q = query(questionsRef, where("courseId", "==", courseId), limit(50));
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<QuestionRow, "id">),
      }));
      setQuestions(rows);
      setLastDoc(snapshot.docs[snapshot.docs.length - 1] ?? null);
      setHasMore(snapshot.docs.length === 50);
      setLoading(false);
    };

    fetchQuestions().catch(() => {
      setError("Unable to load questions.");
      setLoading(false);
    });
  }, [courseId, isAdmin, reloadKey]);

  const loadMore = async () => {
    if (!isAdmin || !hasMore || loading) {
      return;
    }
    try {
      setLoading(true);
      const questionsRef = collection(db, "questions");
      const q = lastDoc
        ? query(questionsRef, where("courseId", "==", courseId), startAfter(lastDoc), limit(50))
        : query(questionsRef, where("courseId", "==", courseId), limit(50));
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<QuestionRow, "id">),
      }));
      setQuestions((prev) => [...prev, ...rows]);
      setLastDoc(snapshot.docs[snapshot.docs.length - 1] ?? lastDoc);
      setHasMore(snapshot.docs.length === 50);
      setLoading(false);
    } catch {
      setError("Unable to load more questions.");
      setLoading(false);
    }
  };

  const filteredQuestions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions
      .filter((question) => !term || (question.prompt ?? "").toLowerCase().includes(term))
      .filter((question) => difficultyFilter === "ALL" || (question.difficulty ?? "medium") === difficultyFilter)
      .filter((question) => priorityFilter === "ALL" || (question.priority ?? "normal") === priorityFilter)
      .filter((question) => typeFilter === "ALL" || question.type === typeFilter);
  }, [questions, search, difficultyFilter, priorityFilter, typeFilter]);

  const typeOptions = useMemo(() => {
    const set = new Set(questions.map((question) => question.type).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [questions]);

  const handleDelete = async (questionId: string) => {
    if (!window.confirm("Delete this question? This cannot be undone.")) {
      return;
    }
    await deleteDoc(doc(db, "questions", questionId));
    setQuestions((prev) => prev.filter((question) => question.id !== questionId));
  };

  const updateQuestionTag = async (
    questionId: string,
    patch: Partial<Pick<QuestionRow, "difficulty" | "priority">>
  ) => {
    setSavingId(questionId);
    setError(null);
    try {
      await updateDoc(doc(db, "questions", questionId), patch);
      setQuestions((prev) =>
        prev.map((question) => (question.id === questionId ? { ...question, ...patch } : question))
      );
    } catch {
      setError("Unable to update question tags.");
    } finally {
      setSavingId(null);
    }
  };

  const bulkTagFiltered = async (difficulty: "easy" | "medium" | "hard", priority: "normal" | "high") => {
    if (!filteredQuestions.length) {
      return;
    }
    if (
      !window.confirm(
        `This will update ${filteredQuestions.length} filtered question(s) to ${difficulty}/${priority}. Continue?`
      )
    ) {
      return;
    }
    setBulkSaving(true);
    setError(null);
    try {
      const chunks: QuestionRow[][] = [];
      for (let index = 0; index < filteredQuestions.length; index += 400) {
        chunks.push(filteredQuestions.slice(index, index + 400));
      }
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach((question) => {
          batch.update(doc(db, "questions", question.id), { difficulty, priority });
        });
        await batch.commit();
      }
      const ids = new Set(filteredQuestions.map((question) => question.id));
      setQuestions((prev) =>
        prev.map((question) => (ids.has(question.id) ? { ...question, difficulty, priority } : question))
      );
    } catch {
      setError("Unable to bulk-tag filtered questions.");
    } finally {
      setBulkSaving(false);
    }
  };

  const hardOrHighCount = useMemo(() => {
    return filteredQuestions.filter(
      (question) => question.difficulty === "hard" || question.priority === "high"
    ).length;
  }, [filteredQuestions]);

  const resetFilters = () => {
    setSearch("");
    setDifficultyFilter("ALL");
    setPriorityFilter("ALL");
    setTypeFilter("ALL");
  };

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">
                Question Admin
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Search, audit, and manage question metadata across courses.
              </p>
            </div>
            <div className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold uppercase text-amber-700 dark:text-amber-300">
              Questions tool
            </div>
          </div>

          {!isAdmin ? (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Admin access required. Set <span className="font-semibold">profiles/&lt;uid&gt;.isAdmin</span>{" "}
              to true in Firestore to enable this page.
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Active courses", value: SUPPORTED_COURSES.length, helper: "Configured courses" },
                  { label: "Questions loaded", value: questions.length, helper: courseId || "No course selected" },
                  { label: "Filtered results", value: filteredQuestions.length, helper: "Current visible set" },
                  { label: "Hard/high", value: hardOrHighCount, helper: "In current filter" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-vault/10 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/75"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {stat.label}
                    </div>
                    <div className="mt-2 text-2xl font-semibold text-ink dark:text-white">{stat.value}</div>
                    <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{stat.helper}</div>
                  </div>
                ))}
              </div>

              {SUPPORTED_COURSES.length === 0 ? (
                <div className="rounded-2xl border border-cyan-300/25 bg-cyan-50/70 p-5 text-sm text-slate-600 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-300/[0.045] dark:text-slate-300">
                  <div className="text-base font-semibold text-ink dark:text-white">
                    No active course questions are imported
                  </div>
                  <p className="mt-2 max-w-2xl leading-6">
                    Import the new TMC and DLD questions before editing question metadata. This page will stay ready for audits once courses are configured.
                  </p>
                </div>
              ) : null}

              <div className="rounded-3xl border border-vault/10 bg-white/85 p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-ink dark:text-white">Filters</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Choose a course, narrow results, then audit or update metadata.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rounded-full border border-vault/20 px-3 py-1.5 text-xs font-semibold text-vault transition hover:bg-vault/10 dark:border-white/10 dark:text-vaultLight dark:hover:bg-white/10"
                    onClick={resetFilters}
                  >
                    Reset filters
                  </button>
                </div>
                <div className="grid gap-3 lg:grid-cols-12">
                <select
                  className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white lg:col-span-3"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                >
                  <option value="">Select course</option>
                  {SUPPORTED_COURSES.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.id} - {course.label}
                    </option>
                  ))}
                </select>
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search prompt"
                  className="w-full rounded-xl py-6 lg:col-span-4"
                />
                <select
                  className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white lg:col-span-2"
                  value={difficultyFilter}
                  onChange={(event) => setDifficultyFilter(event.target.value as "ALL" | "easy" | "medium" | "hard")}
                >
                  <option value="ALL">All difficulties</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <select
                  className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white lg:col-span-2"
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value as "ALL" | "normal" | "high")}
                >
                  <option value="ALL">All priorities</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
                <select
                  className="w-full rounded-xl border border-vault/10 bg-white px-3 py-3 text-sm font-semibold text-ink outline-none transition focus:border-vault/40 dark:border-white/10 dark:bg-slate-950/40 dark:text-white lg:col-span-1"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                >
                  <option value="ALL">All types</option>
                  {typeOptions.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-full border border-vault/10 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-white/10">
                    {filteredQuestions.length} of {questions.length} loaded
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReloadKey((prev) => prev + 1)}
                  >
                    Refresh
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={bulkSaving || filteredQuestions.length === 0}
                    onClick={() => bulkTagFiltered("hard", "high")}
                  >
                    {bulkSaving ? "Updating..." : "Bulk tag filtered"}
                  </Button>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Applies hard difficulty and high priority to the current results.
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : error ? (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              ) : filteredQuestions.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-vault/20 bg-white/70 p-8 text-center dark:border-white/10 dark:bg-slate-900/60">
                  <div className="text-lg font-semibold text-ink dark:text-white">
                    {courseId ? "No questions found" : "Select a course to inspect"}
                  </div>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {courseId
                      ? "These questions may not be imported yet, or the current filters are too narrow."
                      : "Choose an active course to load questions for audit and metadata updates."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {filteredQuestions.map((question, index) => (
                      <div
                        key={question.id}
                        className="rounded-2xl border border-vault/10 bg-white/85 p-4 text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-vault/25 hover:shadow-lg dark:border-white/10 dark:bg-slate-900/80 dark:hover:border-white/20"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-vault/10 bg-vault/5 px-2.5 py-1 text-[10px] font-semibold uppercase text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                                {question.type || "Question"}
                              </span>
                              <span className="rounded-full border border-slate-300/50 px-2.5 py-1 text-[10px] font-semibold uppercase text-slate-500 dark:border-white/15 dark:text-slate-400">
                                {question.difficulty ?? "medium"}
                              </span>
                              <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                                {question.priority ?? "normal"} priority
                              </span>
                              <span className="rounded-full border border-slate-300/50 px-2.5 py-1 text-[10px] font-semibold uppercase text-slate-500 dark:border-white/15 dark:text-slate-400">
                                #{index + 1}
                              </span>
                            </div>
                            <div className="mt-3 text-sm leading-6 text-ink dark:text-white">
                              {question.prompt}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span>Options: {question.options?.length ?? 0}</span>
                              <span>/</span>
                              <span>{question.explanation ? "Explanation included" : "No explanation"}</span>
                              <span>/</span>
                              <span>ID: {question.id.slice(0, 8)}</span>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                              <select
                                className="rounded-xl border border-vault/10 bg-white px-3 py-2 text-xs font-semibold text-ink dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                                value={question.difficulty ?? "medium"}
                                onChange={(event) =>
                                  updateQuestionTag(question.id, {
                                    difficulty: event.target.value as "easy" | "medium" | "hard",
                                  })
                                }
                                disabled={savingId === question.id}
                              >
                                <option value="easy">easy</option>
                                <option value="medium">medium</option>
                                <option value="hard">hard</option>
                              </select>
                              <select
                                className="rounded-xl border border-vault/10 bg-white px-3 py-2 text-xs font-semibold text-ink dark:border-white/10 dark:bg-slate-950/40 dark:text-white"
                                value={question.priority ?? "normal"}
                                onChange={(event) =>
                                  updateQuestionTag(question.id, {
                                    priority: event.target.value as "normal" | "high",
                                  })
                                }
                                disabled={savingId === question.id}
                              >
                                <option value="normal">normal</option>
                                <option value="high">high</option>
                              </select>
                              {savingId === question.id ? (
                                <span className="text-[11px] text-slate-500">Saving...</span>
                              ) : null}
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(question.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {hasMore ? (
                    <div className="pt-2">
                      <Button variant="outline" size="sm" onClick={loadMore} disabled={loading}>
                        {loading ? "Loading..." : "Load more"}
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          )}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}

