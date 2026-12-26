import type { FunzaChatItem, FunzaConversation, FunzaConversationSummary } from "@/lib/ai/conversation-types";

export async function fetchConversations(): Promise<FunzaConversationSummary[]> {
  const response = await fetch("/api/conversations", { credentials: "include" });
  if (!response.ok) return [];
  const data = (await response.json()) as { conversations?: FunzaConversationSummary[] };
  return data.conversations ?? [];
}

export async function fetchConversation(id: string): Promise<FunzaConversation | null> {
  const response = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, { credentials: "include" });
  if (!response.ok) return null;
  const data = (await response.json()) as { conversation?: FunzaConversation };
  return data.conversation ?? null;
}

export async function createConversation(input: { subject: string; messages: FunzaChatItem[] }) {
  const response = await fetch("/api/conversations", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json()) as { conversation?: FunzaConversation; error?: string };
  if (!response.ok || !data.conversation) {
    throw new Error(data.error || "Conversation impossible à enregistrer.");
  }
  return data.conversation;
}

export async function saveConversation(id: string, input: { subject: string; messages: FunzaChatItem[] }) {
  const response = await fetch("/api/conversations", {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...input }),
  });
  const data = (await response.json()) as { conversation?: FunzaConversation; error?: string };
  if (!response.ok || !data.conversation) {
    throw new Error(data.error || "Conversation impossible à enregistrer.");
  }
  return data.conversation;
}

export async function deleteConversation(id: string) {
  const response = await fetch(`/api/conversations?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(data?.error || "Conversation impossible à supprimer.");
  }
}
