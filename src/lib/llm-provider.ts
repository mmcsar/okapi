import { friendlyConfigError } from "@/lib/llm-errors";
import type { OkapiEngine } from "@/lib/okapi-engine";
import { openAiConfigured } from "@/lib/openai";
import { openRouterConfigured } from "@/lib/openrouter";

export type LlmProvider = "openai" | "openrouter" | "gemini" | "claude";

/** Pick LLM. Never auto-fall back to Gemini (often blocked in DRC). */
export function pickLlmProvider(): LlmProvider | null {
  const forced = process.env.LLM_PROVIDER?.trim().toLowerCase();

  if (forced === "openai") {
    if (openAiConfigured()) return "openai";
    // Pas de clé OpenAI → OpenRouter si dispo (souvent le cas en RDC)
    return openRouterConfigured() ? "openrouter" : null;
  }
  if (forced === "openrouter") {
    return openRouterConfigured() ? "openrouter" : null;
  }
  if (forced === "claude") {
    return process.env.ANTHROPIC_API_KEY?.trim() ? "claude" : null;
  }
  if (forced === "gemini") {
    return process.env.GEMINI_API_KEY?.trim() ? "gemini" : null;
  }

  if (openAiConfigured()) return "openai";
  if (openRouterConfigured()) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "claude";
  return null;
}

/**
 * Chat, Studio et Preview : la clé Anthropic prime.
 * openai / gemini forcés ne sont pas remplacés.
 */
export function pickWithClaude(): LlmProvider | null {
  const forced = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (
    process.env.ANTHROPIC_API_KEY?.trim() &&
    forced !== "openai" &&
    forced !== "gemini"
  ) {
    return "claude";
  }
  return pickLlmProvider();
}

/**
 * Flash / Pro : même choix qu’avant (Claude si clé, sinon LLM_PROVIDER).
 * GPT / Gemini : OpenRouter d’abord — sans toucher au défaut Flash/Pro.
 */
export function pickProviderForEngine(
  engine: OkapiEngine,
  opts?: { allowDirectGemini?: boolean },
): LlmProvider | null {
  if (engine === "gpt") {
    if (openRouterConfigured()) return "openrouter";
    if (openAiConfigured()) return "openai";
    return pickWithClaude();
  }
  if (engine === "gemini") {
    if (openRouterConfigured()) return "openrouter";
    if (opts?.allowDirectGemini !== false && process.env.GEMINI_API_KEY?.trim()) {
      return "gemini";
    }
    return pickWithClaude();
  }
  return pickWithClaude();
}

/** User-facing — never expose env var names or providers. */
export function missingLlmMessage() {
  return friendlyConfigError();
}
