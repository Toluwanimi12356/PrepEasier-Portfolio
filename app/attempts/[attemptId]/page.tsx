"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/context/ProfileContext";
import { db } from "@/lib/firebase";
import { fixMojibake } from "@/lib/text";
import Toast from "@/components/Toast";
import { formatHmsFromSeconds } from "@/lib/time";

type AttemptRow = {
  userId: string;
  courseId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  durationSec?: number;
};

type AnswerRow = {
  questionOrder?: number;
  questionId: string;
  questionPrompt?: string;
  questionType?:
    | "mcq"
    | "mcq_single"
    | "tf"
    | "true_false"
    | "fill"
    | "fill_gap"
    | "mcq_multi"
    | "short"
    | "short_answer"
    | "match"
    | "matching"
    | "numerical"
    | "cloze"
    | "row-mcq-4x4"
    | "scenario-dropdown-4x4";
  questionOptionsSnapshot?: string[];
  questionRowsSnapshot?: {
    label: "A" | "B" | "C" | "D";
    stem: string;
    options: string[];
    correctIndex: number;
  }[];
  questionColumnASnapshot?: string[];
  questionColumnBSnapshot?: string[];
  questionPassageSnapshot?: string;
  questionLectureSnapshot?: { number?: number; title?: string } | null;
  questionExplanationSnapshot?: string;
  questionDifficultySnapshot?: string;
  questionPrioritySnapshot?: string;
  userAnswer: string;
  questionScore?: number;
  isCorrect: boolean;
  correctAnswerSnapshot:
    | string
    | string[]
    | boolean
    | number
    | number[]
    | Record<string, string[]>
    | { aIndex: number; bIndex: number }[]
    | { A?: "i" | "ii" | "iii" | "iv"; B?: "i" | "ii" | "iii" | "iv"; C?: "i" | "ii" | "iii" | "iv"; D?: "i" | "ii" | "iii" | "iv" }
    | { A?: number; B?: number; C?: number; D?: number };
};

type QuestionMeta = {
  options?: string[];
  passage?: string;
  lecture?: { number?: number; title?: string };
  explanation?: string;
  difficulty?: string;
  priority?: string;
  rows?: {
    label: "A" | "B" | "C" | "D";
    stem: string;
    options: string[];
    correctIndex: number;
  }[];
  columnA?: string[];
  columnB?: string[];
  answers?: Record<string, string[]>;
};

