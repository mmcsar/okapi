import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import type { FunzaChatItem, FunzaConversation, FunzaConversationSummary } from "@/lib/ai/conversation-types";
import { schoolUuidBySlug } from "@/lib/ai/schools";
import type { AiCorrection, AiCorrectionItem, AiDictation, AiIllustration, AiQuiz, AiQuizQuestion, AiReply } from "@/lib/ai/types";
import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-conversations.json");
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES = 80;
const MAX_TEXT = 8000;
const MAX_ILLUSTRATION = 400_000;

type StoredConversation = FunzaConversation & {
  accountId: string;
  schoolId: string;
  module: "tutor";
};

type Store = { conversations: StoredConversation[] };

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [] };
  } catch {
    return { conversations: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

function clip(value: unknown, max = MAX_TEXT) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function sanitizeIllustration(value: unknown): AiIllustration | undefined {
  if (!value || typeof value !== "object") return undefined;
  const item = value as Partial<AiIllustration>;
  const src = clip(item.src, MAX_ILLUSTRATION);
  if (!src) return undefined;
  const provider =
    item.provider === "google" || item.provider === "openai" || item.provider === "funza-image" ? item.provider : "funza-local";
  return {
    src,
    alt: clip(item.alt, 180) || "Schéma FUNZA",
    caption: clip(item.caption, 240),
    provider,
  };
}

function sanitizeQuiz(value: unknown): AiQuiz | undefined {
  if (!value || typeof value !== "object") return undefined;
  const quiz = value as Partial<AiQuiz>;
  const questions: AiQuizQuestion[] = Array.isArray(quiz.questions)
    ? quiz.questions.slice(0, 8).map((question, index) => ({
        id: clip(question?.id, 40) || `q${index + 1}`,
        prompt: clip(question?.prompt, 600),
        kind:
          question?.kind === "erreur" || question?.kind === "si" || question?.kind === "expliquer" ? question.kind : "pourquoi",
        hint: clip(question?.hint, 240),
        expected: clip(question?.expected, 600),
      }))
    : [];
  if (!questions.length) return undefined;
  return {
    title: clip(quiz.title, 120) || "Questionnaire de raisonnement",
    goal: clip(quiz.goal, 240),
    questions,
  };
}

function sanitizeCorrection(value: unknown): AiCorrection | undefined {
  if (!value || typeof value !== "object") return undefined;
  const correction = value as Partial<AiCorrection>;
  const items: AiCorrectionItem[] = Array.isArray(correction.items)
    ? correction.items.slice(0, 12).map((item) => ({
        label: clip(item?.label, 120),
        status: item?.status === "ok" || item?.status === "missing" ? item.status : "fix",
        student: clip(item?.student, 400),
        expected: clip(item?.expected, 400),
        why: clip(item?.why, 600),
      }))
    : [];
  if (!items.length && !clip(correction.verdict)) return undefined;
  return {
    verdict: clip(correction.verdict, 240),
    score: clip(correction.score, 40),
    items,
    method: Array.isArray(correction.method) ? correction.method.map((step) => clip(step, 240)).filter(Boolean).slice(0, 8) : [],
  };
}

function sanitizeDictation(value: unknown): AiDictation | undefined {
  if (!value || typeof value !== "object") return undefined;
  const dictation = value as Partial<AiDictation>;
  const text = clip(dictation.text, 1200);
  if (!text) return undefined;
  const phrases = Array.isArray(dictation.phrases) ? dictation.phrases.map((item) => clip(item, 240)).filter(Boolean).slice(0, 12) : [];
  return {
    title: clip(dictation.title, 120) || "Dictée",
    text,
    phrases: phrases.length ? phrases : [text],
    hint: clip(dictation.hint, 240) || "Écoute, puis écris ce que tu as entendu.",
  };
}

function sanitizeReply(value: unknown): AiReply | undefined {
  if (!value || typeof value !== "object") return undefined;
  const reply = value as Partial<AiReply>;
  const text = clip(reply.reply);
  if (!text) return undefined;
  return {
    module: "tutor",
    reply: text,
    steps: Array.isArray(reply.steps) ? reply.steps.map((step) => clip(step, 400)).filter(Boolean).slice(0, 12) : undefined,
    formula: clip(reply.formula, 240) || undefined,
    example: clip(reply.example, 600) || undefined,
    exercise: reply.exercise
      ? {
          prompt: clip(reply.exercise.prompt, 600),
          hint: clip(reply.exercise.hint, 240),
          answer: clip(reply.exercise.answer, 400),
        }
      : undefined,
    quiz: sanitizeQuiz(reply.quiz),
    correction: sanitizeCorrection(reply.correction),
    dictation: sanitizeDictation(reply.dictation),
    illustration: sanitizeIllustration(reply.illustration),
    sources: [],
    provider: reply.provider === "funza-model" ? "funza-model" : "funza-local",
    followUps: Array.isArray(reply.followUps) ? reply.followUps.map((item) => clip(item, 160)).filter(Boolean).slice(0, 6) : [],
    disclaimer: clip(reply.disclaimer, 240) || undefined,
    audioText: clip(reply.audioText, 4000) || undefined,
    phase: reply.phase === "dialogue" || reply.phase === "teach" ? reply.phase : undefined,
  };
}

export function sanitizeMessages(input: unknown): FunzaChatItem[] {
  if (!Array.isArray(input)) return [];
  return input.slice(-MAX_MESSAGES).flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const message = item as Partial<FunzaChatItem>;
    const text = clip(message.text);
    if (!text) return [];
    const mine = Boolean(message.mine);
    return [
      {
        id: clip(message.id, 80) || `m${index + 1}`,
        mine,
        text,
        time: clip(message.time, 16) || "",
        reply: mine ? undefined : sanitizeReply(message.reply),
      },
    ];
  });
}

