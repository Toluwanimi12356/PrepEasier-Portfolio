import { readFile, readdir, writeFile } from "fs/promises";
import path from "path";

type QuestionType = "mcq" | "tf" | "fill";

type RawQuestion = {
  type: QuestionType | string;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  explanation?: string;
  [key: string]: unknown;
};

type QuestionFile = RawQuestion[] | { questions: RawQuestion[] };

const QUESTIONS_DIR = path.join(process.cwd(), "seed", "questions");

const WEAK_DISTRACTORS = new Set(
  [
    "efficiency",
    "profits",
    "stability",
    "competition",
    "popularity",
    "talent",
    "secretly",
    "privately",
    "public applause",
    "celebrity status",
    "personal luxury",
  ].map((item) => item.toLowerCase())
);

const STOPWORDS = new Set(
  [
    "the",
    "a",
    "an",
    "and",
    "or",
    "to",
    "of",
    "in",
    "on",
    "for",
    "with",
    "is",
    "are",
    "was",
    "were",
    "be",
    "by",
    "that",
    "this",
    "these",
    "those",
    "from",
    "as",
    "at",
    "it",
    "its",
    "into",
    "about",
    "what",
    "who",
    "why",
    "how",
    "when",
    "where",
  ].map((item) => item.toLowerCase())
);

function parseCourseArg() {
  const courseArg = process.argv.find((arg) => arg.startsWith("--course="));
  if (!courseArg) {
    return "ALL";
  }
  const value = courseArg.split("=")[1]?.trim();
  if (!value) {
    throw new Error("Invalid --course argument. Use --course=ALL or --course=TMC511");
  }
  return value.toUpperCase();
}

function isDryRun() {
  return process.argv.includes("--dry-run");
}

async function readQuestionsFile(filePath: string): Promise<RawQuestion[]> {
  const rawText = await readFile(filePath, "utf-8");
  const parsed = JSON.parse(rawText) as QuestionFile;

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

type PoolItem = { text: string; keywords: Set<string> };

function extractKeywords(text: string) {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
  return new Set(cleaned);
}

function buildPool(questions: RawQuestion[]) {
  const pool: PoolItem[] = [];
  for (const question of questions) {
    if (question.type !== "mcq") {
      continue;
    }
    const options = question.options ?? [];
    const correctIndex = question.correctIndex ?? -1;
    if (correctIndex >= 0 && correctIndex < options.length) {
      const text = options[correctIndex];
      pool.push({ text, keywords: extractKeywords(text) });
    }
  }
  const seen = new Set<string>();
  return pool.filter((item) => {
    const normalized = item.text.trim();
    if (!normalized || seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}

function shouldReplace(option: string) {
  const normalized = option.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  return WEAK_DISTRACTORS.has(normalized);
}

function pickReplacement(
  pool: PoolItem[],
  taken: Set<string>,
  correct: string,
  cursor: { index: number },
  preferKeywords: Set<string>
) {
  const scored: PoolItem[] = [];
  for (const item of pool) {
    if (!item.text) {
      continue;
    }
    if (item.text === correct) {
      continue;
    }
    if (taken.has(item.text)) {
      continue;
    }
    const overlap = [...item.keywords].some((word) => preferKeywords.has(word));
    if (overlap) {
      scored.push(item);
    }
  }

  if (scored.length > 0) {
    const picked = scored[cursor.index % scored.length];
    cursor.index += 1;
    return picked.text;
  }

  for (let tries = 0; tries < pool.length; tries += 1) {
    const candidate = pool[cursor.index % pool.length];
    cursor.index += 1;
    if (!candidate?.text) {
      continue;
    }
    if (candidate.text === correct) {
      continue;
    }
    if (taken.has(candidate.text)) {
      continue;
    }
    return candidate.text;
  }
  return null;
}

async function main() {
  const courseArg = parseCourseArg();
  const dryRun = isDryRun();
  const files = await loadFiles(courseArg);

  let totalFiles = 0;
  let totalQuestions = 0;
  let totalMcq = 0;
  let totalReplaced = 0;

  for (const filePath of files) {
    const questions = await readQuestionsFile(filePath);
    const pool = buildPool(questions);
    const cursor = { index: 0 };

    let replaced = 0;
    let mcqCount = 0;

    for (const question of questions) {
      if (question.type !== "mcq") {
        continue;
      }
      mcqCount += 1;
      const options = question.options ?? [];
      const correctIndex = question.correctIndex ?? -1;
      if (correctIndex < 0 || correctIndex >= options.length) {
        continue;
      }
      const correct = options[correctIndex];
      const taken = new Set<string>(options);
      const promptKeywords = extractKeywords(question.prompt ?? "");

      for (let i = 0; i < options.length; i += 1) {
        if (i === correctIndex) {
          continue;
        }
        const option = options[i];
        if (!shouldReplace(option)) {
          continue;
        }
        const replacement = pickReplacement(
          pool,
          taken,
          correct,
          cursor,
          promptKeywords
        );
        if (!replacement) {
          continue;
        }
        options[i] = replacement;
        taken.add(replacement);
        replaced += 1;
      }
      question.options = options;
    }

    if (!dryRun) {
      await writeFile(
        filePath,
        `${JSON.stringify(questions, null, 2)}\n`,
        "utf-8"
      );
    }

    totalFiles += 1;
    totalQuestions += questions.length;
    totalMcq += mcqCount;
    totalReplaced += replaced;

    console.log(
      `${path.basename(filePath)}: MCQ ${mcqCount}, replaced ${replaced} distractors`
    );
  }

  console.log(
    `Done. Files: ${totalFiles}. Questions: ${totalQuestions}. MCQ: ${totalMcq}. Replacements: ${totalReplaced}.`
  );
}

main().catch((error) => {
  console.error("Harden distractors failed:", error.message ?? error);
  process.exit(1);
});
