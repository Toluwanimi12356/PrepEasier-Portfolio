import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import * as functionsV1 from "firebase-functions/v1";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { Resend } from "resend";

type SignupStatus = {
  email?: string;
  createdAt?: FirebaseFirestore.Timestamp;
  onboardingComplete?: boolean;
  onboardingReminderSent?: boolean;
  welcomeSent?: boolean;
  firstQuizSent?: boolean;
  lastExamReminderAt?: FirebaseFirestore.Timestamp;
};

type AttemptRow = {
  userId: string;
  courseId: string;
  correctCount: number;
  scorePercent: number;
  totalQuestions: number;
  timeLimitSec?: number;
  finishedAt?: FirebaseFirestore.Timestamp;
};

type LeaderboardProfile = {
  username?: string;
  courseOfStudy?: string;
  level?: string;
};

initializeApp();

const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
const RESEND_FROM = process.env.RESEND_FROM ?? "PrepEasier <no-reply@prepeasier.com>";
const APP_URL = process.env.APP_URL ?? "https://prepeasier.com";
const AUTH_ACTION_URL = process.env.AUTH_ACTION_URL ?? "https://prepeasier.firebaseapp.com";
const EXAM_START_DATE = process.env.EXAM_START_DATE ?? "";
const EXAM_END_DATE = process.env.EXAM_END_DATE ?? "";

const db = getFirestore();
const auth = getAuth();

const getResend = () => new Resend(RESEND_API_KEY.value());

const formatCourseOfStudy = (courseOfStudy: string | undefined) =>
  courseOfStudy === "Industrial Mathematics (Computer Science option)"
    ? "Computer Science"
    : String(courseOfStudy ?? "-");

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sendEmail = async (to: string, subject: string, html: string, text: string) => {
  const resend = getResend();
  const result = await resend.emails.send({
    from: RESEND_FROM,
    to,
    subject,
    html,
    text,
  });

  if (result.error) {
    console.error("Resend email failed", {
      to,
      subject,
      error: result.error,
    });
    throw new Error(result.error.message);
  }
};

