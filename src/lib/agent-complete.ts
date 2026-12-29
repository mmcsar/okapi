import { claudeComplete } from "@/lib/anthropic";
import { missingLlmMessage, pickProviderForEngine } from "@/lib/llm-provider";
import type { OkapiEngine } from "@/lib/okapi-engine";
import { openAiComplete } from "@/lib/openai";
import { openRouterComplete } from "@/lib/openrouter";

/** Completion Agent / coffre : même pile que le chat Accueil. */
export async function agentComplete(opts: {
  system: string;
  user: string;
  engine?: OkapiEngine;
  maxTokens?: number;
}) {
  const engine = opts.engine ?? "flash";
  const provider = pickProviderForEngine(engine, { allowDirectGemini: false });
  if (!provider) throw new Error(missingLlmMessage());

  if (provider === "claude") {
    return claudeComplete({
      system: opts.system,
      user: opts.user,
      // Thinking Opus compte dans max_tokens : 1800 coupait souvent la réponse.
      maxTokens: Math.max(opts.maxTokens ?? 1800, 12_000),
      effort: engine === "pro" ? "xhigh" : "high",
    });
  }
  if (provider === "openai") {
    return openAiComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens ?? 1800,
      engine,
    });
  }
  if (provider === "openrouter") {
    return openRouterComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens ?? 1800,
      engine,
      reasoningEffort: engine === "pro" ? "high" : "medium",
    });
  }
  throw new Error(missingLlmMessage());
}
