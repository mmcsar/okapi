import { illustrationPrompt, localIllustration, wantsIllustration } from "@/lib/ai/diagrams";
import type { AiIllustration, AiReply, AiRequest, RagHit } from "@/lib/ai/types";

export type FunzaImageStatus = {
  imageConfigured: boolean;
  imageProvider: "funza-local" | "google" | "openai" | "funza-image";
  imageModel: string;
  imageEndpoint: string;
};

function imageKey() {
  return (
    process.env.FUNZA_AI_IMAGE_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.FUNZA_AI_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim() ||
    ""
  );
}

function imageProvider(): FunzaImageStatus["imageProvider"] {
  const explicit = process.env.FUNZA_AI_IMAGE_PROVIDER?.trim().toLowerCase();
  if (explicit === "google" || explicit === "openai" || explicit === "funza-image") return explicit;
  const url = imageBase().toLowerCase();
  if (url.includes("googleapis.com") || url.includes("generativelanguage")) return "google";
  if (url.includes("openai.com") || url.includes("/images")) return "openai";
  if (imageKey() && imageBase()) return "funza-image";
  return "funza-local";
}

function imageBase() {
  return (process.env.FUNZA_AI_IMAGE_URL?.trim() || "").replace(/\/$/, "");
}

function imageModel() {
  const configured = process.env.FUNZA_AI_IMAGE_MODEL?.trim();
  if (configured) return configured;
  return imageProvider() === "google" ? "imagen-3.0-generate-002" : "gpt-image-1";
}

export function funzaImageStatus(): FunzaImageStatus {
  const configured = Boolean(imageKey() && (imageBase() || process.env.FUNZA_AI_IMAGE_PROVIDER?.trim()));
  return {
    imageConfigured: configured,
    imageProvider: configured ? imageProvider() : "funza-local",
    imageModel: configured ? imageModel() : "schema-local",
    imageEndpoint: configured ? imageBase() || defaultEndpoint() : "local",
  };
}

function defaultEndpoint() {
  return imageProvider() === "google" ? "https://generativelanguage.googleapis.com/v1beta" : "https://api.openai.com/v1";
}

function asDataUrl(b64: string, mime = "image/png") {
  return `data:${mime};base64,${b64}`;
}

async function fetchAsDataUrl(url: string) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const mime = response.headers.get("content-type") || "image/png";
  const buffer = Buffer.from(await response.arrayBuffer());
  return asDataUrl(buffer.toString("base64"), mime);
}

async function callOpenAiCompatible(prompt: string): Promise<string | null> {
  const key = imageKey();
  const base = imageBase() || "https://api.openai.com/v1";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/images/generations`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: imageModel(),
        prompt,
        size: "1024x1024",
        n: 1,
      }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const first = data.data?.[0];
    if (first?.b64_json) return asDataUrl(first.b64_json);
    if (first?.url) return fetchAsDataUrl(first.url);
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callGoogle(prompt: string): Promise<string | null> {
  const key = imageKey();
  const model = imageModel();
  const base = imageBase() || "https://generativelanguage.googleapis.com/v1beta";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    if (model.startsWith("gemini") || base.includes("generateContent")) {
      const url = base.includes("generateContent")
        ? `${base}${base.includes("?") ? "&" : "?"}key=${key}`
        : `${base}/models/${model}:generateContent?key=${key}`;
      const response = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
      };
      const part = data.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data);
      if (part?.inlineData?.data) return asDataUrl(part.inlineData.data, part.inlineData.mimeType || "image/png");
      return null;
    }

    const response = await fetch(`${base}/models/${model}:predict?key=${key}`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1 },
      }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }> };
    const first = data.predictions?.[0];
    if (first?.bytesBase64Encoded) return asDataUrl(first.bytesBase64Encoded, first.mimeType || "image/png");
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function remoteIllustration(prompt: string): Promise<AiIllustration | null> {
  const status = funzaImageStatus();
  if (!status.imageConfigured) return null;
  const src = status.imageProvider === "google" ? await callGoogle(prompt) : await callOpenAiCompatible(prompt);
  if (!src) return null;
  return {
    src,
    alt: "Image générée pour comprendre la leçon",
    caption: "Image créée pour t'aider à comprendre. Relis ensuite l'explication.",
    provider: status.imageProvider,
  };
}

export async function withIllustration(reply: AiReply, request: AiRequest, sources: RagHit[]): Promise<AiReply> {
  if (request.dialoguePhase || reply.phase === "dialogue") return reply;
  if (!wantsIllustration(request.message, request.module, request.action)) return reply;
  const local = localIllustration(request.message, reply, sources);
  const remote = await remoteIllustration(illustrationPrompt(request.message, reply, sources, request.profile.grade));
  return { ...reply, illustration: remote ?? local };
}
