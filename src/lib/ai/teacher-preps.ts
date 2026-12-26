import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { schoolUuidBySlug } from "@/lib/ai/schools";
import type { TeacherPrep, TeacherPrepKind, TeacherPrepSummary } from "@/lib/ai/teacher-prep-types";
import type { AiReply, TeacherPack } from "@/lib/ai/types";
import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-teacher-preps.json");
const MAX_PREPS = 60;

type StoredPrep = TeacherPrep & {
  accountId: string;
  schoolId: string;
};

type Store = { preps: StoredPrep[] };

const KINDS: TeacherPrepKind[] = ["interrogation", "dictee", "lecon", "quiz", "correction"];

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { preps: Array.isArray(parsed.preps) ? parsed.preps : [] };
  } catch {
    return { preps: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

function clip(value: unknown, max = 4000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function clipList(value: unknown, maxItems = 12, max = 400) {
  return Array.isArray(value) ? value.map((item) => clip(item, max)).filter(Boolean).slice(0, maxItems) : [];
}

function sanitizePack(value: unknown): TeacherPack | undefined {
  if (!value || typeof value !== "object") return undefined;
  const pack = value as Partial<TeacherPack>;
  return {
    title: clip(pack.title, 160) || "Proposition pédagogique",
    questions: clipList(pack.questions),
    exercises: clipList(pack.exercises),
    rubric: clipList(pack.rubric),
    answers: clipList(pack.answers, 12, 800),
    pedagogy: clipList(pack.pedagogy),
  };
}

function sanitizeReply(value: unknown): AiReply | null {
  if (!value || typeof value !== "object") return null;
  const reply = value as Partial<AiReply>;
  const text = clip(reply.reply, 4000);
  if (!text) return null;
  return {
    module: "teacher",
    reply: text,
    steps: clipList(reply.steps),
    formula: clip(reply.formula, 240) || undefined,
    example: clip(reply.example, 1200) || undefined,
    quiz: reply.quiz,
    correction: reply.correction,
    dictation: reply.dictation,
    pack: sanitizePack(reply.pack),
    illustration: reply.illustration,
    sources: [],
    provider: reply.provider === "funza-model" ? "funza-model" : "funza-local",
    followUps: clipList(reply.followUps, 6, 160),
    disclaimer: clip(reply.disclaimer, 240) || undefined,
    audioText: clip(reply.audioText, 4000) || undefined,
  };
}

function presentSummary(prep: StoredPrep): TeacherPrepSummary {
  return {
    id: prep.id,
    title: prep.title,
    subject: prep.subject,
    grade: prep.grade,
    kind: prep.kind,
    validated: prep.validated,
    createdAt: prep.createdAt,
    updatedAt: prep.updatedAt,
  };
}

function owned(store: Store, accountId: string, schoolId: string) {
  return store.preps.filter((item) => item.accountId === accountId && item.schoolId === schoolId);
}

function titleFrom(reply: AiReply, subject: string, grade: string) {
  return clip(reply.pack?.title || reply.dictation?.title || reply.quiz?.title, 160) || `${subject} · ${grade}`;
}

type PrepRow = {
  id: string;
  user_id: string;
  school_id: string;
  title: string;
  subject: string;
  grade: string;
  kind: TeacherPrepKind;
  prompt: string;
  reply: AiReply;
  validated: boolean;
  created_at: string;
  updated_at: string;
};

function summaryFromPrep(row: PrepRow): TeacherPrepSummary {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    grade: row.grade,
    kind: row.kind,
    validated: row.validated,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function remoteSchoolId(schoolSlug: string) {
  const uuid = await schoolUuidBySlug(schoolSlug);
  if (!uuid) throw new Error("École inconnue.");
  return uuid;
}

async function trimRemotePreps(accountId: string, schoolUuid: string) {
  const { data } = await supabaseAdmin()
    .from("funza_ai_teacher_preps")
    .select("id")
    .eq("user_id", accountId)
    .eq("school_id", schoolUuid)
    .order("updated_at", { ascending: false });
  const extra = (data ?? []).slice(MAX_PREPS).map((row) => row.id);
  if (!extra.length) return;
  await supabaseAdmin().from("funza_ai_teacher_preps").delete().in("id", extra);
}

async function listRemotePreps(accountId: string, schoolId: string) {
  const schoolUuid = await remoteSchoolId(schoolId);
  const { data, error } = await supabaseAdmin()
    .from("funza_ai_teacher_preps")
    .select("id, user_id, school_id, title, subject, grade, kind, prompt, reply, validated, created_at, updated_at")
    .eq("user_id", accountId)
    .eq("school_id", schoolUuid)
    .order("updated_at", { ascending: false })
    .limit(MAX_PREPS);
  if (error) throw new Error(error.message);
  return ((data ?? []) as PrepRow[]).map(summaryFromPrep);
}

async function remotePrepForAccount(accountId: string, schoolId: string, prepId: string) {
  const schoolUuid = await remoteSchoolId(schoolId);
  const { data, error } = await supabaseAdmin()
    .from("funza_ai_teacher_preps")
    .select("id, user_id, school_id, title, subject, grade, kind, prompt, reply, validated, created_at, updated_at")
    .eq("id", prepId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as PrepRow;
  if (row.user_id !== accountId || row.school_id !== schoolUuid) return "forbidden" as const;
  const reply = sanitizeReply(row.reply);
  if (!reply) return null;
  return {
    ...summaryFromPrep(row),
    prompt: row.prompt,
    reply,
  } satisfies TeacherPrep;
}

export type TeacherPrepStat = {
  accountId: string;
  schoolId: string;
  subject: string;
  kind: TeacherPrepKind;
  validated: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function listAllTeacherPrepStats(): Promise<TeacherPrepStat[]> {
  if (supabaseConfigured()) {
    const { data, error } = await supabaseAdmin()
      .from("funza_ai_teacher_preps")
      .select("user_id, school_id, subject, kind, validated, created_at, updated_at");
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      accountId: row.user_id as string,
      schoolId: row.school_id as string,
      subject: (row.subject as string) || "Mathématiques",
      kind: KINDS.includes(row.kind as TeacherPrepKind) ? (row.kind as TeacherPrepKind) : "lecon",
      validated: Boolean(row.validated),
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    }));
  }

  const store = await readStore();
  return store.preps.map((prep) => ({
    accountId: prep.accountId,
    schoolId: prep.schoolId,
    subject: prep.subject,
    kind: prep.kind,
    validated: prep.validated,
    createdAt: prep.createdAt,
    updatedAt: prep.updatedAt,
  }));
}

export async function listTeacherPreps(accountId: string, schoolId: string) {
  if (supabaseConfigured()) return listRemotePreps(accountId, schoolId);
  const store = await readStore();
  return owned(store, accountId, schoolId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map(presentSummary);
}

export async function teacherPrepForAccount(accountId: string, schoolId: string, prepId: string) {
  if (supabaseConfigured()) return remotePrepForAccount(accountId, schoolId, prepId);
  const store = await readStore();
  const prep = store.preps.find((item) => item.id === prepId);
  if (!prep) return null;
  if (prep.accountId !== accountId || prep.schoolId !== schoolId) return "forbidden" as const;
  return {
    ...presentSummary(prep),
    prompt: prep.prompt,
    reply: prep.reply,
  } satisfies TeacherPrep;
}

export async function createTeacherPrep(
  accountId: string,
  schoolId: string,
  input: { subject?: string; grade?: string; kind?: string; prompt?: string; reply?: unknown; validated?: boolean },
) {
  const reply = sanitizeReply(input.reply);
  if (!reply) throw new Error("Préparation vide.");
  if (supabaseConfigured()) {
    const schoolUuid = await remoteSchoolId(schoolId);
    const now = new Date().toISOString();
    const subject = clip(input.subject, 40) || "Mathématiques";
    const grade = clip(input.grade, 40) || "5e Secondaire";
    const kind = KINDS.includes(input.kind as TeacherPrepKind) ? (input.kind as TeacherPrepKind) : "interrogation";
    const inserted = await supabaseAdmin()
      .from("funza_ai_teacher_preps")
      .insert({
        user_id: accountId,
        school_id: schoolUuid,
        title: titleFrom(reply, subject, grade),
        subject,
        grade,
        kind,
        prompt: clip(input.prompt, 2000),
        reply,
        validated: Boolean(input.validated),
        created_at: now,
        updated_at: now,
      })
      .select("id, user_id, school_id, title, subject, grade, kind, prompt, reply, validated, created_at, updated_at")
      .single();
    if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "Préparation impossible.");
    await trimRemotePreps(accountId, schoolUuid);
    const row = inserted.data as PrepRow;
    return {
      ...summaryFromPrep(row),
      prompt: row.prompt,
      reply,
    } satisfies TeacherPrep;
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const subject = clip(input.subject, 40) || "Mathématiques";
  const grade = clip(input.grade, 40) || "5e Secondaire";
  const kind = KINDS.includes(input.kind as TeacherPrepKind) ? (input.kind as TeacherPrepKind) : "interrogation";
  const prep: StoredPrep = {
    id: randomUUID(),
    accountId,
    schoolId,
    title: titleFrom(reply, subject, grade),
    subject,
    grade,
    kind,
    prompt: clip(input.prompt, 2000),
    reply,
    validated: Boolean(input.validated),
    createdAt: now,
    updatedAt: now,
  };
  const others = store.preps.filter((item) => item.accountId !== accountId);
  const mine = owned(store, accountId, schoolId)
    .concat(prep)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, MAX_PREPS);
  await writeStore({ preps: [...others, ...mine] });
  return {
    ...presentSummary(prep),
    prompt: prep.prompt,
    reply: prep.reply,
  } satisfies TeacherPrep;
}

export async function saveTeacherPrep(
  accountId: string,
  schoolId: string,
  prepId: string,
  input: { subject?: string; grade?: string; kind?: string; prompt?: string; reply?: unknown; validated?: boolean },
) {
  if (supabaseConfigured()) {
    const current = await remotePrepForAccount(accountId, schoolId, prepId);
    if (!current || current === "forbidden") return current;
    const reply = sanitizeReply(input.reply) ?? current.reply;
    const subject = clip(input.subject, 40) || current.subject;
    const grade = clip(input.grade, 40) || current.grade;
    const updated = await supabaseAdmin()
      .from("funza_ai_teacher_preps")
      .update({
        subject,
        grade,
        kind: KINDS.includes(input.kind as TeacherPrepKind) ? (input.kind as TeacherPrepKind) : current.kind,
        prompt: clip(input.prompt, 2000) || current.prompt,
        reply,
        title: titleFrom(reply, subject, grade),
        validated: typeof input.validated === "boolean" ? input.validated : current.validated,
        updated_at: new Date().toISOString(),
      })
      .eq("id", prepId)
      .eq("user_id", accountId)
      .select("id, user_id, school_id, title, subject, grade, kind, prompt, reply, validated, created_at, updated_at")
      .single();
    if (updated.error || !updated.data) throw new Error(updated.error?.message || "Préparation impossible à enregistrer.");
    const row = updated.data as PrepRow;
    return {
      ...summaryFromPrep(row),
      prompt: row.prompt,
      reply,
    } satisfies TeacherPrep;
  }

  const store = await readStore();
  const current = store.preps.find((item) => item.id === prepId);
  if (!current) return null;
  if (current.accountId !== accountId || current.schoolId !== schoolId) return "forbidden" as const;
  const reply = sanitizeReply(input.reply) ?? current.reply;
  const subject = clip(input.subject, 40) || current.subject;
  const grade = clip(input.grade, 40) || current.grade;
  const next: StoredPrep = {
    ...current,
    subject,
    grade,
    kind: KINDS.includes(input.kind as TeacherPrepKind) ? (input.kind as TeacherPrepKind) : current.kind,
    prompt: clip(input.prompt, 2000) || current.prompt,
    reply,
    title: titleFrom(reply, subject, grade),
    validated: typeof input.validated === "boolean" ? input.validated : current.validated,
    updatedAt: new Date().toISOString(),
  };
  await writeStore({
    preps: store.preps.map((item) => (item.id === prepId ? next : item)),
  });
  return {
    ...presentSummary(next),
    prompt: next.prompt,
    reply: next.reply,
  } satisfies TeacherPrep;
}
