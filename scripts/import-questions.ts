import { readFile, readdir } from "fs/promises";
import path from "path";

type QuestionType =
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

type RowLabel = "A" | "B" | "C" | "D";
type RowOptionLabel = "i" | "ii" | "iii" | "iv";

type RawQuestion = {
  type: string;
  difficulty?: string;
  priority?: string;
  lecture?: { number?: number; title?: string };
  prompt?: string;
  question?: string;
  passage?: string;
  rows?: {
    label?: string;
    stem?: string;
    options?: string[];
    correctIndex?: number;
  }[];
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  correctIndexes?: number[];
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  answers?: string[] | Record<string, string[]>;
  columnA?: string[];
  columnB?: string[];
  leftItems?: string[];
  rightItems?: string[];
  correctMatches?:
    | { aIndex: number; bIndex: number }[]
    | number[]
    | Record<string, string | number>;
  pairs?: [number, number][];
  answer?: number | string | boolean;
  correctNumber?: number | string;
  correctRowAnswers?: Partial<Record<RowLabel, RowOptionLabel | string>>;
  explanation?: string;
};

type NormalizedQuestion = {
  courseId: string;
  type: QuestionType;
  difficulty?: "easy" | "medium" | "hard";
  priority?: "normal" | "high";
  lecture?: { number: number; title: string };
  prompt: string;
  passage?: string;
  rows?: {
    label: RowLabel;
    stem: string;
    options: string[];
    correctIndex: number;
  }[];
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  answers?: Record<string, string[]>;
  columnA?: string[];
  columnB?: string[];
  correctMatches?: { aIndex: number; bIndex: number }[];
  correctRowAnswers?: Record<RowLabel, RowOptionLabel>;
  answer?: number | string;
  explanation?: string;
};

type ValidationResult =
  | { ok: true; data: NormalizedQuestion }
  | { ok: false; reason: string };

const QUESTIONS_DIR = path.join(process.cwd(), "seed", "questions");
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

function parseCourseArg() {
  const courseArg = process.argv.find((arg) => arg.startsWith("--course="));
  if (!courseArg) {
    throw new Error("Missing --course argument. Use --course=ALL or --course=TMC111");
  }
  const value = courseArg.split("=")[1]?.trim();
  if (!value) {
    throw new Error("Invalid --course argument. Use --course=ALL or --course=TMC111");
  }
  return value.toUpperCase();
}

function isDryRun() {
  return process.argv.includes("--dry-run");
}

function shouldReportInvalid() {
  return process.argv.includes("--report-invalid");
}

function removeUndefinedValues<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => removeUndefinedValues(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, removeUndefinedValues(item)])
    ) as T;
  }
  return value;
}

function normalizeAnswer(answer: string) {
  return answer.toLowerCase().trim().replace(/\s+/g, " ");
}

