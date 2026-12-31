import { GoogleGenAI } from "@google/genai";

export function geminiConfigured() {
  return Boolean(
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim(),
  );
}

function geminiKey() {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

function geminiTextModels() {
  const primary = process.env.GEMINI_MODEL?.trim();
  return [
    primary,
    "gemini-flash-lite-latest",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
  ].filter((model, index, all): model is string => Boolean(model) && all.indexOf(model) === index);
}

/** Completion texte Gemini pour Studio / generate. */
export async function geminiComplete(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  onChunk?: (text: string) => void;
}) {
  const key = geminiKey();
  if (!key) throw new Error("Okapi AI indisponible.");

  const ai = new GoogleGenAI({ apiKey: key });
  const maxTokens = Math.min(Math.max(opts.maxTokens ?? 8192, 1024), 32_768);
  let lastError: unknown;

  for (const model of geminiTextModels()) {
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: opts.user,
        config: {
          systemInstruction: opts.system,
          maxOutputTokens: maxTokens,
        },
      });
      let raw = "";
      for await (const chunk of stream) {
        const piece = chunk.text ?? "";
        if (!piece) continue;
        raw += piece;
        opts.onChunk?.(piece);
      }
      const text = raw.trim();
      if (text) return text;
      lastError = new Error("empty_response");
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Okapi AI n’a pas pu répondre.");
}
