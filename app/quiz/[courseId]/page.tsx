"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  addDoc,
  collection,
  serverTimestamp,
  writeBatch,
  doc,
} from "firebase/firestore";

import AppShell from "@/components/AppShell";
import OnboardingGate from "@/components/OnboardingGate";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/firebase";
import { SUPPORTED_COURSES } from "@/lib/courses";
import { fixMojibake } from "@/lib/text";
import { useAuth } from "@/context/AuthContext";
import Toast from "@/components/Toast";
import { formatHmsFromSeconds } from "@/lib/time";

type Question = {
  id: string;
  courseId: string;
  type:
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
  difficulty?: "easy" | "medium" | "hard";
  priority?: "normal" | "high";
  prompt: string;
  question?: string;
  passage?: string;
  lecture?: { number?: number; title?: string };
  rows?: {
    label: "A" | "B" | "C" | "D";
    stem: string;
    options: string[];
    correctIndex: number;
  }[];
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  correctIndexes?: number[];
  correctOption?: string;
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  answers?: string[] | Record<string, string[]>;
  columnA?: string[];
  columnB?: string[];
  leftItems?: string[];
  rightItems?: string[];
  correctMatches?: { aIndex: number; bIndex: number }[];
  correctRowAnswers?: { A?: "i" | "ii" | "iii" | "iv"; B?: "i" | "ii" | "iii" | "iv"; C?: "i" | "ii" | "iii" | "iv"; D?: "i" | "ii" | "iii" | "iv" };
  answer?: number | string | boolean;
  explanation?: string;
};

type AnswerState = {
  single?: string;
  selectedIndex?: number;
  selectedIndices?: number[];
  matchPairs?: { aIndex: number; bIndex: number }[];
  rowAnswers?: { A?: "i" | "ii" | "iii" | "iv"; B?: "i" | "ii" | "iii" | "iv"; C?: "i" | "ii" | "iii" | "iv"; D?: "i" | "ii" | "iii" | "iv" };
  scenarioAnswers?: { A?: number; B?: number; C?: number; D?: number };
  clozeAnswers?: Record<string, string>;
};

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[?'`]/g, "'")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function parseNumericalTarget(answer: number | string | undefined) {
  if (typeof answer === "number") {
    return { mode: "number" as const, value: answer };
  }
  if (typeof answer === "string") {
    const trimmed = answer.trim();
    if (!trimmed) {
      return null;
    }
    const asNumber = Number(trimmed);
    if (!Number.isNaN(asNumber)) {
      return { mode: "number" as const, value: asNumber, raw: trimmed };
    }
    return { mode: "string" as const, value: trimmed };
  }
  return null;
}