function fixMojibake(value: string) {
  if (!value || !/[ÃÂâ]/.test(value)) {
    return value;
  }
  try {
    const bytes = new Uint8Array([...value].map((char) => char.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return decoded.includes("�") ? value : decoded;
  } catch {
    return value;
  }
}

function normalizeLecture(raw: RawQuestion) {
  return raw.lecture &&
    Number.isInteger(raw.lecture.number) &&
    typeof raw.lecture.title === "string" &&
    fixMojibake(raw.lecture.title).trim().length > 0
      ? {
        number: Number(raw.lecture.number),
        title: fixMojibake(raw.lecture.title).trim(),
      }
      : undefined;
}

function validateQuestion(raw: RawQuestion, courseId: string): ValidationResult {
  const rawType = raw.type?.toLowerCase();
  const type = (rawType === "num" ? "numerical" : rawType) as QuestionType | undefined;
  const promptSource = raw.prompt ?? raw.question ?? raw.passage;
  const prompt = promptSource ? fixMojibake(promptSource).trim() : undefined;
  const lecture = normalizeLecture(raw);
  const explanation = raw.explanation ? fixMojibake(raw.explanation).trim() : undefined;
  const difficultyRaw = typeof raw.difficulty === "string" ? raw.difficulty.trim().toLowerCase() : "";
  const priorityRaw = typeof raw.priority === "string" ? raw.priority.trim().toLowerCase() : "";
  const difficulty =
    difficultyRaw === "easy" || difficultyRaw === "medium" || difficultyRaw === "hard"
      ? (difficultyRaw as "easy" | "medium" | "hard")
      : undefined;
  const priority = priorityRaw === "high" || priorityRaw === "normal"
    ? (priorityRaw as "high" | "normal")
    : undefined;

  if (!type || !prompt) {
    return { ok: false, reason: "Missing type or prompt." };
  }

  if (type === "mcq" || type === "mcq_single") {
    const options = Array.isArray(raw.options) ? raw.options.map((o) => fixMojibake(o).trim()) : [];
    const correctIndex = raw.correctIndex;
    if (options.length !== 4) {
      return { ok: false, reason: "MCQ must have exactly 4 options." };
    }
    if (!options.every((option) => option.length > 0)) {
      return { ok: false, reason: "MCQ options must be non-empty strings." };
    }
    if (typeof correctIndex !== "number" || !Number.isInteger(correctIndex)) {
      return { ok: false, reason: "MCQ correctIndex must be an integer." };
    }
    if (correctIndex < 0 || correctIndex > 3) {
      return { ok: false, reason: "MCQ correctIndex must be between 0 and 3." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      options,
      correctIndex,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "tf" || type === "true_false") {
    const correctBoolean =
      typeof raw.correctBoolean === "boolean"
        ? raw.correctBoolean
        : typeof raw.answer === "boolean"
          ? raw.answer
          : undefined;
    if (typeof correctBoolean !== "boolean") {
      return { ok: false, reason: "True/false correctBoolean must be a boolean." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      correctBoolean,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "fill" || type === "fill_gap") {
    if (!prompt.includes("_____")) {
      return { ok: false, reason: "Fill prompt must include '_____'" };
    }

    const sourceAnswers = raw.acceptedAnswers ?? (Array.isArray(raw.answers) ? raw.answers : undefined);
    const acceptedAnswers = Array.isArray(sourceAnswers)
      ? sourceAnswers.map((answer) => normalizeAnswer(fixMojibake(answer))).filter((answer) => answer.length > 0)
      : [];

    if (acceptedAnswers.length === 0) {
      return { ok: false, reason: "Fill acceptedAnswers must be a non-empty array." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      acceptedAnswers,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "short" || type === "short_answer") {
    const sourceAnswers = raw.acceptedAnswers ?? (Array.isArray(raw.answers) ? raw.answers : undefined);
    const acceptedAnswers = Array.isArray(sourceAnswers)
      ? sourceAnswers.map((answer) => normalizeAnswer(fixMojibake(answer))).filter((answer) => answer.length > 0)
      : [];

    if (acceptedAnswers.length === 0) {
      return { ok: false, reason: "Short acceptedAnswers must be a non-empty array." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      acceptedAnswers,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "mcq_multi") {
    const options = Array.isArray(raw.options) ? raw.options.map((o) => fixMojibake(o).trim()) : [];
    const sourceCorrectIndices = raw.correctIndices ?? raw.correctIndexes;
    const correctIndices = Array.isArray(sourceCorrectIndices)
      ? sourceCorrectIndices.filter((index) => Number.isInteger(index))
      : [];

    if (options.length < 2) {
      return { ok: false, reason: "MCQ multi must have at least 2 options." };
    }
    if (!options.every((option) => option.length > 0)) {
      return { ok: false, reason: "MCQ multi options must be non-empty strings." };
    }
    if (correctIndices.length === 0) {
      return { ok: false, reason: "MCQ multi correctIndices must be a non-empty integer array." };
    }
    if (new Set(correctIndices).size !== correctIndices.length) {
      return { ok: false, reason: "MCQ multi correctIndices must not contain duplicates." };
    }
    if (correctIndices.some((index) => index < 0 || index >= options.length)) {
      return { ok: false, reason: "MCQ multi correctIndices contain out-of-range index." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      options,
      correctIndices,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "numerical") {
    const answer = raw.answer ?? raw.correctNumber;
    if (typeof answer !== "number" && typeof answer !== "string") {
      return { ok: false, reason: "Numerical answer must be a number or string." };
    }
    if (typeof answer === "string" && answer.trim().length === 0) {
      return { ok: false, reason: "Numerical string answer must not be empty." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      answer: typeof answer === "string" ? answer.trim() : answer,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "match" || type === "matching") {
    const sourceA = raw.columnA ?? raw.leftItems;
    const sourceB = raw.columnB ?? raw.rightItems;
    const columnA = Array.isArray(sourceA) ? sourceA.map((item) => fixMojibake(item).trim()) : [];
    const columnB = Array.isArray(sourceB) ? sourceB.map((item) => fixMojibake(item).trim()) : [];
    let correctMatches: { aIndex: number; bIndex: number }[] = [];
    if (Array.isArray(raw.pairs)) {
      correctMatches = raw.pairs
        .filter(
          (pair) =>
            Array.isArray(pair) &&
            pair.length === 2 &&
            Number.isInteger(pair[0]) &&
            Number.isInteger(pair[1])
        )
        .map((pair) => ({ aIndex: pair[0], bIndex: pair[1] }));
    }
    if (Array.isArray(raw.correctMatches)) {
      const asArray = raw.correctMatches as unknown[];
      if (asArray.every((item) => typeof item === "number" && Number.isInteger(item))) {
        // Supports compact format: [1,3,0,2] where index is aIndex and value is bIndex.
        correctMatches = (asArray as number[]).map((bIndex, aIndex) => ({ aIndex, bIndex }));
      } else {
        correctMatches = asArray
          .filter(
            (item) =>
              typeof item === "object" &&
              item !== null &&
              Number.isInteger((item as { aIndex?: unknown }).aIndex) &&
              Number.isInteger((item as { bIndex?: unknown }).bIndex)
          )
          .map((item) => {
            const pair = item as { aIndex: number; bIndex: number };
            return { aIndex: pair.aIndex, bIndex: pair.bIndex };
          });
      }
    } else if (raw.correctMatches && typeof raw.correctMatches === "object") {
      const asMap = raw.correctMatches as Record<string, unknown>;
      correctMatches = Object.entries(asMap)
        .map(([left, right]) => {
          const leftAsIndex = Number(left);
          const rightAsIndex = typeof right === "number" ? right : Number(String(right));

          // Supports index map format: { "0": 2, "1": 0 }
          if (
            Number.isInteger(leftAsIndex) &&
            Number.isInteger(rightAsIndex) &&
            leftAsIndex >= 0 &&
            rightAsIndex >= 0
          ) {
            return { aIndex: leftAsIndex, bIndex: rightAsIndex };
          }

          // Supports text map format: { "vision": "picture of the future" }
          const leftText = String(left).trim();
          const rightText = String(right ?? "").trim();
          return {
            aIndex: columnA.findIndex((item) => item === leftText),
            bIndex: columnB.findIndex((item) => item === rightText),
          };
        })
        .filter(
          (pair) =>
            Number.isInteger(pair.aIndex) &&
            Number.isInteger(pair.bIndex) &&
            pair.aIndex >= 0 &&
            pair.bIndex >= 0
        );
    }

    if (columnA.length === 0 || columnB.length === 0) {
      return { ok: false, reason: "Match requires non-empty columnA and columnB arrays." };
    }
    if (!columnA.every((item) => item.length > 0) || !columnB.every((item) => item.length > 0)) {
      return { ok: false, reason: "Match columnA/columnB values must be non-empty strings." };
    }
    if (correctMatches.length !== columnA.length) {
      return { ok: false, reason: "Match correctMatches length must equal columnA length." };
    }

    const seenA = new Set<number>();
    const seenB = new Set<number>();
    for (const pair of correctMatches) {
      if (
        !pair ||
        !Number.isInteger(pair.aIndex) ||
        !Number.isInteger(pair.bIndex)
      ) {
        return { ok: false, reason: "Match pairs must contain integer aIndex/bIndex." };
      }
      if (pair.aIndex < 0 || pair.aIndex >= columnA.length) {
        return { ok: false, reason: "Match aIndex out of range." };
      }
      if (pair.bIndex < 0 || pair.bIndex >= columnB.length) {
        return { ok: false, reason: "Match bIndex out of range." };
      }
      if (seenA.has(pair.aIndex)) {
        return { ok: false, reason: "Match aIndex must be unique." };
      }
      if (seenB.has(pair.bIndex)) {
        return { ok: false, reason: "Match bIndex must be unique." };
      }
      seenA.add(pair.aIndex);
      seenB.add(pair.bIndex);
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      columnA,
      columnB,
      correctMatches,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "row-mcq-4x4") {
    const source = raw.correctRowAnswers;
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      return { ok: false, reason: "row-mcq-4x4 requires correctRowAnswers object." };
    }

    const requiredRows: RowLabel[] = ["A", "B", "C", "D"];
    const allowedOptions = new Set<RowOptionLabel>(["i", "ii", "iii", "iv"]);
    const correctRowAnswers = {} as Record<RowLabel, RowOptionLabel>;

    for (const row of requiredRows) {
      const value = source[row];
      if (typeof value !== "string") {
        return { ok: false, reason: `row-mcq-4x4 missing mapping for row '${row}'.` };
      }
      const normalized = fixMojibake(value).trim().toLowerCase() as RowOptionLabel;
      if (!allowedOptions.has(normalized)) {
        return { ok: false, reason: `row-mcq-4x4 row '${row}' must map to i, ii, iii, or iv.` };
      }
      correctRowAnswers[row] = normalized;
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      correctRowAnswers,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "scenario-dropdown-4x4") {
    const incomingRows = Array.isArray(raw.rows) ? raw.rows : [];
    if (incomingRows.length !== 4) {
      return { ok: false, reason: "scenario-dropdown-4x4 must have exactly 4 rows." };
    }

    const normalizedRows: {
      label: RowLabel;
      stem: string;
      options: string[];
      correctIndex: number;
    }[] = [];

    const requiredRows: RowLabel[] = ["A", "B", "C", "D"];
    const seenLabels = new Set<RowLabel>();

    for (const row of incomingRows) {
      const label = typeof row.label === "string"
        ? (fixMojibake(row.label).trim().toUpperCase() as RowLabel)
        : null;
      if (!label || !requiredRows.includes(label)) {
        return { ok: false, reason: "scenario-dropdown-4x4 row labels must be A, B, C, D." };
      }
      if (seenLabels.has(label)) {
        return { ok: false, reason: `scenario-dropdown-4x4 duplicate row label '${label}'.` };
      }
      seenLabels.add(label);

      const stem = typeof row.stem === "string" ? fixMojibake(row.stem).trim() : "";
      if (!stem) {
        return { ok: false, reason: `scenario-dropdown-4x4 row '${label}' requires a non-empty stem.` };
      }

      const options = Array.isArray(row.options) ? row.options.map((item) => fixMojibake(String(item)).trim()) : [];
      if (options.length !== 4) {
        return { ok: false, reason: `scenario-dropdown-4x4 row '${label}' must have exactly 4 options.` };
      }
      if (!options.every((option) => option.length > 0)) {
        return { ok: false, reason: `scenario-dropdown-4x4 row '${label}' options must be non-empty strings.` };
      }

      if (typeof row.correctIndex !== "number" || !Number.isInteger(row.correctIndex)) {
        return { ok: false, reason: `scenario-dropdown-4x4 row '${label}' correctIndex must be an integer.` };
      }
      if (row.correctIndex < 0 || row.correctIndex > 3) {
        return { ok: false, reason: `scenario-dropdown-4x4 row '${label}' correctIndex must be between 0 and 3.` };
      }

      normalizedRows.push({
        label,
        stem,
        options,
        correctIndex: row.correctIndex,
      });
    }

    if (seenLabels.size !== requiredRows.length || requiredRows.some((label) => !seenLabels.has(label))) {
      return { ok: false, reason: "scenario-dropdown-4x4 rows must include labels A, B, C, D exactly once." };
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty: "hard",
      priority: "high",
      lecture,
      prompt,
      rows: normalizedRows.sort((a, b) => requiredRows.indexOf(a.label) - requiredRows.indexOf(b.label)),
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  if (type === "cloze") {
    const passage = raw.passage ? fixMojibake(raw.passage).trim() : prompt;
    const answers = raw.answers && !Array.isArray(raw.answers) ? raw.answers : {};
    const blankIds = Array.from(passage.matchAll(/{{\s*([a-zA-Z0-9_-]+)\s*}}/g)).map((match) => match[1]);
    const uniqueBlankIds = Array.from(new Set(blankIds));

    if (uniqueBlankIds.length === 0) {
      return { ok: false, reason: "Cloze passage must include at least one {{blankId}} placeholder." };
    }

    const normalizedAnswers: Record<string, string[]> = {};
    for (const blankId of uniqueBlankIds) {
      const accepted = answers[blankId];
      if (!Array.isArray(accepted)) {
        return { ok: false, reason: `Cloze answers missing array for '${blankId}'.` };
      }
      const cleaned = accepted.map((answer) => normalizeAnswer(fixMojibake(String(answer)))).filter(Boolean);
      if (cleaned.length === 0) {
        return { ok: false, reason: `Cloze answers for '${blankId}' must not be empty.` };
      }
      normalizedAnswers[blankId] = cleaned;
    }

    const normalized: NormalizedQuestion = {
      courseId,
      type,
      difficulty,
      priority,
      lecture,
      prompt,
      passage,
      answers: normalizedAnswers,
      explanation,
    };

    return { ok: true as const, data: normalized };
  }

  return { ok: false, reason: `Unsupported type '${raw.type}'.` };
}

async function readQuestionsFile(filePath: string): Promise<RawQuestion[]> {
  const rawText = await readFile(filePath, "utf-8");
  const parsed = JSON.parse(rawText) as RawQuestion[] | { questions: RawQuestion[] };

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (parsed && Array.isArray(parsed.questions)) {
    return parsed.questions;
  }

  throw new Error(`Invalid JSON format in ${filePath}. Expected an array.`);
}

async function loadFiles(courseArg: string) {
  if (courseArg === "ALL") {
    const files = await readdir(QUESTIONS_DIR);
    return files
      .filter((file) => file.toLowerCase().endsWith(".json"))
      .map((file) => path.join(QUESTIONS_DIR, file));
  }

  return [path.join(QUESTIONS_DIR, `${courseArg}.json`)];
}

type FirebaseDeps = {
  initializeApp: typeof import("firebase/app").initializeApp;
  getAuth: typeof import("firebase/auth").getAuth;
  signInWithEmailAndPassword: typeof import("firebase/auth").signInWithEmailAndPassword;
  getFirestore: typeof import("firebase/firestore").getFirestore;
  addDoc: typeof import("firebase/firestore").addDoc;
  collection: typeof import("firebase/firestore").collection;
  doc: typeof import("firebase/firestore").doc;
  serverTimestamp: typeof import("firebase/firestore").serverTimestamp;
  writeBatch: typeof import("firebase/firestore").writeBatch;
  auth: import("firebase/auth").Auth;
  db: import("firebase/firestore").Firestore;
};

async function getFirebaseDeps(): Promise<FirebaseDeps> {
  const [
    { initializeApp },
    { getAuth, signInWithEmailAndPassword },
    { getFirestore, addDoc, collection, doc, serverTimestamp, writeBatch },
  ] =
    await Promise.all([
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
    throw new Error("Missing Firebase config env vars for import.");
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  return {
    initializeApp,
    getAuth,
    signInWithEmailAndPassword,
    getFirestore,
    addDoc,
    collection,
    doc,
    serverTimestamp,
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

async function main() {
  await loadEnvFromFile();
  const courseArg = parseCourseArg();
  const dryRun = isDryRun();
  const reportInvalid = shouldReportInvalid();
  const files = await loadFiles(courseArg);

  if (files.length === 0) {
    throw new Error("No JSON files found in seed/questions.");
  }

  const firebase = dryRun ? null : await getFirebaseDeps();
  if (!dryRun && firebase) {
    await signInImporter(firebase);
  }

  let inserted = 0;
  let skipped = 0;
  const pendingWrites: Record<string, unknown>[] = [];

  for (const filePath of files) {
    const courseId = courseArg === "ALL"
      ? path.basename(filePath, ".json").toUpperCase()
      : courseArg;
    const questions = await readQuestionsFile(filePath);

    for (const [index, raw] of questions.entries()) {
      const result = validateQuestion(raw, courseId);
      if (!result.ok) {
        skipped += 1;
        if (reportInvalid) {
          const fileName = path.basename(filePath);
          console.warn(`[${fileName} #${index + 1}] ${result.reason}`);
        }
        continue;
      }

      if (!dryRun && firebase) {
        const payload = {
          ...result.data,
          createdAt: firebase.serverTimestamp(),
        };
        if (!payload.explanation) {
          delete payload.explanation;
        }
        if (!payload.difficulty) {
          delete payload.difficulty;
        }
        if (!payload.priority) {
          delete payload.priority;
        }
        pendingWrites.push(removeUndefinedValues(payload));
      }
      inserted += 1;
    }
  }

  if (!dryRun && firebase && pendingWrites.length > 0) {
    const questionsRef = firebase.collection(firebase.db, "questions");
    for (let start = 0; start < pendingWrites.length; start += 450) {
      const batch = firebase.writeBatch(firebase.db);
      const chunk = pendingWrites.slice(start, start + 450);
      chunk.forEach((payload) => {
        batch.set(firebase.doc(questionsRef), payload);
      });
      await batch.commit();
      console.log(`Committed ${Math.min(start + chunk.length, pendingWrites.length)} of ${pendingWrites.length} questions.`);
    }
  }

  const label = dryRun ? "Validation complete" : "Import complete";
  console.log(`${label}. Inserted: ${inserted}. Skipped invalid: ${skipped}.`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Import failed:", error.message ?? error);
  process.exit(1);
});
