import type { AiAction, AiAttachment, AiModule, AiProfile, AiReply } from "@/lib/ai/types";

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function isImageFile(file: File) {
  const name = file.name.toLowerCase();
  return file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/.test(name);
}

async function prepareImportFile(file: File): Promise<File> {
  if (!isImageFile(file) || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) return file;
    if (blob.size >= file.size && file.size <= 1_500_000) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function importFunzaFile(file: File): Promise<AiAttachment> {
  const prepared = await prepareImportFile(file);
  const form = new FormData();
  form.set("file", prepared);
  const response = await fetch("/api/ai/import", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = await readJson<{ document?: AiAttachment; error?: string }>(response);
  if (!response.ok || !data?.document) {
    throw new Error(data?.error || "Import impossible. Réessaie avec une photo plus légère.");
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
  const data = await readJson<AiReply & { error?: string }>(response);
  if (!response.ok) {
    throw new Error(data?.error || "FUNZA AI n'a pas pu répondre.");
  }
  if (!data) {
    throw new Error("FUNZA AI n'a pas pu répondre.");
  }
  return data;
}