function normalizeAnswer(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function formatDuration(durationSec?: number) {
  return formatHmsFromSeconds(durationSec ?? 0);
}

function isTrueFalse(type: AnswerRow["questionType"]) {
  return type === "tf" || type === "true_false";
}

function isFillGap(type: AnswerRow["questionType"]) {
  return type === "fill" || type === "fill_gap";
}

function isShortAnswer(type: AnswerRow["questionType"]) {
  return type === "short" || type === "short_answer";
}

function isMatching(type: AnswerRow["questionType"]) {
  return type === "match" || type === "matching";
}

function formatReviewPrompt(answer: AnswerRow) {
  const prompt = fixMojibake(answer.questionPrompt ?? "Question prompt unavailable.");
  if (answer.questionType !== "cloze") {
    return prompt;
  }
  return prompt.replace(/{{\s*[a-zA-Z0-9_-]+\s*}}/g, "_____");
}

function getClozeBlankIds(answer: AnswerRow, meta?: QuestionMeta) {
  const source = answer.questionPassageSnapshot || meta?.passage || answer.questionPrompt || "";
  const ids: string[] = [];
  const seen = new Set<string>();
  const pattern = /{{\s*([a-zA-Z0-9_-]+)\s*}}/g;
  let match = pattern.exec(source);
  while (match) {
    const id = match[1];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
    match = pattern.exec(source);
  }
  return ids;
}

function getOrderedClozeEntries(answer: AnswerRow, acceptedMap: Record<string, string[]>, meta?: QuestionMeta) {
  const orderedIds = getClozeBlankIds(answer, meta);
  const seen = new Set(orderedIds);
  const fallbackIds = Object.keys(acceptedMap).filter((blankId) => !seen.has(blankId));
  return [...orderedIds, ...fallbackIds]
    .map((blankId) => [blankId, acceptedMap[blankId]] as const)
    .filter((entry): entry is readonly [string, string[]] => Array.isArray(entry[1]));
}

function parseJsonObject(value: string) {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export default function AttemptReviewPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { loading: profileLoading } = useProfile();
  const attemptId = String(params.attemptId || "");

  const [attempt, setAttempt] = useState<AttemptRow | null>(null);
  const [answers, setAnswers] = useState<AnswerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant?: "info" | "error" | "success" } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [questionMeta, setQuestionMeta] = useState<Record<string, QuestionMeta>>({});
  const [sharing, setSharing] = useState(false);

  const canFullReview = true;

  const parseNumberArray = (value: string) => {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) && parsed.every((item) => typeof item === "number") ? parsed : [];
    } catch {
      return [];
    }
  };

  const parsePairs = (value: string) => {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) &&
        parsed.every((item) => typeof item?.aIndex === "number" && typeof item?.bIndex === "number")
        ? (parsed as { aIndex: number; bIndex: number }[])
        : [];
    } catch {
      return [];
    }
  };

  const parseRowAnswers = (value: string) => {
    try {
      const parsed = JSON.parse(value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      const raw = parsed as Record<string, unknown>;
      const allowed = new Set(["i", "ii", "iii", "iv"]);
      const rows = {} as { A?: "i" | "ii" | "iii" | "iv"; B?: "i" | "ii" | "iii" | "iv"; C?: "i" | "ii" | "iii" | "iv"; D?: "i" | "ii" | "iii" | "iv" };
      const keys: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];
      keys.forEach((key) => {
        const valueForKey = raw[key];
        if (typeof valueForKey === "string" && allowed.has(valueForKey)) {
          rows[key] = valueForKey as "i" | "ii" | "iii" | "iv";
        }
      });
      return rows;
    } catch {
      return null;
    }
  };

  const formatRowAnswers = (value: { A?: string; B?: string; C?: string; D?: string } | null | undefined) => {
    if (!value) {
      return "-";
    }
    const entries = ["A", "B", "C", "D"]
      .map((row) => `${row}: ${value[row as "A" | "B" | "C" | "D"] ?? "-"}`);
    return entries.join(", ");
  };

  const parseScenarioAnswers = (value: string) => {
    try {
      const parsed = JSON.parse(value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      const raw = parsed as Record<string, unknown>;
      const rows = {} as { A?: number; B?: number; C?: number; D?: number };
      (["A", "B", "C", "D"] as const).forEach((row) => {
        const rowValue = raw[row];
        if (typeof rowValue === "number" && Number.isInteger(rowValue) && rowValue >= 0 && rowValue <= 3) {
          rows[row] = rowValue;
        }
      });
      return rows;
    } catch {
      return null;
    }
  };

  const formatScenarioAnswers = (value: { A?: number; B?: number; C?: number; D?: number } | null | undefined) => {
    if (!value) {
      return "-";
    }
    const entries = (["A", "B", "C", "D"] as const)
      .map((row) => `${row}: ${typeof value[row] === "number" ? `Option ${(value[row] ?? 0) + 1}` : "-"}`);
    return entries.join(", ");
  };

  const pickOptions = (answer: AnswerRow) =>
    answer.questionOptionsSnapshot && answer.questionOptionsSnapshot.length > 0
      ? answer.questionOptionsSnapshot
      : questionMeta[answer.questionId]?.options ?? [];

  const pickColumnA = (answer: AnswerRow) =>
    answer.questionColumnASnapshot && answer.questionColumnASnapshot.length > 0
      ? answer.questionColumnASnapshot
      : questionMeta[answer.questionId]?.columnA ?? [];

  const pickColumnB = (answer: AnswerRow) =>
    answer.questionColumnBSnapshot && answer.questionColumnBSnapshot.length > 0
      ? answer.questionColumnBSnapshot
      : questionMeta[answer.questionId]?.columnB ?? [];

  const pickScenarioRows = (answer: AnswerRow) =>
    answer.questionRowsSnapshot && answer.questionRowsSnapshot.length > 0
      ? answer.questionRowsSnapshot
      : questionMeta[answer.questionId]?.rows ?? [];

  useEffect(() => {
    if (!attemptId || !user) {
      return;
    }

    const load = async () => {
      const attemptRef = doc(db, "attempts", attemptId);
      const attemptSnap = await getDoc(attemptRef);
      if (!attemptSnap.exists()) {
        setError("Attempt not found.");
        setLoading(false);
        return;
      }
      const attemptData = attemptSnap.data() as AttemptRow;
      if (attemptData.userId !== user.uid) {
        setError("You do not have access to this attempt.");
        setLoading(false);
        return;
      }
      setAttempt(attemptData);

      const answersRef = collection(db, "attemptAnswers");
      const answersQuery = query(answersRef, where("attemptId", "==", attemptId));
      const answersSnap = await getDocs(answersQuery);
      const rows = answersSnap.docs.map((docSnap) => docSnap.data() as AnswerRow);
      setAnswers(rows);

      const ids = Array.from(new Set(rows.map((row) => row.questionId).filter(Boolean)));
      if (ids.length > 0) {
        const loaded = await Promise.all(
          ids.map(async (id) => {
            const qSnap = await getDoc(doc(db, "questions", id));
            if (!qSnap.exists()) {
              return null;
            }
            const data = qSnap.data() as {
              options?: string[];
              passage?: string;
              lecture?: { number?: number; title?: string };
              explanation?: string;
              difficulty?: string;
              priority?: string;
              rows?: {
                label: "A" | "B" | "C" | "D";
                stem: string;
                options: string[];
                correctIndex: number;
              }[];
              columnA?: string[];
              columnB?: string[];
              answers?: Record<string, string[]>;
            };
            return {
              id,
              meta: {
                options: data.options ?? [],
                passage: data.passage ?? "",
                lecture: data.lecture,
                explanation: data.explanation ?? "",
                difficulty: data.difficulty ?? "",
                priority: data.priority ?? "",
                rows: data.rows ?? [],
                columnA: data.columnA ?? [],
                columnB: data.columnB ?? [],
                answers: data.answers ?? {},
              },
            };
          })
        );
        const nextMeta: Record<string, QuestionMeta> = {};
        loaded.forEach((entry) => {
          if (entry) {
            nextMeta[entry.id] = entry.meta;
          }
        });
        setQuestionMeta(nextMeta);
      } else {
        setQuestionMeta({});
      }

      setLoading(false);
    };

    load().catch(() => {
      setError("Unable to load review.");
      setToast({ message: "Failed to load review. Please retry.", variant: "error" });
      setLoading(false);
    });
  }, [attemptId, user, reloadKey]);
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);


  const sortedAnswers = useMemo(() => {
    return [...answers].sort((a, b) => {
      const orderA = typeof a.questionOrder === "number" ? a.questionOrder : Number.MAX_SAFE_INTEGER;
      const orderB = typeof b.questionOrder === "number" ? b.questionOrder : Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return a.questionId.localeCompare(b.questionId);
    });
  }, [answers]);
  const visibleAnswers = useMemo(
    () => (canFullReview ? sortedAnswers : sortedAnswers.filter((answer) => !answer.isCorrect)),
    [canFullReview, sortedAnswers]
  );

  const formatIndices = (indices: number[], options: string[]) => {
    if (!indices.length) {
      return "-";
    }
    const fixed = options.map(fixMojibake);
    return indices
      .map((index) => fixed[index] ?? `Option ${index + 1}`)
      .join(", ");
  };

  const formatPairs = (
    pairs: { aIndex: number; bIndex: number }[],
    columnA: string[],
    columnB: string[]
  ) => {
    if (!pairs.length) {
      return "-";
    }
    const fixedA = columnA.map(fixMojibake);
    const fixedB = columnB.map(fixMojibake);
    return pairs
      .map(
        (pair) =>
          `${fixedA[pair.aIndex] ?? `A${pair.aIndex + 1}`} -> ${fixedB[pair.bIndex] ?? `B${pair.bIndex + 1}`}`
      )
      .join("; ");
  };

  const buildMatchingReviewRows = (answer: AnswerRow) => {
    const columnA = pickColumnA(answer).map(fixMojibake);
    const columnB = pickColumnB(answer).map(fixMojibake);
    const userPairs = parsePairs(answer.userAnswer);
    const correctPairs = Array.isArray(answer.correctAnswerSnapshot)
      ? (answer.correctAnswerSnapshot as { aIndex: number; bIndex: number }[]).filter(
          (item) => typeof item?.aIndex === "number" && typeof item?.bIndex === "number"
        )
      : [];
    const userMap = new Map(userPairs.map((pair) => [pair.aIndex, pair.bIndex]));
    const correctMap = new Map(correctPairs.map((pair) => [pair.aIndex, pair.bIndex]));
    const rowIndexes = Array.from(
      new Set([
        ...columnA.map((_, index) => index),
        ...userPairs.map((pair) => pair.aIndex),
        ...correctPairs.map((pair) => pair.aIndex),
      ])
    ).sort((a, b) => a - b);

    return rowIndexes.map((aIndex) => {
      const userIndex = userMap.get(aIndex);
      const correctIndex = correctMap.get(aIndex);
      return {
        aIndex,
        concept: columnA[aIndex] ?? `Item ${aIndex + 1}`,
        userText: typeof userIndex === "number" ? columnB[userIndex] ?? `Option ${userIndex + 1}` : "Not answered",
        correctText: typeof correctIndex === "number" ? columnB[correctIndex] ?? `Option ${correctIndex + 1}` : "-",
        isCorrect: typeof userIndex === "number" && typeof correctIndex === "number" && userIndex === correctIndex,
      };
    });
  };

  const formatUserAnswer = (answer: AnswerRow) => {
    const type = answer.questionType;
    if (type === "mcq_multi") {
      return formatIndices(parseNumberArray(answer.userAnswer), pickOptions(answer));
    }
    if (isMatching(type)) {
      return formatPairs(parsePairs(answer.userAnswer), pickColumnA(answer), pickColumnB(answer));
    }
    if (isTrueFalse(type)) {
      return answer.userAnswer === "true" ? "True" : answer.userAnswer === "false" ? "False" : answer.userAnswer || "-";
    }
    if (type === "row-mcq-4x4") {
      return formatRowAnswers(parseRowAnswers(answer.userAnswer));
    }
    if (type === "scenario-dropdown-4x4") {
      return formatScenarioAnswers(parseScenarioAnswers(answer.userAnswer));
    }
    if (type === "cloze") {
      const values = parseJsonObject(answer.userAnswer);
      const entries = Object.entries(values).map(([blankId, value]) => `${blankId}: ${String(value || "-")}`);
      return entries.length ? entries.join(", ") : "-";
    }
    return answer.userAnswer || "-";
  };

  const formatCorrect = (answer: AnswerRow) => {
    const type = answer.questionType;
    if (isTrueFalse(type)) {
      return answer.correctAnswerSnapshot === true ? "True" : "False";
    }
    if (isFillGap(type) || isShortAnswer(type)) {
      if (Array.isArray(answer.correctAnswerSnapshot)) {
        const unique = Array.from(
          new Map(
            answer.correctAnswerSnapshot.map((item) => [
              normalizeAnswer(String(item)),
              String(item).trim(),
            ])
          ).values()
        );
        return unique.join(", ");
      }
      return String(answer.correctAnswerSnapshot ?? "");
    }
    if (type === "mcq_multi") {
      const indices = Array.isArray(answer.correctAnswerSnapshot)
        ? (answer.correctAnswerSnapshot as number[]).filter((item) => typeof item === "number")
        : [];
      return formatIndices(indices, pickOptions(answer));
    }
    if (isMatching(type)) {
      const pairs = Array.isArray(answer.correctAnswerSnapshot)
        ? (answer.correctAnswerSnapshot as { aIndex: number; bIndex: number }[]).filter(
            (item) => typeof item?.aIndex === "number" && typeof item?.bIndex === "number"
          )
        : [];
      return formatPairs(pairs, pickColumnA(answer), pickColumnB(answer));
    }
    if (type === "row-mcq-4x4") {
      const value =
        answer.correctAnswerSnapshot &&
        typeof answer.correctAnswerSnapshot === "object" &&
        !Array.isArray(answer.correctAnswerSnapshot)
          ? (answer.correctAnswerSnapshot as { A?: string; B?: string; C?: string; D?: string })
          : null;
      return formatRowAnswers(value);
    }
    if (type === "scenario-dropdown-4x4") {
      const value =
        answer.correctAnswerSnapshot &&
        typeof answer.correctAnswerSnapshot === "object" &&
        !Array.isArray(answer.correctAnswerSnapshot)
          ? (answer.correctAnswerSnapshot as { A?: number; B?: number; C?: number; D?: number })
          : null;
      return formatScenarioAnswers(value);
    }
    if (type === "cloze") {
      const value =
        answer.correctAnswerSnapshot &&
        typeof answer.correctAnswerSnapshot === "object" &&
        !Array.isArray(answer.correctAnswerSnapshot)
          ? (answer.correctAnswerSnapshot as Record<string, string[]>)
          : questionMeta[answer.questionId]?.answers ?? {};
      const entries = getOrderedClozeEntries(answer, value, questionMeta[answer.questionId]).map(
        ([blankId, accepted]) => `${blankId}: ${accepted.join(" / ")}`
      );
      return entries.length ? entries.join(", ") : "-";
    }
    return String(answer.correctAnswerSnapshot ?? "");
  };

  const shareResult = async () => {
    if (!attempt || sharing) {
      return;
    }
    setSharing(true);
    try {
      const baseUrl = typeof window !== "undefined" ? window.location.origin : "https://prepeasier.com";
      const text =
        `🏁 PrepEasier Result\n` +
        `Course: ${attempt.courseId}\n` +
        `Score: ${attempt.correctCount}/${attempt.totalQuestions} (${attempt.scorePercent}%)\n` +
        `Practice here: ${baseUrl}`;

      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: "PrepEasier Result",
          text,
          url: baseUrl,
        });
      } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setToast({ message: "Result copied. Paste in WhatsApp/Telegram.", variant: "success" });
      } else {
        setToast({ message: "Sharing is not supported on this device.", variant: "error" });
      }
    } catch {
      setToast({ message: "Unable to share result right now.", variant: "error" });
    } finally {
      setSharing(false);
    }
  };

  if (profileLoading) {
    return (
      <ProtectedRoute>
        <OnboardingGate>
          <AppShell>
            <div className="space-y-3">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-24 w-full" />
            </div>
          </AppShell>
        </OnboardingGate>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-ink dark:text-white">
                Attempt Review
              </h1>
              {attempt ? (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {attempt.courseId} - {attempt.correctCount}/{attempt.totalQuestions} (
                  {attempt.scorePercent}%) - Duration: {formatDuration(attempt.durationSec)}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="text-sm font-semibold text-vault underline"
              onClick={() => router.push("/attempts")}
            >
              Back
            </button>
            <button
              type="button"
              className="text-sm font-semibold text-vault underline"
              onClick={shareResult}
              disabled={!attempt || sharing}
            >
              {sharing ? "Sharing..." : "Share result"}
            </button>
          </div>

          <div className="mt-6 space-y-3">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error} 
                <button
                  type="button"
                  className="ml-2 font-semibold text-vault underline"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    setReloadKey((prev) => prev + 1);
                  }}
                >
                  Retry
                </button>
              </div>
            ) : visibleAnswers.length === 0 ? (
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {canFullReview ? "No answers recorded for this attempt." : "Great run. No incorrect answers to review."}
              </div>
            ) : (
              <>
                {attempt ? (
                  <div className="rounded-xl border border-vault/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-slate-900/80 lg:hidden">
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Summary
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="pv-chip">{attempt.courseId}</span>
                      <span className="pv-chip">
                        {attempt.correctCount}/{attempt.totalQuestions} correct
                      </span>
                      <span className="pv-chip">{attempt.scorePercent}%</span>
                      <span className="pv-chip">{formatDuration(attempt.durationSec)}</span>
                    </div>
                  </div>
                ) : null}
                {visibleAnswers.map((answer, index) => {
                  const isScenario = answer.questionType === "scenario-dropdown-4x4";
                  const isCloze = answer.questionType === "cloze";
                  const isMatchQuestion = isMatching(answer.questionType);
                  const scenarioRows = isScenario ? pickScenarioRows(answer) : [];
                  const matchingRows = isMatchQuestion ? buildMatchingReviewRows(answer) : [];
                  const scenarioUser = isScenario ? parseScenarioAnswers(answer.userAnswer) : null;
                  const computedScenarioScore = isScenario && scenarioRows.length > 0
                    ? scenarioRows.reduce((sum, row) => {
                      const userIndex = scenarioUser?.[row.label];
                      const correctIndex =
                        answer.correctAnswerSnapshot &&
                        typeof answer.correctAnswerSnapshot === "object" &&
                        !Array.isArray(answer.correctAnswerSnapshot)
                          ? (answer.correctAnswerSnapshot as { A?: number; B?: number; C?: number; D?: number })[row.label]
                          : undefined;
                      return sum + (typeof userIndex === "number" && typeof correctIndex === "number" && userIndex === correctIndex ? 0.25 : 0);
                    }, 0)
                    : undefined;
                  const normalizedScenarioScore = typeof computedScenarioScore === "number"
                    ? Math.round(computedScenarioScore * 100) / 100
                    : undefined;
                  const questionScore = typeof answer.questionScore === "number"
                    ? answer.questionScore
                    : normalizedScenarioScore;
                  const scenarioCorrect =
                    isScenario &&
                    answer.correctAnswerSnapshot &&
                    typeof answer.correctAnswerSnapshot === "object" &&
                    !Array.isArray(answer.correctAnswerSnapshot)
                      ? (answer.correctAnswerSnapshot as { A?: number; B?: number; C?: number; D?: number })
                      : null;
                  const clozeUser = isCloze ? parseJsonObject(answer.userAnswer) : {};
                  const clozeCorrect =
                    isCloze &&
                    answer.correctAnswerSnapshot &&
                    typeof answer.correctAnswerSnapshot === "object" &&
                    !Array.isArray(answer.correctAnswerSnapshot)
                      ? (answer.correctAnswerSnapshot as Record<string, string[]>)
                      : questionMeta[answer.questionId]?.answers ?? {};
                  const lecture = answer.questionLectureSnapshot ?? questionMeta[answer.questionId]?.lecture;
                  const explanation = answer.questionExplanationSnapshot ?? questionMeta[answer.questionId]?.explanation ?? "";
                  return (
                    <div
                      key={`${answer.questionId}-${index}`}
                      className="pv-card-compact text-sm"
                    >
                      <div className="text-xs font-semibold uppercase text-slate-500">
                        Question {index + 1}
                      </div>
                      {lecture?.number || lecture?.title ? (
                        <div className="mt-2 text-xs font-semibold text-vault dark:text-vaultLight">
                          Lecture {lecture?.number ?? "-"}: {fixMojibake(lecture?.title ?? "Untitled")}
                        </div>
                      ) : null}
                      <div className="mt-2 text-sm text-ink dark:text-white">
                        {formatReviewPrompt(answer)}
                      </div>
                      {isScenario && scenarioRows.length > 0 ? (
                        <div className="mt-3 space-y-3">
                          {scenarioRows.map((row) => {
                            const userIndex = scenarioUser?.[row.label];
                            const correctIndex = scenarioCorrect?.[row.label];
                            const userText = typeof userIndex === "number" ? row.options[userIndex] ?? `Option ${userIndex + 1}` : "Not answered";
                            const correctText = typeof correctIndex === "number" ? row.options[correctIndex] ?? `Option ${correctIndex + 1}` : "-";
                            const rowCorrect = typeof userIndex === "number" && typeof correctIndex === "number" && userIndex === correctIndex;
                            return (
                              <div
                                key={`${answer.questionId}-${row.label}`}
                                className="rounded-lg border border-vault/10 bg-white p-3 dark:border-white/10 dark:bg-slate-900"
                              >
                                <div className="text-xs font-semibold uppercase text-slate-500">{row.label}</div>
                                <div className="mt-1 text-sm text-ink dark:text-white">{fixMojibake(row.stem)}</div>
                                <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                                  You chose: {fixMojibake(userText)}
                                </div>
                                <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                  Correct answer: {fixMojibake(correctText)}
                                </div>
                                <div className="mt-1 text-xs">
                                  <span className={rowCorrect ? "text-emerald-500" : "text-red-500"}>
                                    {rowCorrect ? "Correct (+0.25)" : "Incorrect (+0.00)"}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : isMatchQuestion && matchingRows.length > 0 ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-vault/10 bg-white dark:border-white/10 dark:bg-slate-900">
                          <div className="grid gap-3 border-b border-vault/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-white/10 sm:grid-cols-[1fr_1fr_1fr_92px]">
                            <div>Concept</div>
                            <div>Your match</div>
                            <div>Correct match</div>
                            <div className="sm:text-right">Result</div>
                          </div>
                          <div className="divide-y divide-vault/10 dark:divide-white/10">
                            {matchingRows.map((row) => (
                              <div
                                key={`${answer.questionId}-match-${row.aIndex}`}
                                className="grid gap-2 px-3 py-3 text-sm sm:grid-cols-[1fr_1fr_1fr_92px] sm:items-start"
                              >
                                <div>
                                  <div className="text-[11px] font-semibold uppercase text-slate-500 sm:hidden">Concept</div>
                                  <div className="font-semibold text-ink dark:text-white">{row.concept}</div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold uppercase text-slate-500 sm:hidden">Your match</div>
                                  <div className={row.isCorrect ? "text-slate-600 dark:text-slate-300" : "text-red-600 dark:text-red-300"}>
                                    {row.userText}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold uppercase text-slate-500 sm:hidden">Correct match</div>
                                  <div className="text-slate-600 dark:text-slate-300">{row.correctText}</div>
                                </div>
                                <div className="sm:text-right">
                                  <span className={[
                                    "inline-flex rounded-full px-2 py-1 text-[11px] font-semibold",
                                    row.isCorrect
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                                      : "bg-red-500/10 text-red-600 dark:text-red-300",
                                  ].join(" ")}>
                                    {row.isCorrect ? "Correct" : "Wrong"}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : isCloze ? (
                        <div className="mt-3 space-y-2">
                          {getOrderedClozeEntries(answer, clozeCorrect, questionMeta[answer.questionId]).map(([blankId, accepted], blankIndex) => {
                            const userText = String(clozeUser[blankId] ?? "");
                            const rowCorrect = accepted.map(normalizeAnswer).includes(normalizeAnswer(userText));
                            return (
                              <div
                                key={`${answer.questionId}-${blankId}`}
                                className="rounded-lg border border-vault/10 bg-white p-3 dark:border-white/10 dark:bg-slate-900"
                              >
                                <div className="text-xs font-semibold uppercase text-slate-500">Blank {blankIndex + 1}</div>
                                <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                                  You wrote: {userText || "Not answered"}
                                </div>
                                <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                  Accepted: {accepted.join(" / ")}
                                </div>
                                <div className="mt-1 text-xs">
                                  <span className={rowCorrect ? "text-emerald-500" : "text-red-500"}>
                                    {rowCorrect ? "_____ correct" : "_____ incorrect"}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <>
                          <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                            You chose: {formatUserAnswer(answer)}
                          </div>
                          <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                            Correct answer: {formatCorrect(answer)}
                          </div>
                        </>
                      )}
                      <div className="mt-1 text-xs">
                        {typeof questionScore === "number" ? (
                          <span
                            className={
                              questionScore >= 1
                                ? "text-emerald-500"
                                : questionScore > 0
                                  ? "text-amber-500"
                                  : "text-red-500"
                            }
                          >
                            {questionScore >= 1
                              ? "Correct (1/1)"
                              : questionScore > 0
                                ? `Partial (${questionScore.toFixed(2)}/1)`
                                : "Incorrect (0/1)"}
                          </span>
                        ) : (
                          <span className={answer.isCorrect ? "text-emerald-500" : "text-red-500"}>
                            {answer.isCorrect ? "Correct" : "Incorrect"}
                          </span>
                        )}
                      </div>
                      {explanation ? (
                        <div className="mt-3 rounded-lg border border-vault/10 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:border-white/10 dark:bg-white/[0.035] dark:text-slate-300">
                          {fixMojibake(explanation)}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </>
            )}
          </div>
          {toast ? (
            <div className="fixed right-4 top-20 z-50 w-[90%] max-w-sm">
              <Toast
                message={toast.message}
                variant={toast.variant}
                onDismiss={() => setToast(null)}
              />
            </div>
          ) : null}
        </AppShell>
      </OnboardingGate>
    </ProtectedRoute>
  );
}
