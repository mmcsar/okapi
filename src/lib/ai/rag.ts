import { CURRICULUM, type CurriculumChunk } from "@/lib/ai/curriculum";
import type { RagHit } from "@/lib/ai/types";

const SYNONYMS: Record<string, string[]> = {
  equation: ["equation", "inconnue", "algebre", "resoudre", "degre"],
  ohm: ["ohm", "tension", "resistance", "intensite", "volt"],
  fraction: ["fraction", "numerateur", "denominateur"],
  pourcentage: ["pourcentage", "pourcent", "remise"],
  dictee: ["dictee", "orthographe", "accord"],
  dissertation: ["dissertation", "problematique", "plan"],
  anglais: ["anglais", "english", "grammar"],
  cellule: ["cellule", "biologie", "photosynthese"],
  geographie: ["geographie", "fleuve", "province", "climat", "katanga"],
  biologie: ["biologie", "cellule", "photosynthese", "noyau"],
};

const STOP = new Set([
  "explique",
  "comment",
  "faire",
  "quoi",
  "dans",
  "pour",
  "avec",
  "cette",
  "plus",
  "moins",
  "aide",
  "peux",
  "veux",
  "moi",
  "une",
  "des",
  "les",
  "est",
  "sur",
  "pas",
  "que",
  "qui",
]);

const MIN_SCORE = 3;

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

function tokens(text: string) {
  return normalize(text)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP.has(token));
}

function expandTokens(queryTokens: string[]) {
  const extra: string[] = [];
  for (const token of queryTokens) {
    for (const [key, values] of Object.entries(SYNONYMS)) {
      if (token === key || values.includes(token)) extra.push(key, ...values);
    }
  }
  return [...new Set([...queryTokens, ...extra])];
}

function scoreChunk(chunk: CurriculumChunk, queryTokens: string[], query: string, subject?: string, grade?: string) {
  const hay = normalize(`${chunk.title} ${chunk.subject} ${chunk.grade} ${chunk.tags.join(" ")} ${chunk.content}`);
  let lexical = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) lexical += chunk.tags.includes(token) ? 3 : 1;
  }
  const title = normalize(chunk.title);
  if (title && normalize(query).includes(title)) lexical += 8;
  for (const tag of chunk.tags) {
    if (queryTokens.includes(normalize(tag))) lexical += 2;
  }
  if (lexical <= 0) return 0;
  let score = lexical;
  if (subject && normalize(chunk.subject).includes(normalize(subject))) score += 4;
  if (grade && normalize(chunk.grade).includes(normalize(grade).slice(0, 4))) score += 2;
  return score;
}

function visibleToSchool(chunk: { schoolId?: string | null }, schoolId?: string) {
  return !chunk.schoolId || chunk.schoolId === schoolId;
}

export function searchCurriculum(
  query: string,
  opts?: { subject?: string; grade?: string; schoolId?: string; limit?: number },
): RagHit[] {
  const library = CURRICULUM.filter((chunk) => visibleToSchool(chunk, opts?.schoolId));
  const queryTokens = expandTokens(tokens(query));
  if (!queryTokens.length) return [];

  return library
    .map((chunk) => ({
      chunk,
      score: scoreChunk(chunk, queryTokens, query, opts?.subject, opts?.grade),
    }))
    .filter((row) => row.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts?.limit ?? 6)
    .map(({ chunk, score }) => ({
      id: chunk.id,
      title: chunk.title,
      subject: chunk.subject,
      grade: chunk.grade,
      excerpt: chunk.content,
      score,
    }));
}
