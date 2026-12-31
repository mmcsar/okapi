import { generateGeminiImage, geminiImageConfigured } from "@/lib/gemini-image";
import {
  generateOpenRouterImage,
  openRouterConfigured,
} from "@/lib/openrouter";

export function okapiImageConfigured() {
  return geminiImageConfigured() || openRouterConfigured();
}

/**
 * Image Accueil / pont FUNZA : Gemini d’abord si la clé est posée,
 * sinon OpenRouter.
 */
export async function generateOkapiImage(
  prompt: string,
  opts?: { timeoutMs?: number },
): Promise<
  | { dataUrl: string; model: string; error?: undefined }
  | { dataUrl?: undefined; model?: string; error: string }
  | null
> {
  let lastError: string | undefined;

  if (geminiImageConfigured()) {
    const gemini = await generateGeminiImage(prompt, opts);
    if (gemini?.dataUrl) return gemini;
    lastError = gemini?.error;
    if (lastError) return { error: lastError };
  }

  if (openRouterConfigured()) {
    const openRouter = await generateOpenRouterImage(prompt, opts);
    if (openRouter?.dataUrl) return openRouter;
    lastError = openRouter?.error || lastError;
  }

  if (lastError) return { error: lastError };
  return null;
}
