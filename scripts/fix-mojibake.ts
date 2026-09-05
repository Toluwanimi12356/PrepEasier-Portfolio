import { readFile, readdir, writeFile } from "fs/promises";
import path from "path";

const QUESTIONS_DIR = path.join(process.cwd(), "seed", "questions");

const SUSPICIOUS_CHARS = /[\u00c2\u00c3\u00e2\u00ef\ufffd]/g;
const CONTROL_CHARS = /[\u0080-\u009f]/g;

function scoreText(value: string) {
  const suspicious = value.match(SUSPICIOUS_CHARS)?.length ?? 0;
  const controls = value.match(CONTROL_CHARS)?.length ?? 0;
  return suspicious * 2 + controls * 3;
}

function decodeLatin1Utf8(value: string) {
  return Buffer.from(value, "latin1").toString("utf8");
}

function fixMojibake(value: string) {
  if (!value) {
    return value;
  }

  let current = value;
  let currentScore = scoreText(current);

  for (let i = 0; i < 3; i += 1) {
    const candidate = decodeLatin1Utf8(current);
    const candidateScore = scoreText(candidate);
    if (candidateScore >= currentScore) {
      break;
    }
    current = candidate;
    currentScore = candidateScore;
  }

  return current;
}

function walkFix(input: unknown): unknown {
  if (typeof input === "string") {
    return fixMojibake(input);
  }
  if (Array.isArray(input)) {
    return input.map(walkFix);
  }
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      out[key] = walkFix(value);
    }
    return out;
  }
  return input;
}

async function main() {
  const files = (await readdir(QUESTIONS_DIR)).filter((file) => file.toLowerCase().endsWith(".json"));
  if (files.length === 0) {
    throw new Error("No JSON files found in seed/questions.");
  }

  for (const file of files) {
    const filePath = path.join(QUESTIONS_DIR, file);
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    const fixed = walkFix(parsed);
    await writeFile(filePath, `${JSON.stringify(fixed, null, 2)}\n`, "utf-8");
    console.log(`Fixed mojibake in ${file}`);
  }
}

main().catch((error) => {
  console.error("Fix failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
