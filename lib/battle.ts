import { Timestamp } from "firebase/firestore";
import { formatHmsFromSeconds } from "@/lib/time";

export const BATTLE_QUESTION_OPTIONS = [15, 30] as const;
export const BATTLE_DURATION_OPTIONS = [7, 15] as const;
export const BATTLE_DIFFICULTY_OPTIONS = ["easy", "medium", "hard"] as const;

export type BattleQuestionCount = (typeof BATTLE_QUESTION_OPTIONS)[number];
export type BattleDurationMinutes = (typeof BATTLE_DURATION_OPTIONS)[number];
export type BattleDifficulty = (typeof BATTLE_DIFFICULTY_OPTIONS)[number];

export type BattleRoomStatus = "waiting" | "active" | "ended";

export type BattleRoom = {
  hostId: string;
  hostUsername: string;
  courseId: string;
  level: "100" | "200" | "300" | "400" | "500";
  questionCount: BattleQuestionCount;
  durationMinutes: BattleDurationMinutes;
  difficulty: BattleDifficulty;
  questionIds?: string[];
  status: BattleRoomStatus;
  createdAt?: Timestamp;
  startAt?: Timestamp;
  endAt?: Timestamp;
  endedAt?: Timestamp;
};

export type BattleParticipant = {
  uid: string;
  username: string;
  isHost: boolean;
  joinedAt?: Timestamp;
  lastSeenAt?: Timestamp;
  isSubmitted?: boolean;
  answeredCount?: number;
  correctCount?: number;
  scorePercent?: number;
  submittedAt?: Timestamp;
};

export type BattleQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
};

export function timestampToMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value) {
    const maybeTimestamp = value as { toMillis: () => number };
    return maybeTimestamp.toMillis();
  }
  return null;
}

export function formatRoomTimeLeft(endAt: unknown): string {
  const endMs = timestampToMs(endAt);
  if (!endMs) {
    return "--";
  }
  const remainingMs = Math.max(0, endMs - Date.now());
  const seconds = Math.floor(remainingMs / 1000);
  return formatHmsFromSeconds(seconds);
}
