import { NextResponse } from "next/server";

import { SUPPORTED_COURSES } from "@/lib/courses";
import { getBearerToken, verifyFirebaseIdToken } from "@/lib/firebaseServerRest";
import { checkServerRateLimit } from "@/lib/serverRateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_QUESTIONS = 70;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_REQUESTS = 30;

type FirestoreValue = Record<string, unknown>;
type QuestionDoc = Record<string, unknown> & { id: string };
type CacheEntry = {
  expiresAt: number;
  questions: QuestionDoc[];
};

const courseCache = new Map<string, CacheEntry>();

function firestoreBaseUrl() {
  if (!projectId) {
    throw new Error("Firebase project ID is not configured.");
  }
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

function decodeValue(value: FirestoreValue): unknown {
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    const values = (value.arrayValue as { values?: FirestoreValue[] }).values ?? [];
    return values.map(decodeValue);
  }
  if ("mapValue" in value) {
    const fields = (value.mapValue as { fields?: Record<string, FirestoreValue> }).fields ?? {};
    return decodeFields(fields);
  }
  return null;
}

function decodeFields(fields: Record<string, FirestoreValue>) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

function docIdFromName(name?: string) {
  return name?.split("/").pop() ?? "";
}

function shuffleArray<T>(items: T[]) {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function parseCount(request: Request) {
  const { searchParams } = new URL(request.url);
  const requested = Number(searchParams.get("count") ?? "30");
  if (!Number.isInteger(requested) || requested <= 0) {
    return 30;
  }
  return Math.min(requested, MAX_QUESTIONS);
}

async function loadCourseQuestions(courseId: string, idToken: string) {
  const cached = courseCache.get(courseId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.questions;
  }

  const response = await fetch(`${firestoreBaseUrl()}:runQuery`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "questions" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "courseId" },
            op: "EQUAL",
            value: { stringValue: courseId },
          },
        },
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Could not load course questions.");
  }

  const rows = (await response.json()) as Array<{
    document?: { name?: string; fields?: Record<string, FirestoreValue> };
  }>;
  const questions = rows
    .map((row) => row.document)
    .filter((document): document is { name?: string; fields?: Record<string, FirestoreValue> } => Boolean(document?.fields))
    .map((document) => ({
      ...(decodeFields(document.fields ?? {}) as Record<string, unknown>),
      id: docIdFromName(document.name),
    }));

  courseCache.set(courseId, { questions, expiresAt: Date.now() + CACHE_TTL_MS });
  return questions;
}

export async function GET(request: Request, context: { params: Promise<{ courseId: string }> }) {
  try {
    const { courseId } = await context.params;
    const normalizedCourseId = String(courseId || "").toUpperCase();
    if (!SUPPORTED_COURSES.some((course) => course.id === normalizedCourseId)) {
      return NextResponse.json({ error: "Unsupported course." }, { status: 404 });
    }

    const idToken = getBearerToken(request);
    if (!idToken) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const authUser = await verifyFirebaseIdToken(idToken);
    const rate = checkServerRateLimit(
      `questions:${authUser.uid}:${normalizedCourseId}`,
      RATE_LIMIT_REQUESTS,
      RATE_LIMIT_WINDOW_MS
    );

    if (!rate.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many quiz refreshes. Please wait a moment and try again." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(retryAfter),
          },
        }
      );
    }

    const count = parseCount(request);
    const questions = await loadCourseQuestions(normalizedCourseId, idToken);
    const selected = shuffleArray(questions).slice(0, Math.min(count, questions.length));

    return NextResponse.json(
      { questions: selected, totalAvailable: questions.length },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load questions.";
    return NextResponse.json({ error: message }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
