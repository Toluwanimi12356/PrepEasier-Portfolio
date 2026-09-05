import { readFile } from "fs/promises";
import path from "path";

type AttemptRow = {
  userId: string;
  courseId: string;
  scorePercent: number;
  finishedAt?: { seconds?: number };
};

type LeaderboardEntry = {
  uid: string;
  username: string;
  courseOfStudy: string;
  level: string;
  bestScorePercent: number;
  bestAttemptAtMs: number;
};

const ENV_PATH = path.join(process.cwd(), ".env.local");

async function loadEnvFromFile() {
  try {
    const raw = await readFile(ENV_PATH, "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const separatorIndex = trimmed.indexOf("=");
      if (separatorIndex === -1) {
        continue;
      }
      const key = trimmed.slice(0, separatorIndex).trim();
      let value = trimmed.slice(separatorIndex + 1).trim();
      if (
        (value.startsWith("\"") && value.endsWith("\"")) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.toLowerCase().includes("no such file")) {
      console.warn("Could not load .env.local:", message);
    }
  }
}

type FirebaseDeps = {
  initializeApp: typeof import("firebase/app").initializeApp;
  getAuth: typeof import("firebase/auth").getAuth;
  signInWithEmailAndPassword: typeof import("firebase/auth").signInWithEmailAndPassword;
  getFirestore: typeof import("firebase/firestore").getFirestore;
  collection: typeof import("firebase/firestore").collection;
  doc: typeof import("firebase/firestore").doc;
  getDocs: typeof import("firebase/firestore").getDocs;
  getDoc: typeof import("firebase/firestore").getDoc;
  limit: typeof import("firebase/firestore").limit;
  query: typeof import("firebase/firestore").query;
  serverTimestamp: typeof import("firebase/firestore").serverTimestamp;
  where: typeof import("firebase/firestore").where;
  writeBatch: typeof import("firebase/firestore").writeBatch;
  auth: import("firebase/auth").Auth;
  db: import("firebase/firestore").Firestore;
};

async function getFirebaseDeps(): Promise<FirebaseDeps> {
  const [
    { initializeApp },
    { getAuth, signInWithEmailAndPassword },
    { getFirestore, collection, doc, getDocs, getDoc, limit, query, serverTimestamp, where, writeBatch },
  ] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
    import("firebase/firestore"),
  ]);

  const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };

  if (Object.values(firebaseConfig).some((value) => !value)) {
    throw new Error("Missing Firebase config env vars for backfill.");
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  return {
    initializeApp,
    getAuth,
    signInWithEmailAndPassword,
    getFirestore,
    collection,
    doc,
    getDocs,
    getDoc,
    limit,
    query,
    serverTimestamp,
    where,
    writeBatch,
    auth,
    db,
  };
}

async function signInImporter(firebase: FirebaseDeps) {
  const email = process.env.FIREBASE_IMPORT_EMAIL;
  const password = process.env.FIREBASE_IMPORT_PASSWORD;

  if (!email || !password) {
    throw new Error("Missing FIREBASE_IMPORT_EMAIL or FIREBASE_IMPORT_PASSWORD in env.");
  }

  await firebase.signInWithEmailAndPassword(firebase.auth, email, password);
}

function parseCourseArg() {
  const courseArg = process.argv.find((arg) => arg.startsWith("--course="));
  if (!courseArg) {
    return "ALL";
  }
  const value = courseArg.split("=")[1]?.trim();
  if (!value) {
    throw new Error("Invalid --course argument. Use --course=ALL or --course=TMC111");
  }
  return value.toUpperCase();
}

async function main() {
  await loadEnvFromFile();
  const courseArg = parseCourseArg();
  const firebase = await getFirebaseDeps();
  await signInImporter(firebase);

  const attemptsRef = firebase.collection(firebase.db, "attempts");
  const attemptsQuery =
    courseArg === "ALL"
      ? firebase.query(attemptsRef, firebase.limit(5000))
      : firebase.query(attemptsRef, firebase.where("courseId", "==", courseArg));

  const attemptsSnap = await firebase.getDocs(attemptsQuery);
  const attempts = attemptsSnap.docs.map((docSnap) => docSnap.data() as AttemptRow);

  const grouped = new Map<string, Map<string, LeaderboardEntry>>();

  for (const attempt of attempts) {
    const finishedAtMs =
      typeof attempt.finishedAt?.seconds === "number"
        ? attempt.finishedAt.seconds * 1000
        : Date.now();

    if (!grouped.has(attempt.courseId)) {
      grouped.set(attempt.courseId, new Map());
    }
    const courseMap = grouped.get(attempt.courseId)!;
    const current = courseMap.get(attempt.userId);
    if (
      !current ||
      attempt.scorePercent > current.bestScorePercent ||
      (attempt.scorePercent === current.bestScorePercent &&
        finishedAtMs < current.bestAttemptAtMs)
    ) {
      courseMap.set(attempt.userId, {
        uid: attempt.userId,
        username: "Student",
        courseOfStudy: "-",
        level: "-",
        bestScorePercent: attempt.scorePercent,
        bestAttemptAtMs: finishedAtMs,
      });
    }
  }

  let updated = 0;
  for (const [courseId, courseMap] of grouped.entries()) {
    const batch = firebase.writeBatch(firebase.db);
    let ops = 0;

    for (const entry of courseMap.values()) {
      const profileRef = firebase.doc(firebase.db, "profiles", entry.uid);
      const profileSnap = await firebase.getDoc(profileRef);
      const profileData = profileSnap.exists() ? profileSnap.data() : null;
      const merged = {
        ...entry,
        username: profileData?.username ?? entry.username,
        courseOfStudy: profileData?.courseOfStudy ?? entry.courseOfStudy,
        level: profileData?.level ?? entry.level,
      };

      const entryRef = firebase.doc(firebase.db, "leaderboards", courseId, "entries", entry.uid);
      batch.set(entryRef, {
        ...merged,
        bestAttemptAt: firebase.serverTimestamp(),
        updatedAt: firebase.serverTimestamp(),
      });
      ops += 1;
      updated += 1;

      if (ops >= 450) {
        await batch.commit();
        ops = 0;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
  }

  console.log(`Backfill complete. Updated entries: ${updated}.`);
}

main().catch((error) => {
  console.error("Backfill failed:", error.message ?? error);
  process.exit(1);
});