function shuffleArray<T>(items: T[]) {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function shuffleOptionsWithCorrectIndex(options: string[], correctIndex: number | undefined) {
  if (!options.length || typeof correctIndex !== "number" || correctIndex < 0 || correctIndex >= options.length) {
    return { options: shuffleArray(options), correctIndex };
  }
  const tagged = options.map((option, index) => ({ option, isCorrect: index === correctIndex }));
  const shuffled = shuffleArray(tagged);
  return {
    options: shuffled.map((item) => item.option),
    correctIndex: shuffled.findIndex((item) => item.isCorrect),
  };
}

function shuffleOptionsWithCorrectIndices(options: string[], correctIndices: number[] | undefined) {
  const correctSet = new Set(correctIndices ?? []);
  const tagged = options.map((option, index) => ({ option, isCorrect: correctSet.has(index) }));
  const shuffled = shuffleArray(tagged);
  return {
    options: shuffled.map((item) => item.option),
    correctIndices: shuffled
      .map((item, index) => (item.isCorrect ? index : -1))
      .filter((index) => index >= 0),
  };
}

function pickRandom<T>(items: T[], count: number): T[] {
  if (count <= 0 || items.length === 0) {
    return [];
  }
  return shuffleArray(items).slice(0, Math.min(count, items.length));
}

function isMcqSingle(type: Question["type"]) {
  return type === "mcq" || type === "mcq_single";
}

function isTrueFalse(type: Question["type"]) {
  return type === "tf" || type === "true_false";
}

function isFillGap(type: Question["type"]) {
  return type === "fill" || type === "fill_gap";
}

function isShortAnswer(type: Question["type"]) {
  return type === "short" || type === "short_answer";
}

function isMatching(type: Question["type"]) {
  return type === "match" || type === "matching";
}

function getClozeBlankIds(question: Question) {
  const source = question.passage ?? question.prompt;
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

function getClozeAcceptedAnswers(question: Question) {
  return question.answers && !Array.isArray(question.answers) ? question.answers : {};
}

function formatQuestionPrompt(question: Question) {
  const prompt = fixMojibake(question.prompt);
  if (question.type !== "cloze") {
    return prompt;
  }
  return prompt.replace(/{{\s*[a-zA-Z0-9_-]+\s*}}/g, "_____");
}

function normalizeQuestion(docId: string, data: Omit<Question, "id">): Question {
  const prompt = data.prompt ?? data.question ?? data.passage ?? "";
  const acceptedAnswers = data.acceptedAnswers ?? (Array.isArray(data.answers) ? data.answers : undefined);
  const answer = data.answer;
  const correctBoolean =
    typeof data.correctBoolean === "boolean"
      ? data.correctBoolean
      : typeof answer === "boolean"
        ? answer
        : undefined;

  return {
    ...data,
    id: docId,
    prompt,
    correctIndices: data.correctIndices ?? data.correctIndexes,
    correctBoolean,
    acceptedAnswers,
    columnA: data.columnA ?? data.leftItems,
    columnB: data.columnB ?? data.rightItems,
  };
}

const rowLabels: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];
const rowOptionLabels: Array<"i" | "ii" | "iii" | "iv"> = ["i", "ii", "iii", "iv"];
const optionLabels = ["a", "b", "c", "d"];

export default function QuizPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const courseId = String(params.courseId || "");
  const supported = SUPPORTED_COURSES.some((course) => course.id === courseId);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [gateError, setGateError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [started, setStarted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(10 * 60);
  const [selectedCount, setSelectedCount] = useState(30);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    correctCount: number;
    scorePercent: number;
    finishedAt: Date;
    attemptId: string;
  } | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; variant?: "info" | "error" | "success" } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [restoredFromStorage, setRestoredFromStorage] = useState(false);
  const [restoreChecked, setRestoreChecked] = useState(false);

  const questionOptions = useMemo(
    () => [
      { count: 15, minutes: 10 },
      { count: 30, minutes: 20 },
      { count: 60, minutes: 40 },
      { count: 70, minutes: 45 },
    ],
    []
  );

  const selectedOption =
    questionOptions.find((option) => option.count === selectedCount) ?? questionOptions[questionOptions.length - 1];
  const selectableOptions = questionOptions;
  const timeLimitSeconds = selectedOption.minutes * 60;
  const storageKey = useMemo(() => `prepeasier:quiz:${courseId}:${user?.uid ?? "guest"}`, [courseId, user?.uid]);

  useEffect(() => {
    if (selectableOptions.length === 0) {
      return;
    }
    const exists = selectableOptions.some((option) => option.count === selectedCount);
    if (!exists) {
      setSelectedCount(selectableOptions[0].count);
    }
  }, [selectableOptions, selectedCount]);

  useEffect(() => {
    if (typeof window === "undefined" || !courseId || !user) {
      return;
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      setRestoredFromStorage(false);
      setRestoreChecked(true);
      return;
    }
    try {
      const saved = JSON.parse(raw) as {
        courseId: string;
        uid?: string;
        selectedCount?: number;
        questions?: Question[];
        answers?: Record<string, AnswerState>;
        flagged?: Record<string, boolean>;
        currentIndex?: number;
        startedAt?: number;
        endAt?: number;
      };

      if (saved.courseId !== courseId || saved.uid !== user.uid || !saved.questions?.length || !saved.endAt) {
        setRestoredFromStorage(false);
        setRestoreChecked(true);
        return;
      }

      const remaining = Math.max(0, Math.round((saved.endAt - Date.now()) / 1000));
      if (remaining <= 0) {
        setSelectedCount(saved.selectedCount ?? 30);
        setQuestions(saved.questions);
        setAnswers(saved.answers ?? {});
        setFlagged(saved.flagged ?? {});
        setCurrentIndex(saved.currentIndex ?? 0);
        setStarted(true);
        setStartTime(saved.startedAt ?? Date.now());
        setSecondsLeft(0);
        setGateError(null);
        setLoading(false);
        setRestoredFromStorage(true);
        setRestoreChecked(true);
        setToast({ message: "Previous quiz session expired. Submitting attempt now...", variant: "info" });
        return;
      }

      setSelectedCount(saved.selectedCount ?? 30);
      setQuestions(saved.questions);
      setAnswers(saved.answers ?? {});
      setFlagged(saved.flagged ?? {});
      setCurrentIndex(saved.currentIndex ?? 0);
      setStarted(true);
      setStartTime(saved.startedAt ?? Date.now());
      setSecondsLeft(remaining);
      setGateError(null);
      setLoading(false);
      setRestoredFromStorage(true);
      setRestoreChecked(true);
    } catch {
      setRestoredFromStorage(false);
      setRestoreChecked(true);
    }
  }, [courseId, storageKey, user]);

  useEffect(() => {
    if (!supported) {
      setGateError("Unsupported course.");
      setLoading(false);
      return;
    }
    if (!user) {
      return;
    }
    if (!restoreChecked) {
      return;
    }
    if (restoredFromStorage) {
      setLoading(false);
      return;
    }

    const run = async () => {
      setLoading(true);
      setGateError(null);

      const token = await user.getIdToken();
      const response = await fetch(`/api/questions/${encodeURIComponent(courseId)}?count=${selectedCount}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Unable to load quiz.");
      }

      const body = (await response.json()) as { questions?: Question[] };
      const loaded = (body.questions ?? []).map((question) =>
        normalizeQuestion(question.id, question as Omit<Question, "id">)
      );

      const prepared = [...loaded]
        .map((question) => {
          if (isMcqSingle(question.type)) {
            const originalOptions = question.options ?? [];
            const result = shuffleOptionsWithCorrectIndex(originalOptions, question.correctIndex);
            return {
              ...question,
              options: result.options,
              correctIndex: result.correctIndex,
              correctOption: result.options[result.correctIndex ?? -1] ?? question.correctOption ?? "",
            };
          }
          if (question.type === "mcq_multi") {
            const originalOptions = question.options ?? [];
            const result = shuffleOptionsWithCorrectIndices(originalOptions, question.correctIndices ?? question.correctIndexes ?? []);
            return {
              ...question,
              options: result.options,
              correctIndices: result.correctIndices,
            };
          }
          if (question.type === "scenario-dropdown-4x4") {
            const shuffledRows = (question.rows ?? []).map((row) => {
              const shuffledRow = shuffleOptionsWithCorrectIndex(row.options ?? [], row.correctIndex);
              return {
                ...row,
                options: shuffledRow.options,
                correctIndex: shuffledRow.correctIndex ?? row.correctIndex,
              };
            });
            return {
              ...question,
              rows: shuffledRows,
            };
          }
          return question;
        })
        .sort(() => Math.random() - 0.5);

      const picked = pickRandom(prepared, selectedCount);
      if (picked.length === 0) {
        setGateError("No questions available for this course yet.");
        setLoading(false);
        return;
      }
      setQuestions(picked);
      setLoading(false);
    };

    run().catch(() => {
      setGateError("Unable to load quiz.");
      setToast({ message: "Failed to load the quiz. Please try again.", variant: "error" });
      setLoading(false);
    });
  }, [
    courseId,
    supported,
    user,
    selectedCount,
    reloadKey,
    restoredFromStorage,
    restoreChecked,
  ]);
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);


  useEffect(() => {
    if (!started || result || gateError) {
      return;
    }

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(prev - 1, 0));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [started, result, gateError]);

  useEffect(() => {
    if (!started || result || submitting) {
      return;
    }
    if (secondsLeft <= 0) {
      void submitQuiz(true);
    }
  }, [secondsLeft, started, result, submitting]);

  const currentQuestion = questions[currentIndex];

  const progress = useMemo(() => {
    if (!questions.length) {
      return 0;
    }
    return Math.min(currentIndex + 1, questions.length);
  }, [questions.length, currentIndex]);

  const getMatchPairs = (question: Question, answer: AnswerState | undefined) => {
    const aCount = question.columnA?.length ?? 0;
    const base = Array.from({ length: aCount }, (_, aIndex) => ({ aIndex, bIndex: -1 }));
    const incoming = answer?.matchPairs ?? [];
    return base.map((row) => incoming.find((pair) => pair.aIndex === row.aIndex) ?? row);
  };

  const isQuestionAnswered = (question: Question) => {
    const answer = answers[question.id];
    if (!answer) {
      return false;
    }
    if (question.type === "mcq_multi") {
      return (answer.selectedIndices?.length ?? 0) > 0;
    }
    if (isMatching(question.type)) {
      const pairs = getMatchPairs(question, answer);
      return pairs.some((pair) => pair.bIndex >= 0);
    }
    if (question.type === "row-mcq-4x4") {
      const rows = answer.rowAnswers;
      return Boolean(rows?.A || rows?.B || rows?.C || rows?.D);
    }
    if (question.type === "scenario-dropdown-4x4") {
      const rows = answer.scenarioAnswers;
      return [rows?.A, rows?.B, rows?.C, rows?.D].every((value) => typeof value === "number");
    }
    if (question.type === "cloze") {
      const blankIds = getClozeBlankIds(question);
      return blankIds.length > 0 && blankIds.every((blankId) => Boolean(answer.clozeAnswers?.[blankId]?.trim()));
    }
    return Boolean(answer.single?.trim());
  };

  const answeredCount = useMemo(() => {
    return questions.filter((question) => isQuestionAnswered(question)).length;
  }, [answers, questions]);

  const progressPercent = useMemo(() => {
    if (!questions.length) {
      return 0;
    }
    return Math.round((answeredCount / questions.length) * 100);
  }, [answeredCount, questions.length]);

  const timeLabel = useMemo(() => {
    return formatHmsFromSeconds(secondsLeft);
  }, [secondsLeft]);

  const unansweredCount = useMemo(() => {
    return questions.length - answeredCount;
  }, [questions.length, answeredCount]);

  const setSingleAnswer = (questionId: string, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        single: value,
      },
    }));
  };

  const toggleMultiAnswer = (questionId: string, optionIndex: number) => {
    setAnswers((prev) => {
      const current = prev[questionId]?.selectedIndices ?? [];
      const exists = current.includes(optionIndex);
      const next = exists
        ? current.filter((index) => index !== optionIndex)
        : [...current, optionIndex];
      return {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          selectedIndices: next,
        },
      };
    });
  };

  const setMatchAnswer = (question: Question, aIndex: number, bIndex: number) => {
    setAnswers((prev) => {
      const rows = getMatchPairs(question, prev[question.id]);
      const next = rows.map((row) => (row.aIndex === aIndex ? { ...row, bIndex } : row));
      return {
        ...prev,
        [question.id]: {
          ...prev[question.id],
          matchPairs: next,
        },
      };
    });
  };

  const setRowAnswer = (questionId: string, row: "A" | "B" | "C" | "D", value: "i" | "ii" | "iii" | "iv") => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        rowAnswers: {
          ...(prev[questionId]?.rowAnswers ?? {}),
          [row]: value,
        },
      },
    }));
  };

  const setScenarioAnswer = (questionId: string, row: "A" | "B" | "C" | "D", selectedIndex: number) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        scenarioAnswers: {
          ...(prev[questionId]?.scenarioAnswers ?? {}),
          [row]: selectedIndex,
        },
      },
    }));
  };

  const setClozeAnswer = (questionId: string, blankId: string, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        clozeAnswers: {
          ...(prev[questionId]?.clozeAnswers ?? {}),
          [blankId]: value,
        },
      },
    }));
  };

  const toggleFlag = (questionId: string) => {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const evaluateQuestion = (question: Question, answer: AnswerState | undefined): boolean => {
    if (isMcqSingle(question.type)) {
      const answerValue = answer?.single ?? "";
      if (question.correctOption) {
        return question.correctOption === answerValue;
      }
      const correct = question.correctIndex ?? -1;
      return question.options?.[correct] === answerValue;
    }
    if (question.type === "mcq_multi") {
      const selected = [...(answer?.selectedIndices ?? [])].sort((a, b) => a - b);
      const correct = [...(question.correctIndices ?? [])].sort((a, b) => a - b);
      return selected.length === correct.length && selected.every((value, index) => value === correct[index]);
    }
    if (isTrueFalse(question.type)) {
      const answerValue = answer?.single ?? "";
      return String(question.correctBoolean) === answerValue;
    }
    if (isFillGap(question.type) || isShortAnswer(question.type)) {
      const answerValue = answer?.single ?? "";
      const normalized = normalize(answerValue);
      const accepted = (question.acceptedAnswers ?? []).map(normalize);
      return accepted.includes(normalized);
    }
    if (question.type === "numerical") {
      const answerValue = (answer?.single ?? "").trim();
      if (!answerValue) {
        return false;
      }
      const target = parseNumericalTarget(
        typeof question.answer === "number" || typeof question.answer === "string" ? question.answer : undefined
      );
      if (!target) {
        return false;
      }
      if (target.mode === "string") {
        return answerValue === target.value;
      }
      const numericAnswer = Number(answerValue);
      if (Number.isNaN(numericAnswer)) {
        return false;
      }
      if (Number.isInteger(target.value)) {
        return numericAnswer === target.value;
      }
      return Math.abs(numericAnswer - target.value) <= 0.01;
    }
    if (isMatching(question.type)) {
      const selected = [...getMatchPairs(question, answer)]
        .filter((pair) => pair.bIndex >= 0)
        .sort((a, b) => a.aIndex - b.aIndex);
      const correct = [...(question.correctMatches ?? [])].sort((a, b) => a.aIndex - b.aIndex);
      return selected.length === correct.length &&
        selected.every((pair, index) => pair.aIndex === correct[index].aIndex && pair.bIndex === correct[index].bIndex);
    }
    if (question.type === "row-mcq-4x4") {
      const selected = answer?.rowAnswers ?? {};
      const correct = question.correctRowAnswers;
      if (!correct) {
        return false;
      }
      return rowLabels.every((row) => selected[row] === correct[row]);
    }
    if (question.type === "scenario-dropdown-4x4") {
      const rows = question.rows ?? [];
      if (rows.length !== 4) {
        return false;
      }
      const selected = answer?.scenarioAnswers ?? {};
      return rows.every((row) => selected[row.label] === row.correctIndex);
    }
    if (question.type === "cloze") {
      return calculateQuestionScore(question, answer) === 1;
    }
    return false;
  };

  const calculateQuestionScore = (question: Question, answer: AnswerState | undefined): number => {
    if (isMatching(question.type)) {
      const correct = question.correctMatches ?? [];
      if (correct.length === 0) {
        return 0;
      }
      const selected = getMatchPairs(question, answer);
      const matched = correct.filter((correctPair) =>
        selected.some((pair) => pair.aIndex === correctPair.aIndex && pair.bIndex === correctPair.bIndex)
      ).length;
      return Math.round((matched / correct.length) * 100) / 100;
    }
    if (question.type === "scenario-dropdown-4x4") {
      const rows = question.rows ?? [];
      if (rows.length !== 4) {
        return 0;
      }
      const selected = answer?.scenarioAnswers ?? {};
      const matched = rows.filter((row) => selected[row.label] === row.correctIndex).length;
      return Math.round((matched * 0.25) * 100) / 100;
    }
    if (question.type === "cloze") {
      const blankIds = getClozeBlankIds(question);
      const acceptedMap = getClozeAcceptedAnswers(question);
      if (blankIds.length === 0) {
        return 0;
      }
      const matched = blankIds.filter((blankId) => {
        const userValue = normalize(answer?.clozeAnswers?.[blankId] ?? "");
        const accepted = (acceptedMap[blankId] ?? []).map(normalize);
        return userValue.length > 0 && accepted.includes(userValue);
      }).length;
      return Math.round((matched / blankIds.length) * 100) / 100;
    }
    return evaluateQuestion(question, answer) ? 1 : 0;
  };

  const LEAVE_REVIEW = "__review__";

  const submitQuiz = async (forceSubmit = false, redirectTo?: string) => {
    if (!user) {
      return;
    }
    if (!forceSubmit && unansweredCount > 0) {
      setConfirmSubmit(true);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    try {

    let correctCount = 0;
    const answersPayload = questions.map((question, index) => {
      const answerState = answers[question.id];
      const isCorrect = evaluateQuestion(question, answerState);
      const questionScore = calculateQuestionScore(question, answerState);
      correctCount += questionScore;

      const userAnswer =
        question.type === "mcq_multi"
          ? JSON.stringify(answerState?.selectedIndices ?? [])
          : isMatching(question.type)
            ? JSON.stringify(answerState?.matchPairs ?? [])
            : question.type === "row-mcq-4x4"
              ? JSON.stringify(answerState?.rowAnswers ?? {})
            : question.type === "scenario-dropdown-4x4"
              ? JSON.stringify(answerState?.scenarioAnswers ?? {})
            : question.type === "cloze"
              ? JSON.stringify(answerState?.clozeAnswers ?? {})
            : answerState?.single ?? "";

      const correctAnswerSnapshot =
        isMcqSingle(question.type)
          ? question.correctOption ?? question.options?.[question.correctIndex ?? 0] ?? ""
          : question.type === "mcq_multi"
            ? question.correctIndices ?? []
            : isFillGap(question.type) || isShortAnswer(question.type)
            ? question.acceptedAnswers ?? []
              : question.type === "numerical"
              ? typeof question.answer === "boolean" ? "" : question.answer ?? ""
              : isMatching(question.type)
                ? question.correctMatches ?? []
                : question.type === "row-mcq-4x4"
                  ? question.correctRowAnswers ?? {}
                : question.type === "scenario-dropdown-4x4"
                  ? Object.fromEntries((question.rows ?? []).map((row) => [row.label, row.correctIndex]))
                : question.type === "cloze"
                  ? getClozeAcceptedAnswers(question)
                : question.correctBoolean ?? false;

      return {
        questionOrder: index + 1,
        questionId: question.id,
        questionPrompt: question.prompt,
        questionType: question.type,
        questionOptionsSnapshot: question.options ?? [],
        questionRowsSnapshot: question.rows ?? [],
        questionColumnASnapshot: question.columnA ?? [],
        questionColumnBSnapshot: question.columnB ?? [],
        questionPassageSnapshot: question.passage ?? "",
        questionLectureSnapshot: question.lecture ?? null,
        questionExplanationSnapshot: question.explanation ?? "",
        questionDifficultySnapshot: question.difficulty ?? "",
        questionPrioritySnapshot: question.priority ?? "",
        userAnswer,
        questionScore,
        isCorrect,
        correctAnswerSnapshot,
      };
    });

    const totalScore = Math.round(correctCount * 100) / 100;
    const scorePercent = Math.round((totalScore / questions.length) * 100);
    const attemptRef = await addDoc(collection(db, "attempts"), {
      userId: user.uid,
      courseId,
      totalQuestions: questions.length,
      correctCount: totalScore,
      scorePercent,
      startedAt: serverTimestamp(),
      finishedAt: serverTimestamp(),
      durationSec: Math.max(1, Math.round((Date.now() - (startTime ?? Date.now())) / 1000)),
      timeLimitSec: timeLimitSeconds,
      createdAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    const answersRef = collection(db, "attemptAnswers");
    answersPayload.forEach((payload) => {
      const ref = doc(answersRef);
      batch.set(ref, {
        attemptId: attemptRef.id,
        ...payload,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();

    setResult({
      correctCount: totalScore,
      scorePercent,
      finishedAt: new Date(),
      attemptId: attemptRef.id,
    });
    setSubmitting(false);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
    if (redirectTo == LEAVE_REVIEW) {
      router.push(`/attempts/${attemptRef.id}`);
    } else if (redirectTo) {
      router.push(redirectTo);
    }
    } catch (err) {
      console.error("Quiz submit error:", err);
      setSubmitError("Failed to submit quiz. Please try again.");
      setToast({ message: "Submission failed. Retry when ready.", variant: "error" });
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!started || result) {
      return;
    }

    const saveProgress = () => {
      if (typeof window === "undefined") {
        return;
      }
      const startedAt = startTime ?? Date.now();
      const endAt = startedAt + timeLimitSeconds * 1000;
      const payload = {
        courseId,
        uid: user?.uid ?? "",
        selectedCount,
        questions,
        answers,
        flagged,
        currentIndex,
        startedAt,
        endAt,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    };

    saveProgress();
    const interval = window.setInterval(saveProgress, 10000);

    const handleBeforeUnload = () => {
      saveProgress();
    };

    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      const link = target.closest("a") as HTMLAnchorElement | null;
      if (!link) {
        return;
      }
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http") || href === pathname) {
        return;
      }
      saveProgress();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [
    started,
    result,
    answers,
    flagged,
    currentIndex,
    questions,
    courseId,
    selectedCount,
    startTime,
    storageKey,
    timeLimitSeconds,
    pathname,
    user?.uid,
  ]);

  if (!supported) {
    return (
      <ProtectedRoute>
        <OnboardingGate>
          <AppShell>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Unsupported course.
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

  return (
    <ProtectedRoute>
      <OnboardingGate>
        <AppShell>
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : gateError ? (
            <div className="space-y-3">
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {gateError}{" "}
                <button
                  type="button"
                  className="ml-3 text-xs font-semibold text-vault underline"
                  onClick={() => {
                    setLoading(true);
                    setGateError(null);
                    setQuestions([]);
                    setCurrentIndex(0);
                    setAnswers({});
                    setFlagged({});
                    setStarted(false);
                    setResult(null);
                    setReloadKey((prev) => prev + 1);
                  }}
                >
                  Retry
                </button>
              </div>
            </div>
          ) : result ? (
            <div className="pv-reveal pv-delay-1">
              <h1 className="text-2xl font-semibold text-ink dark:text-white">
                Results for {courseId}
              </h1>
              <div className="mt-4 rounded-xl border border-vault/10 bg-white p-4 dark:border-white/10 dark:bg-slate-900/80">
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  Score
                </div>
                <div className="mt-2 text-3xl font-semibold text-vault dark:text-vaultLight">
                  {result.correctCount}/{questions.length} ({result.scorePercent}%)
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={() => router.push(`/attempts/${result.attemptId}`)}>
                  Review answers
                </Button>
              </div>
            </div>
          ) : (

            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-semibold text-ink dark:text-white">
                    {courseId} Practice
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Answer all questions to see your score.
                  </p>
                </div>
                <div className="text-right text-sm font-semibold text-slate-600 dark:text-slate-300">
                  <div>
                    {answeredCount}/{questions.length} answered
                  </div>
                  {started ? (
                    <div
                      className={
                        secondsLeft <= 10
                          ? "text-red-600 pv-timer-pulse"
                          : "text-slate-600 dark:text-slate-300"
                      }
                    >
                      {timeLabel}
                    </div>
                  ) : null}
                </div>
              </div>

              {!started ? (
                <div className="mt-6 rounded-2xl border border-vault/10 bg-white p-6 text-sm text-slate-600 pv-reveal pv-delay-1 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-300">
                  <div className="text-base font-semibold text-ink dark:text-white">
                    Ready to start?
                  </div>
                  <p className="mt-2">
                    You will have {selectedOption.minutes} {selectedOption.minutes === 1 ? "min" : "mins"} to finish{" "}
                    {selectedOption.count} questions. The quiz
                    will auto-submit when time is up.
                  </p>
                  <div className="mt-4 grid gap-3 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-1">
                    <div className="rounded-lg border border-vault/10 bg-white p-3 dark:border-white/10 dark:bg-slate-900/80">
                      <div className="text-xs font-semibold uppercase text-slate-500">
                        Choose question set
                      </div>
                      <select
                        className="mt-2 w-full rounded-md border border-vault/10 bg-white px-3 py-2 text-sm text-ink dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        value={selectedCount}
                        onChange={(event) => setSelectedCount(Number(event.target.value))}
                      >
                        {selectableOptions.map((option) => (
                          <option key={option.count} value={option.count}>
                            {option.count} questions - {option.minutes} {option.minutes === 1 ? "min" : "mins"}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Button
                    className="mt-4"
                    onClick={() => {
                      setStarted(true);
                      setStartTime(Date.now());
                      setSecondsLeft(timeLimitSeconds);
                    }}
                  >
                    Start Quiz
                  </Button>
                </div>
              ) : currentQuestion ? (
                <div className="mt-4 space-y-4 lg:mt-6">
                  <div className="sticky top-0 z-30 hidden rounded-2xl border border-vault/10 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/90 lg:block">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase text-slate-500">
                          Progress
                        </div>
                        <div className="mt-2 text-sm font-semibold text-ink dark:text-white">
                          {answeredCount}/{questions.length} answered
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-semibold uppercase text-slate-500">
                          Time left
                        </div>
                        <div
                          className={[
                            "mt-2 text-base font-semibold",
                            secondsLeft <= 10 ? "text-red-500 pv-timer-pulse" : "text-ink dark:text-white",
                          ].join(" ")}
                        >
                          {timeLabel}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pv-progress-bar">
                      <div
                        className="pv-progress-fill"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="pv-chip">Question {progress} / {questions.length}</span>
                      <span className="pv-chip">
                        {Object.values(flagged).filter(Boolean).length} flagged
                      </span>
                    </div>
                    <div className="mt-3 pv-timer-bar">
                      <div
                        className={[
                          "pv-timer-fill",
                          secondsLeft <= 10 ? "bg-red-500" : "",
                        ].join(" ")}
                        style={{ width: `${Math.max(0, (secondsLeft / timeLimitSeconds) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
                    <aside className="hidden rounded-2xl border border-vault/10 bg-white p-4 dark:border-white/10 dark:bg-slate-900/80 lg:block">
                      <div className="text-xs font-semibold uppercase text-slate-500">
                        Questions
                      </div>
                      <div className="mt-3 grid grid-cols-5 gap-2 text-xs">
                        {questions.map((question, index) => {
                          const isAnswered = isQuestionAnswered(question);
                          const isFlagged = Boolean(flagged[question.id]);
                          const isActive = index === currentIndex;
                          return (
                            <button
                              key={question.id}
                              type="button"
                              className={[
                                "relative flex h-9 items-center justify-center rounded-md border text-xs font-semibold transition",
                                isActive
                                  ? "border-vault bg-vault text-white ring-2 ring-vault/30"
                                  : "border-vault/10 bg-white text-slate-700 hover:bg-vault/10 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/10",
                                isFlagged && !isActive ? "border-red-300 bg-red-50 text-red-700 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200" : "",
                              ].join(" ")}
                              onClick={() => setCurrentIndex(index)}
                            >
                              {index + 1}
                              {isFlagged ? (
                                <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
                              ) : null}
                              {isAnswered ? (
                                <span className="absolute -left-1 -bottom-1 h-2 w-2 rounded-full bg-emerald-500" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-4 space-y-1 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-red-500" />
                          Flagged
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          Answered
                        </div>
                      </div>
                    </aside>

                    <div
                      key={currentQuestion.id}
                      className="rounded-2xl border border-vault/10 bg-white p-4 pv-question-enter dark:border-white/10 dark:bg-slate-900/80 lg:p-6"
                    >
                      <div className="lg:hidden mb-3 rounded-xl border border-vault/10 bg-white/90 p-3 text-xs text-slate-600 shadow-sm dark:border-white/10 dark:bg-slate-900/90 dark:text-slate-200">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{answeredCount}/{questions.length} answered</span>
                          <span className={secondsLeft <= 10 ? "text-red-500 font-semibold pv-timer-pulse" : "font-semibold text-ink dark:text-white"}>
                            {timeLabel}
                          </span>
                        </div>
                        <div className="mt-2 pv-progress-bar">
                          <div
                            className="pv-progress-fill"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                      </div>
                      <div className="lg:hidden -mx-4 mb-4">
                        <div className="grid grid-cols-5 gap-2 px-4 sm:grid-cols-6">
                          {questions.map((question, index) => {
                            const isAnswered = isQuestionAnswered(question);
                            const isFlagged = Boolean(flagged[question.id]);
                            const isActive = index === currentIndex;
                            return (
                              <button
                                key={`${question.id}-mobile`}
                                type="button"
                                className={[
                                  "relative flex h-10 w-10 items-center justify-center rounded-full border text-xs font-semibold",
                                  isActive
                                    ? "border-vault bg-vault text-white"
                                    : "border-vault/10 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200",
                                  isFlagged && !isActive ? "border-red-300 bg-red-50 text-red-700 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200" : "",
                                ].join(" ")}
                                onClick={() => setCurrentIndex(index)}
                              >
                                {index + 1}
                                {isFlagged ? (
                                  <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
                                ) : null}
                                {isAnswered ? (
                                  <span className="absolute -left-1 -bottom-1 h-2 w-2 rounded-full bg-emerald-500" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="text-xs font-semibold uppercase text-slate-500">
                        Question {currentIndex + 1} of {questions.length}
                      </div>
                      {currentQuestion.lecture?.number || currentQuestion.lecture?.title ? (
                        <div className="mt-2 inline-flex rounded-full border border-vault/15 bg-vault/5 px-3 py-1 text-xs font-semibold text-vault dark:border-cyan-300/15 dark:bg-cyan-300/10 dark:text-cyan-200">
                          Lecture {currentQuestion.lecture?.number ?? "-"}: {fixMojibake(currentQuestion.lecture?.title ?? "Untitled")}
                        </div>
                      ) : null}
                      <h2 className="mt-2 text-base font-semibold text-ink dark:text-white">
                        {formatQuestionPrompt(currentQuestion)}
                      </h2>

                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span className={flagged[currentQuestion.id] ? "text-red-500 font-semibold" : ""}>
                          {flagged[currentQuestion.id] ? "Flagged" : "Not flagged"}
                        </span>
                        <button
                          type="button"
                          className="text-vault underline"
                          onClick={() => toggleFlag(currentQuestion.id)}
                        >
                          {flagged[currentQuestion.id] ? "Unflag" : "Flag question"}
                        </button>
                      </div>

                      <div className="mt-4 space-y-3">
                        {isMcqSingle(currentQuestion.type) &&
                          currentQuestion.options?.map((option, index) => (
                            <label
                              key={option}
                              className="flex items-center gap-3 rounded-lg border border-vault/10 bg-white px-3 py-2 text-sm text-ink transition hover:border-vault/30 hover:bg-vault/5 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                            >
                              <input
                                type="radio"
                                name={`question-${currentQuestion.id}`}
                                value={option}
                                checked={answers[currentQuestion.id]?.single === option}
                                onChange={(event) => setSingleAnswer(currentQuestion.id, event.target.value)}
                              />
                              <span className="min-w-5 font-semibold text-slate-500 dark:text-slate-400">
                                {optionLabels[index] ?? String(index + 1)}.
                              </span>
                              {fixMojibake(option)}
                            </label>
                          ))}

                        {currentQuestion.type === "mcq_multi" && (
                          <div className="space-y-3">
                            <p className="text-xs text-slate-500">Select all that apply.</p>
                            {currentQuestion.options?.map((option, index) => {
                              const selected = answers[currentQuestion.id]?.selectedIndices?.includes(index) ?? false;
                              return (
                                <label
                                  key={`${option}-${index}`}
                                  className={[
                                    "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm transition",
                                    selected
                                      ? "border-vault bg-vault/10 text-vault dark:border-vaultLight dark:bg-vault/20 dark:text-vaultLight"
                                      : "border-vault/10 bg-white text-ink hover:border-vault/30 hover:bg-vault/5 dark:border-white/10 dark:bg-slate-900 dark:text-white",
                                  ].join(" ")}
                                >
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => toggleMultiAnswer(currentQuestion.id, index)}
                                  />
                                  <span className="min-w-5 font-semibold text-slate-500 dark:text-slate-400">
                                    {optionLabels[index] ?? String(index + 1)}.
                                  </span>
                                  {fixMojibake(option)}
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {isTrueFalse(currentQuestion.type) && (
                          <div className="grid grid-cols-2 gap-3">
                            {["true", "false"].map((value) => {
                              const isActive = answers[currentQuestion.id]?.single === value;
                              const label = value === "true" ? "True" : "False";
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  className={[
                                    "rounded-full border px-4 py-2 text-sm font-semibold transition",
                                    isActive
                                      ? "border-vault bg-vault text-white"
                                      : "border-vault/20 bg-white text-ink hover:border-vault/40 dark:border-white/15 dark:bg-slate-900 dark:text-white",
                                  ].join(" ")}
                                  onClick={() => setSingleAnswer(currentQuestion.id, value)}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {(isFillGap(currentQuestion.type) || isShortAnswer(currentQuestion.type)) && (
                          <div className="space-y-2">
                            {isShortAnswer(currentQuestion.type) ? (
                              <p className="text-xs text-slate-500">Answer in 1 to 3 words.</p>
                            ) : null}
                            <Input
                              value={answers[currentQuestion.id]?.single ?? ""}
                              onChange={(event) => setSingleAnswer(currentQuestion.id, event.target.value)}
                              placeholder="Type your answer"
                              className="focus-visible:ring-vault"
                            />
                            {isShortAnswer(currentQuestion.type) && (answers[currentQuestion.id]?.single ?? "").trim().split(/\s+/).filter(Boolean).length > 3 ? (
                              <p className="text-xs text-amber-600">Keep it between 1 and 3 words.</p>
                            ) : null}
                          </div>
                        )}

                        {currentQuestion.type === "numerical" && (
                          <Input
                            type="number"
                            step="any"
                            value={answers[currentQuestion.id]?.single ?? ""}
                            onChange={(event) => setSingleAnswer(currentQuestion.id, event.target.value)}
                            placeholder="Enter numeric answer"
                            className="focus-visible:ring-vault"
                          />
                        )}

                        {isMatching(currentQuestion.type) && (
                          <div className="space-y-3">
                            {(currentQuestion.columnA ?? []).map((left, aIndex) => {
                              const pairs = getMatchPairs(currentQuestion, answers[currentQuestion.id]);
                              const selectedB = pairs.find((pair) => pair.aIndex === aIndex)?.bIndex ?? -1;
                              const used = new Set(
                                pairs
                                  .filter((pair) => pair.aIndex !== aIndex && pair.bIndex >= 0)
                                  .map((pair) => pair.bIndex)
                              );
                              return (
                                <div key={`${left}-${aIndex}`} className="grid gap-2 sm:grid-cols-[1fr_220px] sm:items-center">
                                  <div className="rounded-lg border border-vault/10 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-slate-900">
                                    {fixMojibake(left)}
                                  </div>
                                  <select
                                    className="w-full rounded-lg border border-vault/15 bg-white px-3 py-2 text-sm outline-none focus:border-vault dark:border-white/15 dark:bg-slate-900"
                                    value={selectedB >= 0 ? String(selectedB) : ""}
                                    onChange={(event) => {
                                      const value = event.target.value;
                                      setMatchAnswer(currentQuestion, aIndex, value === "" ? -1 : Number(value));
                                    }}
                                  >
                                    <option value="">Select match</option>
                                    {(currentQuestion.columnB ?? []).map((right, bIndex) => (
                                      <option
                                        key={`${right}-${bIndex}`}
                                        value={bIndex}
                                        disabled={used.has(bIndex)}
                                      >
                                        {fixMojibake(right)}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {currentQuestion.type === "row-mcq-4x4" && (
                          <div className="space-y-3">
                            <p className="text-xs text-slate-500">Select one option for each row.</p>
                            {rowLabels.map((row) => (
                              <div
                                key={`${currentQuestion.id}-${row}`}
                                className="grid gap-2 sm:grid-cols-[90px_1fr] sm:items-center"
                              >
                                <div className="rounded-lg border border-vault/10 bg-white px-3 py-2 text-sm font-semibold text-ink dark:border-white/10 dark:bg-slate-900 dark:text-white">
                                  {row}
                                </div>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                  {rowOptionLabels.map((option) => {
                                    const selected = answers[currentQuestion.id]?.rowAnswers?.[row] === option;
                                    return (
                                      <button
                                        key={`${currentQuestion.id}-${row}-${option}`}
                                        type="button"
                                        className={[
                                          "rounded-lg border px-3 py-2 text-sm font-semibold transition",
                                          selected
                                            ? "border-vault bg-vault text-white"
                                            : "border-vault/20 bg-white text-ink hover:border-vault/40 dark:border-white/15 dark:bg-slate-900 dark:text-white",
                                        ].join(" ")}
                                        onClick={() => setRowAnswer(currentQuestion.id, row, option)}
                                      >
                                        {option}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {currentQuestion.type === "scenario-dropdown-4x4" && (
                          <div className="space-y-3">
                            {(currentQuestion.rows ?? []).map((row) => (
                              <div key={`${currentQuestion.id}-${row.label}`} className="space-y-2 rounded-lg border border-vault/10 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
                                <div className="text-xs font-semibold uppercase text-slate-500">{row.label}</div>
                                <div className="text-sm font-medium text-ink dark:text-white">{fixMojibake(row.stem)}</div>
                                <select
                                  className="w-full rounded-lg border border-vault/15 bg-white px-3 py-2 text-sm outline-none focus:border-vault dark:border-white/15 dark:bg-slate-900"
                                  value={
                                    typeof answers[currentQuestion.id]?.scenarioAnswers?.[row.label] === "number"
                                      ? String(answers[currentQuestion.id]?.scenarioAnswers?.[row.label])
                                      : ""
                                  }
                                  onChange={(event) => {
                                    const value = event.target.value;
                                    if (value === "") {
                                      return;
                                    }
                                    setScenarioAnswer(currentQuestion.id, row.label, Number(value));
                                  }}
                                >
                                  <option value="">Select option</option>
                                  {row.options.map((option, index) => (
                                    <option key={`${row.label}-${index}`} value={index}>
                                      {fixMojibake(option)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}

                        {currentQuestion.type === "cloze" && (
                          <div className="space-y-4 rounded-lg border border-vault/10 bg-white p-4 text-sm text-ink dark:border-white/10 dark:bg-slate-900 dark:text-white">
                            <div className="grid gap-3 sm:grid-cols-2">
                              {getClozeBlankIds(currentQuestion).map((blankId) => (
                                <label key={`${currentQuestion.id}-cloze-input-${blankId}`} className="space-y-1">
                                  <span className="text-xs font-semibold uppercase text-slate-500">
                                    _____
                                  </span>
                                  <Input
                                    value={answers[currentQuestion.id]?.clozeAnswers?.[blankId] ?? ""}
                                    onChange={(event) => setClozeAnswer(currentQuestion.id, blankId, event.target.value)}
                                    placeholder="Type the missing answer"
                                    className="focus-visible:ring-vault"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        )}

                        {![ 
                          "mcq",
                          "mcq_single",
                          "mcq_multi",
                          "tf",
                          "true_false",
                          "fill",
                          "fill_gap",
                          "short",
                          "short_answer",
                          "numerical",
                          "match",
                          "matching",
                          "cloze",
                          "row-mcq-4x4",
                          "scenario-dropdown-4x4",
                        ].includes(currentQuestion.type) ? (
                          <div className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                            Unsupported question type: {currentQuestion.type}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {started ? (
                <>
                  {submitError ? (
                    <div className="mt-6 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {submitError}{" "}
                      <button
                        type="button"
                        className="ml-2 font-semibold text-vault underline"
                        onClick={() => submitQuiz(true)}
                      >
                        Retry submit
                      </button>
                    </div>
                  ) : null}
                  <div className="mt-6 flex items-center justify-between">
                    <Button
                      variant="outline"
                      onClick={() => setCurrentIndex((prev) => Math.max(prev - 1, 0))}
                      disabled={currentIndex === 0}
                    >
                      Previous
                    </Button>
                    {currentIndex < questions.length - 1 ? (
                      <Button onClick={() => setCurrentIndex((prev) => Math.min(prev + 1, questions.length - 1))}>
                        Next
                      </Button>
                    ) : (
                      <Button onClick={() => submitQuiz(false)} disabled={submitting}>
                        {submitting ? "Submitting..." : "Submit"}
                      </Button>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          )}
          {confirmSubmit ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                <h2 className="text-lg font-semibold text-ink dark:text-white">
                  Submit quiz now?
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  You still have {unansweredCount} unanswered question
                  {unansweredCount === 1 ? "" : "s"}.
                </p>
                <div className="mt-6 flex items-center justify-end gap-3">
                  <Button variant="outline" onClick={() => setConfirmSubmit(false)}>
                    Go back
                  </Button>
                  <Button
                    onClick={() => {
                      setConfirmSubmit(false);
                      void submitQuiz(true);
                    }}
                  >
                    Submit all
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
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