function titleFrom(messages: FunzaChatItem[], subject: string) {
  const firstUser = messages.find((item) => item.mine)?.text ?? "";
  const cleaned = firstUser.replace(/^[^·]+·\s*/, "").replace(/\s+/g, " ").trim();
  if (cleaned) return cleaned.slice(0, 72);
  return subject ? `Conversation ${subject}` : "Nouvelle conversation";
}

function previewFrom(messages: FunzaChatItem[]) {
  const last = [...messages].reverse().find((item) => item.text)?.text ?? "";
  return last.replace(/\s+/g, " ").trim().slice(0, 110);
}

function presentSummary(conversation: StoredConversation): FunzaConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title,
    subject: conversation.subject,
    preview: conversation.preview,
    messageCount: conversation.messages.length,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

function owned(store: Store, accountId: string, schoolId: string) {
  return store.conversations.filter((item) => item.accountId === accountId && item.schoolId === schoolId);
}

type ConversationRow = {
  id: string;
  user_id: string | null;
  school_id: string;
  title: string | null;
  subject: string | null;
  preview: string | null;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  payload: { id?: string; time?: string; reply?: AiReply } | null;
  created_at: string;
};

function summaryFromRow(row: ConversationRow, messageCount: number): FunzaConversationSummary {
  return {
    id: row.id,
    title: row.title || "Nouvelle conversation",
    subject: row.subject || "Maths",
    preview: row.preview || "",
    messageCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function messagesFromRows(rows: MessageRow[]): FunzaChatItem[] {
  return rows.map((row, index) => {
    const mine = row.role === "user";
    return {
      id: row.payload?.id || row.id || `m${index + 1}`,
      mine,
      text: row.content,
      time: row.payload?.time || "",
      reply: mine ? undefined : sanitizeReply(row.payload?.reply),
    };
  });
}

async function remoteSchoolId(schoolSlug: string) {
  const uuid = await schoolUuidBySlug(schoolSlug);
  if (!uuid) throw new Error("École inconnue.");
  return uuid;
}

async function replaceMessages(conversationId: string, schoolUuid: string, accountId: string, messages: FunzaChatItem[]) {
  const admin = supabaseAdmin();
  const removed = await admin.from("funza_ai_messages").delete().eq("conversation_id", conversationId).eq("user_id", accountId);
  if (removed.error) throw new Error(removed.error.message);
  if (!messages.length) return;
  const inserted = await admin.from("funza_ai_messages").insert(
    messages.map((message) => ({
      school_id: schoolUuid,
      conversation_id: conversationId,
      user_id: accountId,
      role: message.mine ? "user" : "assistant",
      content: message.text,
      payload: { id: message.id, time: message.time, reply: message.reply ?? null },
    })),
  );
  if (inserted.error) throw new Error(inserted.error.message);
}

async function trimRemoteConversations(accountId: string, schoolUuid: string) {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("funza_ai_conversations")
    .select("id")
    .eq("user_id", accountId)
    .eq("school_id", schoolUuid)
    .order("updated_at", { ascending: false });
  const extra = (data ?? []).slice(MAX_CONVERSATIONS).map((row) => row.id);
  if (!extra.length) return;
  await admin.from("funza_ai_conversations").delete().in("id", extra);
}

async function listRemoteConversations(accountId: string, schoolId: string) {
  const schoolUuid = await remoteSchoolId(schoolId);
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("funza_ai_conversations")
    .select("id, user_id, school_id, title, subject, preview, created_at, updated_at")
    .eq("user_id", accountId)
    .eq("school_id", schoolUuid)
    .eq("module", "tutor")
    .order("updated_at", { ascending: false })
    .limit(MAX_CONVERSATIONS);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as ConversationRow[];
  const counts = await Promise.all(
    rows.map(async (row) => {
      const result = await admin.from("funza_ai_messages").select("id", { count: "exact", head: true }).eq("conversation_id", row.id);
      return result.count ?? 0;
    }),
  );
  return rows.map((row, index) => summaryFromRow(row, counts[index] ?? 0));
}

async function remoteConversationForAccount(accountId: string, schoolId: string, conversationId: string) {
  const schoolUuid = await remoteSchoolId(schoolId);
  const admin = supabaseAdmin();
  const conversation = await admin
    .from("funza_ai_conversations")
    .select("id, user_id, school_id, title, subject, preview, created_at, updated_at")
    .eq("id", conversationId)
    .maybeSingle();
  if (conversation.error) throw new Error(conversation.error.message);
  if (!conversation.data) return null;
  const row = conversation.data as ConversationRow;
  if (row.user_id !== accountId || row.school_id !== schoolUuid) return "forbidden" as const;

  const messages = await admin
    .from("funza_ai_messages")
    .select("id, role, content, payload, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (messages.error) throw new Error(messages.error.message);
  const items = messagesFromRows((messages.data ?? []) as MessageRow[]);
  return {
    ...summaryFromRow(row, items.length),
    messages: items,
  } satisfies FunzaConversation;
}

export type ConversationStat = {
  accountId: string;
  schoolId: string;
  subject: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
};

export async function listAllConversationStats(): Promise<ConversationStat[]> {
  if (supabaseConfigured()) {
    const { data, error } = await supabaseAdmin()
      .from("funza_ai_conversations")
      .select("user_id, school_id, subject, created_at, updated_at");
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      accountId: row.user_id as string,
      schoolId: row.school_id as string,
      subject: (row.subject as string) || "Maths",
      messageCount: 0,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    }));
  }

  const store = await readStore();
  return store.conversations.map((conversation) => ({
    accountId: conversation.accountId,
    schoolId: conversation.schoolId,
    subject: conversation.subject || "Maths",
    messageCount: conversation.messageCount || conversation.messages.length,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  }));
}