const emailTemplates = {
  verification: (link: string) => ({
    subject: "Verify your PrepEasier email",
    text: `Welcome to PrepEasier!\n\nVerify your email to get started:\n${link}\n\nPrepEasier Team`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Verify your PrepEasier email</h2>
        <p>Tap the button below to verify your email and continue.</p>
        <p><a href="${link}" style="color:#0ea5e9; font-weight:600;">Verify email</a></p>
        <p>PrepEasier Team</p>
      </div>
    `,
  }),
  passwordReset: (link: string, accountLabel: string) => ({
    subject: "Reset your PrepEasier password",
    text: `Hi ${accountLabel},\n\nWe received a request to reset your PrepEasier password.\n\nReset it here:\n${link}\n\nIf you didn't request this, you can ignore this email.\n\nPrepEasier Team`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Reset your PrepEasier password</h2>
        <p>Hi ${escapeHtml(accountLabel)},</p>
        <p>We received a request to reset your PrepEasier password.</p>
        <p><a href="${link}" style="display:inline-block; background:#0b7285; color:#ffffff; padding:12px 18px; border-radius:8px; text-decoration:none; font-weight:700;">Reset password</a></p>
        <p style="font-size:12px; color:#475569;">If the button does not work, copy and paste this link into your browser:<br />${link}</p>
        <p>If you didn't request this, you can ignore this email.</p>
        <p>PrepEasier Team</p>
      </div>
    `,
  }),
  welcome: (username: string | undefined) => ({
    subject: "Welcome to PrepEasier 🎓",
    text: `Hi ${username ?? "there"},\n\nWelcome to PrepEasier — the easiest way to practice TMC & DLD.\n\nStart with a quick quiz and see where you stand:\n${APP_URL}/dashboard\n\nPrepEasier Team`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Welcome to PrepEasier 🎓</h2>
        <p>Hi ${username ?? "there"},</p>
        <p>Welcome to PrepEasier — the easiest way to practice TMC & DLD.</p>
        <p><a href="${APP_URL}/dashboard" style="color:#0ea5e9; font-weight:600;">Go to dashboard</a></p>
        <p>PrepEasier Team</p>
      </div>
    `,
  }),
  onboardingReminder: () => ({
    subject: "Finish setting up PrepEasier",
    text: `You’re almost set. Complete your profile to start practicing.\n\n${APP_URL}/onboarding`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Finish setting up PrepEasier</h2>
        <p>You’re almost set. Complete your profile to start practicing.</p>
        <p><a href="${APP_URL}/onboarding" style="color:#0ea5e9; font-weight:600;">Complete setup</a></p>
      </div>
    `,
  }),
  firstQuizResult: (username: string | undefined, score: number, courseId: string) => ({
    subject: "Your PrepEasier quiz results 📊",
    text: `Nice work, ${username ?? "there"}!\n\nYou scored ${score}% in ${courseId}.\nReview your answers and improve your weak areas:\n${APP_URL}/attempts\n\nPrepEasier Team`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Your PrepEasier quiz results 📊</h2>
        <p>Nice work, ${username ?? "there"}!</p>
        <p>You scored <strong>${score}%</strong> in <strong>${courseId}</strong>.</p>
        <p><a href="${APP_URL}/attempts" style="color:#0ea5e9; font-weight:600;">Review results</a></p>
      </div>
    `,
  }),
  examReminder: () => ({
    subject: "Exams are close — practice smart",
    text: `Exams are around the corner. Spend 15 minutes a day on PrepEasier and stay ahead.\n${APP_URL}/dashboard`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2>Exams are close — practice smart</h2>
        <p>Spend 15 minutes a day on PrepEasier and stay ahead.</p>
        <p><a href="${APP_URL}/dashboard" style="color:#0ea5e9; font-weight:600;">Start practice</a></p>
      </div>
    `,
  }),
};

const ensureSignupStatus = async (uid: string, email: string | null | undefined) => {
  const ref = db.collection("signupStatus").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) {
    await ref.set({
      email: email ?? "",
      createdAt: FieldValue.serverTimestamp(),
      onboardingComplete: false,
      onboardingReminderSent: false,
      welcomeSent: false,
      firstQuizSent: false,
    });
    return ref;
  }
  const data = snap.data() as SignupStatus | undefined;
  if (email && (!data?.email || data.email.length === 0)) {
    await ref.set({ email }, { merge: true });
  }
  return ref;
};


export const sendVerificationEmail = onCall({ secrets: [RESEND_API_KEY] }, async (request) => {
  const email = request.auth?.token?.email;
  if (!email) {
    throw new HttpsError("unauthenticated", "You must be signed in to verify email.");
  }

  return { ok: false, disabled: true };
});

export const sendPasswordResetEmail = onCall({ secrets: [RESEND_API_KEY] }, async (request) => {
  const email = typeof request.data?.email === "string" ? request.data.email.trim() : "";
  if (!email) {
    throw new HttpsError("invalid-argument", "Email is required.");
  }

  const authUser = await auth.getUserByEmail(email);
  const profileSnap = await db.collection("profiles").doc(authUser.uid).get();
  const username = profileSnap.exists ? String(profileSnap.get("username") ?? "").trim() : "";
  const accountLabel = username || email;

  const firebaseLink = await auth.generatePasswordResetLink(email, {
    url: AUTH_ACTION_URL,
  });
  const parsedLink = new URL(firebaseLink);
  const oobCode = parsedLink.searchParams.get("oobCode");
  const mode = parsedLink.searchParams.get("mode") ?? "resetPassword";
  if (!oobCode) {
    throw new HttpsError("internal", "Unable to create password reset link.");
  }
  const link = `${APP_URL}/auth/reset-password?mode=${encodeURIComponent(mode)}&oobCode=${encodeURIComponent(oobCode)}`;

  const message = emailTemplates.passwordReset(link, accountLabel);
  await sendEmail(email, message.subject, message.html, message.text);
  return { ok: true };
});


export const handleUserCreated = functionsV1.auth.user().onCreate(async (user) => {
  if (!user) return;
  await ensureSignupStatus(user.uid, user.email ?? "");
});

export const handleProfileCreated = onDocumentCreated(
  { document: "profiles/{uid}" },
  async (event: any) => {
    const uid = event.params.uid as string;
    const authUser = await auth.getUser(uid);
    const statusRef = await ensureSignupStatus(uid, authUser.email ?? "");
    await statusRef.set({ onboardingComplete: true }, { merge: true });
  }
);

export const handleAttemptCreated = onDocumentCreated(
  { document: "attempts/{attemptId}" },
  async (event: any) => {
    const attempt = event.data?.data() as AttemptRow | undefined;
    if (!attempt) return;

    const profileSnap = await db.collection("profiles").doc(attempt.userId).get();
    const profile = profileSnap.exists ? (profileSnap.data() as LeaderboardProfile) : {};
    const finishedAtMs =
      attempt.finishedAt && typeof attempt.finishedAt.toMillis === "function"
        ? attempt.finishedAt.toMillis()
        : Date.now();
    const scorePercent = Number(attempt.scorePercent) || 0;

    await upsertLeaderboardEntry({
      boardCollection: "leaderboards",
      courseId: attempt.courseId,
      uid: attempt.userId,
      scorePercent,
      finishedAtMs,
      profile,
    });

    const isExamAttempt = attempt.totalQuestions === 70 && attempt.timeLimitSec === 60 * 60;
    if (isExamAttempt) {
      await upsertLeaderboardEntry({
        boardCollection: "leaderboardsExam",
        courseId: attempt.courseId,
        uid: attempt.userId,
        scorePercent,
        finishedAtMs,
        profile,
      });
    }
  }
);

export const onboardingReminder = onSchedule(
  { schedule: "every 1 hours" },
  async () => {
    return;
  }
);

export const welcomeEmailSweep = onSchedule(
  { schedule: "every 1 hours" },
  async () => {
    return;
  }
);

const parseDate = (value: string) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
};

const assertRateLimit = async (uid: string, key: string, maxRequests: number, windowMs: number) => {
  const rateRef = db.collection("rateLimits").doc(`${uid}_${key}`);
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rateRef);
    const data = snap.exists ? (snap.data() as { windowStartMs?: number; count?: number }) : {};
    const windowStartMs = typeof data.windowStartMs === "number" ? data.windowStartMs : now;
    const withinWindow = now - windowStartMs < windowMs;
    const count = withinWindow ? (data.count ?? 0) : 0;

    if (count >= maxRequests) {
      throw new HttpsError("resource-exhausted", "Too many requests. Please slow down.");
    }

    tx.set(
      rateRef,
      {
        windowStartMs: withinWindow ? windowStartMs : now,
        count: count + 1,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  });
};

const shouldReplaceBest = (
  currentScore: number,
  currentAttemptAtMs: number,
  nextScore: number,
  nextAttemptAtMs: number
) => {
  return (
    nextScore > currentScore ||
    (nextScore === currentScore && nextAttemptAtMs < currentAttemptAtMs)
  );
};

const upsertLeaderboardEntry = async ({
  boardCollection,
  courseId,
  uid,
  scorePercent,
  finishedAtMs,
  profile,
}: {
  boardCollection: "leaderboards" | "leaderboardsExam";
  courseId: string;
  uid: string;
  scorePercent: number;
  finishedAtMs: number;
  profile: LeaderboardProfile;
}) => {
  const entryRef = db.collection(boardCollection).doc(courseId).collection("entries").doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(entryRef);
    if (!snap.exists) {
      tx.set(entryRef, {
        uid,
        username: String(profile.username ?? "Student"),
        courseOfStudy: formatCourseOfStudy(profile.courseOfStudy),
        level: String(profile.level ?? "-"),
        bestScorePercent: scorePercent,
        bestAttemptAtMs: finishedAtMs,
        bestAttemptAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    const current = snap.data() as { bestScorePercent?: number; bestAttemptAtMs?: number };
    const currentScore = typeof current.bestScorePercent === "number" ? current.bestScorePercent : 0;
    const currentAttemptAtMs =
      typeof current.bestAttemptAtMs === "number"
        ? current.bestAttemptAtMs
        : Number.MAX_SAFE_INTEGER;

    if (!shouldReplaceBest(currentScore, currentAttemptAtMs, scorePercent, finishedAtMs)) {
      return;
    }

    tx.update(entryRef, {
      bestScorePercent: scorePercent,
      bestAttemptAtMs: finishedAtMs,
      bestAttemptAt: FieldValue.serverTimestamp(),
      username: String(profile.username ?? "Student"),
      courseOfStudy: formatCourseOfStudy(profile.courseOfStudy),
      level: String(profile.level ?? "-"),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
};

export const examReminderSweep = onSchedule(
  { schedule: "every 24 hours" },
  async () => {
    return;
  }
);

export const closeStaleWaitingBattleRooms = onSchedule(
  { schedule: "every 15 minutes" },
  async () => {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const snapshot = await db
      .collection("battleRooms")
      .where("status", "==", "waiting")
      .limit(500)
      .get();

    const staleDocs = snapshot.docs.filter((docSnap) => {
      const createdAt = docSnap.get("createdAt") as FirebaseFirestore.Timestamp | undefined;
      if (!createdAt) {
        return false;
      }
      return createdAt.toDate() <= oneHourAgo;
    });

    if (staleDocs.length === 0) {
      return;
    }

    const batch = db.batch();
    staleDocs.forEach((docSnap) => {
      batch.update(docSnap.ref, {
        status: "ended",
        endedAt: FieldValue.serverTimestamp(),
      });
    });
    await batch.commit();
  }
);

export const submitReview = onCall({ enforceAppCheck: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError("unauthenticated", "You must be signed in.");
  }

  await assertRateLimit(uid, "review_submit", 3, 10 * 60 * 1000);

  const rating = Number(request.data?.rating);
  const message = typeof request.data?.message === "string" ? request.data.message.trim() : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpsError("invalid-argument", "Invalid rating.");
  }
  if (message.length < 10 || message.length > 500) {
    throw new HttpsError("invalid-argument", "Review must be 10-500 characters.");
  }

  const profileSnap = await db.collection("profiles").doc(uid).get();
  const username = profileSnap.exists
    ? String(profileSnap.get("username") ?? "Student")
    : String(request.auth?.token?.email ?? "Student").split("@")[0];

  await db.collection("reviews").add({
    userId: uid,
    username: username.slice(0, 40),
    rating,
    message,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true };
});

export const sendBattleChatMessage = onCall({ enforceAppCheck: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError("unauthenticated", "You must be signed in.");
  }

  const roomId = typeof request.data?.roomId === "string" ? request.data.roomId.trim() : "";
  const text = typeof request.data?.text === "string" ? request.data.text.trim() : "";
  if (!roomId) {
    throw new HttpsError("invalid-argument", "Room ID is required.");
  }
  if (!text || text.length > 500) {
    throw new HttpsError("invalid-argument", "Message must be 1-500 characters.");
  }

  await assertRateLimit(uid, `battle_chat_${roomId}`, 12, 60 * 1000);

  const [roomSnap, participantSnap, profileSnap] = await Promise.all([
    db.collection("battleRooms").doc(roomId).get(),
    db.collection("battleRooms").doc(roomId).collection("participants").doc(uid).get(),
    db.collection("profiles").doc(uid).get(),
  ]);

  if (!roomSnap.exists) {
    throw new HttpsError("not-found", "Room not found.");
  }
  if (roomSnap.get("status") === "ended") {
    throw new HttpsError("failed-precondition", "Room has ended.");
  }
  if (!participantSnap.exists) {
    throw new HttpsError("permission-denied", "Join the room first.");
  }

  const username = profileSnap.exists
    ? String(profileSnap.get("username") ?? "Student")
    : String(request.auth?.token?.email ?? "Student").split("@")[0];

  await db.collection("battleRooms").doc(roomId).collection("chat").add({
    uid,
    username: username.slice(0, 40),
    text,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true };
});
