import type { TeacherPrep, TeacherPrepKind, TeacherPrepSummary } from "@/lib/ai/teacher-prep-types";
import type { AiReply } from "@/lib/ai/types";

export async function fetchTeacherPreps(): Promise<TeacherPrepSummary[]> {
  const response = await fetch("/api/teacher/preps", { credentials: "include" });
  if (!response.ok) return [];
  const data = (await response.json()) as { preps?: TeacherPrepSummary[] };
  return data.preps ?? [];
}

export async function fetchTeacherPrep(id: string): Promise<TeacherPrep | null> {
  const response = await fetch(`/api/teacher/preps?id=${encodeURIComponent(id)}`, { credentials: "include" });
  if (!response.ok) return null;
  const data = (await response.json()) as { prep?: TeacherPrep };
  return data.prep ?? null;
}

export async function createTeacherPrep(input: {
  subject: string;
  grade: string;
  kind: TeacherPrepKind;
  prompt: string;
  reply: AiReply;
  validated?: boolean;
}) {
  const response = await fetch("/api/teacher/preps", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json()) as { prep?: TeacherPrep; error?: string };
  if (!response.ok || !data.prep) {
    throw new Error(data.error || "Préparation impossible à enregistrer.");
  }
  return data.prep;
}

export async function saveTeacherPrep(
  id: string,
  input: {
    subject: string;
    grade: string;
    kind: TeacherPrepKind;
    prompt: string;
    reply: AiReply;
    validated?: boolean;
  },
) {
  const response = await fetch("/api/teacher/preps", {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...input }),
  });
  const data = (await response.json()) as { prep?: TeacherPrep; error?: string };
  if (!response.ok || !data.prep) {
    throw new Error(data.error || "Préparation impossible à enregistrer.");
  }
  return data.prep;
}