export async function listConversations(accountId: string, schoolId: string) {
  if (supabaseConfigured()) return listRemoteConversations(accountId, schoolId);
  const store = await readStore();
  return owned(store, accountId, schoolId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map(presentSummary);
}

export async function conversationForAccount(accountId: string, schoolId: string, conversationId: string) {
  if (supabaseConfigured()) return remoteConversationForAccount(accountId, schoolId, conversationId);
  const store = await readStore();
  const conversation = store.conversations.find((item) => item.id === conversationId);
  if (!conversation) return null;
  if (conversation.accountId !== accountId || conversation.schoolId !== schoolId) return "forbidden" as const;
  return {
    ...presentSummary(conversation),
    messages: conversation.messages,
  } satisfies FunzaConversation;
}

export async function createConversation(
  accountId: string,
  schoolId: string,
  input: { subject?: string; messages?: unknown },
) {
  if (supabaseConfigured()) {
    const schoolUuid = await remoteSchoolId(schoolId);
    const now = new Date().toISOString();
    const subject = clip(input.subject, 40) || "Maths";
    const messages = sanitizeMessages(input.messages);
    const inserted = await supabaseAdmin()
      .from("funza_ai_conversations")
      .insert({
        school_id: schoolUuid,
        user_id: accountId,
        module: "tutor",
        title: titleFrom(messages, subject),
        subject,
        preview: previewFrom(messages),
        created_at: now,
        updated_at: now,
      })
      .select("id, user_id, school_id, title, subject, preview, created_at, updated_at")
      .single();
    if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "Conversation impossible à créer.");
    await replaceMessages(inserted.data.id, schoolUuid, accountId, messages);
    await trimRemoteConversations(accountId, schoolUuid);
    return {
      ...summaryFromRow(inserted.data as ConversationRow, messages.length),
      messages,
    } satisfies FunzaConversation;
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const subject = clip(input.subject, 40) || "Maths";
  const messages = sanitizeMessages(input.messages);
  const conversation: StoredConversation = {
    id: randomUUID(),
    accountId,
    schoolId,
    module: "tutor",
    title: titleFrom(messages, subject),
    subject,
    preview: previewFrom(messages),
    messageCount: messages.length,
    messages,
    createdAt: now,
    updatedAt: now,
  };
  const others = store.conversations.filter((item) => item.accountId !== accountId);
  const mine = owned(store, accountId, schoolId)
    .concat(conversation)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, MAX_CONVERSATIONS);
  await writeStore({ conversations: [...others, ...mine] });
  return {
    ...presentSummary(conversation),
    messages: conversation.messages,
  } satisfies FunzaConversation;
}

