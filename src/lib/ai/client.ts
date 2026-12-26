import type { AiAction, AiAttachment, AiModule, AiProfile, AiReply } from "@/lib/ai/types";

export async function importFunzaFile(file: File): Promise<AiAttachment> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch("/api/ai/import", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = (await response.json()) as { document?: AiAttachment; error?: string };
  if (!response.ok || !data.document) {
    throw new Error(data.error || "Import impossible.");
  }
  return data.document;
}

export async function askFunzaAi(input: {
  module: AiModule;
  message: string;
  profile: AiProfile;
  action?: AiAction;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  attachment?: AiAttachment;
}): Promise<AiReply> {
  const response = await fetch("/api/ai", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json()) as AiReply & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "FUNZA AI n'a pas pu répondre.");
  }
  return data;
}
