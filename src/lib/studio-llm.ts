import { claudeComplete } from "@/lib/anthropic";
import { geminiComplete, geminiConfigured } from "@/lib/gemini";
import { grokComplete } from "@/lib/grok";
import { missingLlmMessage, pickStudioProvider } from "@/lib/llm-provider";
import type { OkapiEngine } from "@/lib/okapi-engine";
import { openAiComplete } from "@/lib/openai";
import { openRouterComplete } from "@/lib/openrouter";

function studioEffort(
  engine: OkapiEngine,
  requested?: "medium" | "high" | "xhigh",
): "high" | "xhigh" {
  if (requested === "xhigh" || engine === "pro") return "xhigh";
  return "high";
}

/** Completion Studio : Opus high, comme le chat Accueil. */
export async function studioComplete(opts: {
  system: string;
  user: string;
  engine: OkapiEngine;
  maxTokens: number;
  reasoningEffort?: "medium" | "high" | "xhigh";
  onChunk?: (text: string) => void;
}) {
  const provider = pickStudioProvider(opts.engine);
  if (!provider) throw new Error(missingLlmMessage());
  const effort = studioEffort(opts.engine, opts.reasoningEffort);

  if (provider === "claude") {
    return claudeComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens,
      effort,
      onChunk: opts.onChunk,
    });
  }
  if (provider === "grok") {
    return grokComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens,
      onChunk: opts.onChunk,
    });
  }
  if (provider === "openai") {
    return openAiComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens,
      engine: opts.engine,
      onChunk: opts.onChunk,
    });
  }
  if (provider === "openrouter") {
    try {
      return await openRouterComplete({
        system: opts.system,
        user: opts.user,
        maxTokens: opts.maxTokens,
        engine: opts.engine,
        reasoningEffort: effort,
        onChunk: opts.onChunk,
      });
    } catch (error) {
      if (!geminiConfigured()) throw error;
      return geminiComplete({
        system: opts.system,
        user: opts.user,
        maxTokens: opts.maxTokens,
        onChunk: opts.onChunk,
      });
    }
  }
  if (provider === "gemini") {
    return geminiComplete({
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens,
      onChunk: opts.onChunk,
    });
  }
  throw new Error(missingLlmMessage());
}