export async function saveConversation(
  accountId: string,
  schoolId: string,
  conversationId: string,
  input: { subject?: string; messages?: unknown },
) {
  if (supabaseConfigured()) {
    const current = await remoteConversationForAccount(accountId, schoolId, conversationId);
    if (!current || current === "forbidden") return current;
    const schoolUuid = await remoteSchoolId(schoolId);
    const messages = sanitizeMessages(input.messages);
    const subject = clip(input.subject, 40) || current.subject;
    const updated = await supabaseAdmin()
      .from("funza_ai_conversations")
      .update({
        subject,
        title: titleFrom(messages, subject),
        preview: previewFrom(messages),
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversationId)
      .eq("user_id", accountId)
      .select("id, user_id, school_id, title, subject, preview, created_at, updated_at")
      .single();
    if (updated.error || !updated.data) throw new Error(updated.error?.message || "Conversation impossible à enregistrer.");
    await replaceMessages(conversationId, schoolUuid, accountId, messages);
    return {
      ...summaryFromRow(updated.data as ConversationRow, messages.length),
      messages,
    } satisfies FunzaConversation;
  }

  const store = await readStore();
  const current = store.conversations.find((item) => item.id === conversationId);
  if (!current) return null;
  if (current.accountId !== accountId || current.schoolId !== schoolId) return "forbidden" as const;
  const messages = sanitizeMessages(input.messages);
  const subject = clip(input.subject, 40) || current.subject;
  const next: StoredConversation = {
    ...current,
    subject,
    messages,
    title: titleFrom(messages, subject),
    preview: previewFrom(messages),
    messageCount: messages.length,
    updatedAt: new Date().toISOString(),
  };
  await writeStore({
    conversations: store.conversations.map((item) => (item.id === conversationId ? next : item)),
  });
  return {
    ...presentSummary(next),
    messages: next.messages,
  } satisfies FunzaConversation;
}

export async function deleteConversation(accountId: string, schoolId: string, conversationId: string) {
  if (supabaseConfigured()) {
    const current = await remoteConversationForAccount(accountId, schoolId, conversationId);
    if (!current || current === "forbidden") return current;
    const admin = supabaseAdmin();
    const messages = await admin.from("funza_ai_messages").delete().eq("conversation_id", conversationId).eq("user_id", accountId);
    if (messages.error) throw new Error(messages.error.message);
    const removed = await admin.from("funza_ai_conversations").delete().eq("id", conversationId).eq("user_id", accountId);
    if (removed.error) throw new Error(removed.error.message);
    return true;
  }

  const store = await readStore();
  const current = store.conversations.find((item) => item.id === conversationId);
  if (!current) return null;
  if (current.accountId !== accountId || current.schoolId !== schoolId) return "forbidden" as const;
  await writeStore({
    conversations: store.conversations.filter((item) => item.id !== conversationId),
  });
  return true;
}
