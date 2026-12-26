import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

export type SubjectProgress = {
  seen: number;
  score: number;
};

export type FunzaProgress = {
  accountId: string;
  lessons: number;
  exercises: number;
  corrections: number;
  examBest: number | null;
  examAttempts: number;
  subjects: Record<string, SubjectProgress>;
  updatedAt: string;
};

export type ProgressEvent = {
  kind: "lesson" | "exercise" | "correction" | "exam";
  subject?: string;
  score?: number;
  maxScore?: number;
};

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-progress.json");

const SUBJECTS = ["Mathématiques", "Physique", "Chimie", "Français", "Histoire", "Géographie", "Biologie", "Anglais", "Culture générale", "Dissertation"];

type Store = { progress: FunzaProgress[] };

function emptyProgress(accountId: string): FunzaProgress {
  return {
    accountId,
    lessons: 0,
    exercises: 0,
    corrections: 0,
    examBest: null,
    examAttempts: 0,
    subjects: Object.fromEntries(SUBJECTS.map((subject) => [subject, { seen: 0, score: 0 }])),
    updatedAt: new Date().toISOString(),
  };
}

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { progress: Array.isArray(parsed.progress) ? parsed.progress : [] };
  } catch {
    return { progress: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

function normalizeSubject(subject?: string) {
  const text = (subject ?? "").toLowerCase();
  if (text.includes("math")) return "Mathématiques";
  if (text.includes("phys")) return "Physique";
  if (text.includes("chim")) return "Chimie";
  if (text.includes("fran")) return "Français";
  if (text.includes("hist")) return "Histoire";
  if (text.includes("geo") || text.includes("géo")) return "Géographie";
  if (text.includes("bio")) return "Biologie";
  if (text.includes("angl") || text.includes("english")) return "Anglais";
  if (text.includes("culture générale") || text.includes("culture generale") || text.startsWith("culture")) return "Culture générale";
  if (text.includes("dissert")) return "Dissertation";
  return "Mathématiques";
}

function applyProgressEvent(current: FunzaProgress, event: ProgressEvent) {
  const subjectName = normalizeSubject(event.subject);
  const subject = current.subjects[subjectName] ?? { seen: 0, score: 0 };

  if (event.kind === "lesson") {
    current.lessons += 1;
    subject.seen += 1;
    subject.score += 45;
  }
  if (event.kind === "exercise") {
    current.exercises += 1;
    subject.seen += 1;
    subject.score += event.score ?? 80;
  }
  if (event.kind === "correction") {
    current.corrections += 1;
    const maxScore = event.maxScore && event.maxScore > 0 ? event.maxScore : 20;
    const ratio = Math.max(0, Math.min(1, (event.score ?? 0) / maxScore));
    subject.seen += 1;
    subject.score += Math.round(ratio * 100);
    if (ratio >= 0.6) current.exercises += 1;
  }
  if (event.kind === "exam") {
    current.examAttempts += 1;
    const maxScore = event.maxScore && event.maxScore > 0 ? event.maxScore : 1;
    const percent = Math.round(((event.score ?? 0) / maxScore) * 100);
    current.examBest = current.examBest === null ? percent : Math.max(current.examBest, percent);
  }

  current.subjects[subjectName] = subject;
  current.updatedAt = new Date().toISOString();
}

function withSubjects(progress: FunzaProgress): FunzaProgress {
  const subjects: Record<string, SubjectProgress> = {};
  for (const subject of SUBJECTS) {
    subjects[subject] = progress.subjects[subject] ?? { seen: 0, score: 0 };
  }
  return { ...progress, subjects };
}

export function progressPercent(progress: FunzaProgress) {
  const lessonPart = Math.min(40, progress.lessons * 4);
  const exercisePart = Math.min(30, progress.exercises * 5);
  const correctionPart = Math.min(15, progress.corrections * 3);
  const examPart = progress.examBest === null ? 0 : Math.round((progress.examBest / 100) * 15);
  return Math.min(100, lessonPart + exercisePart + correctionPart + examPart);
}

export function subjectPercent(subject: SubjectProgress) {
  if (!subject.seen) return 0;
  return Math.min(100, Math.round(subject.score / subject.seen));
}

type ProgressRow = {
  user_id: string;
  school_id: string;
  lessons: number;
  exercises: number;
  corrections: number;
  exam_best: number | null;
  exam_attempts: number;
  subjects: Record<string, SubjectProgress> | null;
  updated_at: string;
};

async function remoteSchoolIdForAccount(accountId: string) {
  const { data, error } = await supabaseAdmin().from("funza_ai_accounts").select("school_id").eq("user_id", accountId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.school_id as string | undefined) ?? null;
}

function progressFromRow(accountId: string, row: ProgressRow | null): FunzaProgress {
  if (!row) return emptyProgress(accountId);
  return withSubjects({
    accountId,
    lessons: row.lessons ?? 0,
    exercises: row.exercises ?? 0,
    corrections: row.corrections ?? 0,
    examBest: row.exam_best,
    examAttempts: row.exam_attempts ?? 0,
    subjects: row.subjects ?? {},
    updatedAt: row.updated_at,
  });
}

async function remoteProgressForAccount(accountId: string) {
  const schoolId = await remoteSchoolIdForAccount(accountId);
  if (!schoolId) return emptyProgress(accountId);
  const { data, error } = await supabaseAdmin()
    .from("funza_ai_progress")
    .select("user_id, school_id, lessons, exercises, corrections, exam_best, exam_attempts, subjects, updated_at")
    .eq("user_id", accountId)
    .eq("school_id", schoolId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return progressFromRow(accountId, (data as ProgressRow | null) ?? null);
}

async function saveRemoteProgress(accountId: string, schoolId: string, progress: FunzaProgress) {
  const { error } = await supabaseAdmin().from("funza_ai_progress").upsert({
    user_id: accountId,
    school_id: schoolId,
    lessons: progress.lessons,
    exercises: progress.exercises,
    corrections: progress.corrections,
    exam_best: progress.examBest,
    exam_attempts: progress.examAttempts,
    subjects: progress.subjects,
    updated_at: progress.updatedAt,
  });
  if (error) throw new Error(error.message);
}

export async function listAllProgress(): Promise<FunzaProgress[]> {
  if (supabaseConfigured()) {
    const { data, error } = await supabaseAdmin()
      .from("funza_ai_progress")
      .select("user_id, school_id, lessons, exercises, corrections, exam_best, exam_attempts, subjects, updated_at");
    if (error) throw new Error(error.message);
    return ((data ?? []) as ProgressRow[]).map((row) => progressFromRow(row.user_id, row));
  }
  const store = await readStore();
  return store.progress.map(withSubjects);
}

export async function progressForAccount(accountId: string) {
  if (supabaseConfigured()) return remoteProgressForAccount(accountId);
  const store = await readStore();
  const current = store.progress.find((item) => item.accountId === accountId);
  return withSubjects(current ?? emptyProgress(accountId));
}

export async function recordProgress(accountId: string, event: ProgressEvent) {
  if (supabaseConfigured()) {
    const schoolId = await remoteSchoolIdForAccount(accountId);
    if (!schoolId) throw new Error("Compte introuvable.");
    const current = await remoteProgressForAccount(accountId);
    applyProgressEvent(current, event);
    await saveRemoteProgress(accountId, schoolId, current);
    return current;
  }

  const store = await readStore();
  const current = withSubjects(store.progress.find((item) => item.accountId === accountId) ?? emptyProgress(accountId));
  applyProgressEvent(current, event);

  const next = store.progress.filter((item) => item.accountId !== accountId);
  next.push(current);
  await writeStore({ progress: next });
  return current;
}

export function parseScore(value?: string) {
  const match = value?.match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  return {
    score: Number(match[1].replace(",", ".")),
    maxScore: Number(match[2].replace(",", ".")),
  };
}
