import { isLocationBlocked } from "@/lib/llm-errors";

type GeminiInline = { mimeType?: string; mime_type?: string; data?: string };

type GeminiPart = {
  text?: string;
  thought?: boolean;
  inlineData?: GeminiInline;
  inline_data?: GeminiInline;
};

function geminiKey() {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

export function geminiImageConfigured() {
  return Boolean(geminiKey());
}

function geminiImageModels() {
  const primary = process.env.GEMINI_IMAGE_MODEL?.trim();
  return [
    primary,
    "gemini-3.1-flash-image",
    "gemini-3.1-flash-image-preview",
    "gemini-3.1-flash-lite-image",
    "gemini-2.5-flash-image",
    "gemini-nano-banana-3",
  ].filter((model, index, all): model is string => Boolean(model) && all.indexOf(model) === index);
}

function extractImageDataUrl(payload: unknown) {
  const candidates = (
    payload as {
      candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
    } | null
  )?.candidates;
  const parts = candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.thought) continue;
    const inline = part.inlineData || part.inline_data;
    const data = inline?.data?.trim();
    if (!data) continue;
    const mime = inline?.mimeType || inline?.mime_type || "image/png";
    return `data:${mime};base64,${data}`;
  }
  return null;
}

function publicGeminiImageError(status: number, message: string) {
  if (isLocationBlocked(message) || /location is not supported|FAILED_PRECONDITION/i.test(message)) {
    return "Okapi AI n’a pas pu générer l’image pour le moment. Réessaie plus tard.";
  }
  if (status === 401 || status === 403 || /API[_ ]?KEY|invalid.*key|permission/i.test(message)) {
    return "Okapi AI n’a pas pu générer l’image. Vérifie la configuration, puis relance le serveur.";
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
    return "Okapi AI n’a plus de quota image pour le moment. Réessaie plus tard.";
  }
  return null;
}

/**
 * Génère une image via l’API Google Gemini (generateContent + IMAGE).
 * Retourne une data URL, ou une erreur publique sans nom de fournisseur.
 */
export async function generateGeminiImage(
  prompt: string,
  opts?: { timeoutMs?: number },
): Promise<
  | { dataUrl: string; model: string; error?: undefined }
  | { dataUrl?: undefined; model?: string; error: string }
  | null
> {
  const key = geminiKey();
  if (!key) return null;

  const timeoutMs = opts?.timeoutMs ?? 55_000;
  const userPrompt = `Create exactly this image. Keep the requested subject, place, people, animals and objects. Do not replace the request with a different portrait or scene. Request: ${prompt.trim().slice(0, 400)}`;
  const errors: string[] = [];

  for (const model of geminiImageModels()) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"],
              imageConfig: { aspectRatio: "4:3" },
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        },
      );
      const text = await response.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        /* ignore */
      }

      if (response.ok) {
        const dataUrl = extractImageDataUrl(json);
        if (dataUrl) return { dataUrl, model };
        errors.push(`${model}: réponse sans image`);
        continue;
      }

      const errMsg =
        (json as { error?: { message?: string } } | null)?.error?.message ||
        text.slice(0, 180);
      const publicError = publicGeminiImageError(response.status, errMsg);
      if (publicError) return { error: publicError };
      errors.push(`${model} ${response.status}: ${errMsg}`);
    } catch (error) {
      errors.push(
        `${model}: ${error instanceof Error ? error.message : "timeout"}`,
      );
    }
  }

  return {
    error:
      "Okapi AI n’a pas pu générer l’image pour le moment. Réessaie avec le sujet exact, par exemple : crée une image d’un okapi dans la forêt.",
  };
}
