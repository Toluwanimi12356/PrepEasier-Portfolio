const fs = require("fs");
const path = require("path");

function loadEnv(file) {
  const raw = fs.readFileSync(file, "utf8");
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`${response.status} ${await response.text()}`);
  }
  return response.json();
}

async function postJson(url, body, token) {
  return requestJson(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function getJson(url, token) {
  return requestJson(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function signIn(env) {
  const result = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
      env.NEXT_PUBLIC_FIREBASE_API_KEY
    )}`,
    {
      email: env.FIREBASE_IMPORT_EMAIL,
      password: env.FIREBASE_IMPORT_PASSWORD,
      returnSecureToken: true,
    }
  );
  return result.idToken;
}

function firestoreValueToJson(value) {
  if (!value) return null;
  if ("nullValue" in value) return null;
  if ("booleanValue" in value) return Boolean(value.booleanValue);
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("timestampValue" in value) return value.timestampValue;
  if ("stringValue" in value) return value.stringValue;
  if ("arrayValue" in value) {
    return (value.arrayValue.values || []).map(firestoreValueToJson);
  }
  if ("mapValue" in value) {
    return firestoreFieldsToJson(value.mapValue.fields || {});
  }
  return value;
}

function firestoreFieldsToJson(fields) {
  return Object.fromEntries(
    Object.entries(fields || {}).map(([key, value]) => [key, firestoreValueToJson(value)])
  );
}

function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: String(value) };
}

function fieldsFromObject(value) {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, toFirestoreValue(item)])
  );
}

function parseCourseArg() {
  const arg = process.argv.find((item) => item.startsWith("--course="));
  return (arg ? arg.split("=")[1] : "ALL").trim().toUpperCase();
}

async function queryAttempts(root, token, courseId) {
  const where =
    courseId === "ALL"
      ? undefined
      : {
        fieldFilter: {
          field: { fieldPath: "courseId" },
          op: "EQUAL",
          value: { stringValue: courseId },
        },
      };

  const rows = await postJson(
    `${root}:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: "attempts" }],
        ...(where ? { where } : {}),
      },
    },
    token
  );

  return rows
    .filter((row) => row.document)
    .map((row) => firestoreFieldsToJson(row.document.fields || {}));
}

async function getProfile(root, token, uid) {
  try {
    const doc = await getJson(`${root}/profiles/${encodeURIComponent(uid)}`, token);
    return firestoreFieldsToJson(doc.fields || {});
  } catch (error) {
    if (String(error.message || error).startsWith("404 ")) {
      return {};
    }
    throw error;
  }
}

function finishedAtMs(attempt) {
  const value = attempt.finishedAt;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

function formatCourseOfStudy(courseOfStudy) {
  return courseOfStudy === "Industrial Mathematics (Computer Science option)"
    ? "Computer Science"
    : String(courseOfStudy || "-");
}

async function main() {
  const courseArg = parseCourseArg();
  const env = loadEnv(path.join(process.cwd(), ".env.local"));
  const token = await signIn(env);
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const rootName = `projects/${projectId}/databases/(default)/documents`;
  const root = `https://firestore.googleapis.com/v1/${rootName}`;

  const attempts = await queryAttempts(root, token, courseArg);
  const bestByCourse = new Map();

  for (const attempt of attempts) {
    if (!attempt.userId || !attempt.courseId || typeof attempt.scorePercent !== "number") continue;
    const courseMap = bestByCourse.get(attempt.courseId) || new Map();
    const nextAttemptAtMs = finishedAtMs(attempt);
    const current = courseMap.get(attempt.userId);
    if (
      !current ||
      attempt.scorePercent > current.bestScorePercent ||
      (attempt.scorePercent === current.bestScorePercent && nextAttemptAtMs < current.bestAttemptAtMs)
    ) {
      courseMap.set(attempt.userId, {
        uid: attempt.userId,
        bestScorePercent: attempt.scorePercent,
        bestAttemptAtMs: nextAttemptAtMs,
      });
    }
    bestByCourse.set(attempt.courseId, courseMap);
  }

  let updated = 0;
  for (const [courseId, courseMap] of bestByCourse.entries()) {
    const writes = [];
    for (const entry of courseMap.values()) {
      const profile = await getProfile(root, token, entry.uid);
      writes.push({
        update: {
          name: `${rootName}/leaderboards/${courseId}/entries/${entry.uid}`,
          fields: fieldsFromObject({
            uid: entry.uid,
            username: profile.username || "Student",
            courseOfStudy: formatCourseOfStudy(profile.courseOfStudy),
            level: profile.level || "-",
            bestScorePercent: entry.bestScorePercent,
            bestAttemptAtMs: entry.bestAttemptAtMs,
          }),
        },
      });
      updated += 1;
    }

    for (let index = 0; index < writes.length; index += 400) {
      await postJson(`${root}:commit`, { writes: writes.slice(index, index + 400) }, token);
    }
  }

  console.log(`Backfill complete for ${courseArg}. Attempts read: ${attempts.length}. Entries updated: ${updated}.`);
}

main().catch((error) => {
  console.error("Backfill failed:", error.message || error);
  process.exit(1);
});
