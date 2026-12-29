import Anthropic from "@anthropic-ai/sdk";
import { stripModelSafetyFooter } from "@/lib/llm-errors";

/** Effort Opus 5.5 — le levier réel du raisonnement. Défaut API : medium. */
export type ClaudeEffort = "low" | "medium" | "high" | "xhigh";

export function anthropicConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function anthropicModel() {
  return process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5";
}

/** Adaptive thinking + effort. Sans ça, Opus 5.5 reste en medium. */
export function claudeReasoningParams(effort: ClaudeEffort = "high") {
  return {
    thinking: { type: "adaptive" as const, display: "omitted" as const },
    output_config: { effort },
  };
}

/** Thinking + réponse partagent max_tokens. Trop bas = réponse coupée ou vide. */
export function claudeChatMaxTokens(effort?: ClaudeEffort) {
  if (effort === "xhigh") return 24_000;
  if (effort === "high") return 16_000;
  if (effort === "low") return 4_096;
  return 12_000;
}

function claudeMaxTokens(requested: number | undefined, stream: boolean) {
  const floor = Math.max(requested ?? 12_000, 16_000);
  // Le SDK refuse un create non-stream au-delà de 21 333.
  return stream ? Math.min(32_000, floor) : Math.min(21_000, floor);
}

/** Completion Studio / tâches longues. Ne renvoie que le texte visible. */
export async function claudeComplete(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  effort?: ClaudeEffort;
  onChunk?: (text: string) => void;
}) {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error("empty_response");

  const anthropic = new Anthropic({ apiKey: key });
  const stream = Boolean(opts.onChunk);
  const params = {
    model: anthropicModel(),
    max_tokens: claudeMaxTokens(opts.maxTokens, stream),
    system: opts.system,
    messages: [{ role: "user" as const, content: opts.user }],
    ...claudeReasoningParams(opts.effort ?? "high"),
  };

  if (!opts.onChunk) {
    const res = await anthropic.messages.create(params);
    const text = res.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    const clean = stripModelSafetyFooter(text);
    if (!clean) throw new Error("empty_response");
    return clean;
  }

  const events = anthropic.messages.stream(params);
  let assembled = "";
  for await (const event of events) {
    if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      assembled += event.delta.text;
      opts.onChunk(event.delta.text);
    }
  }
  const text = stripModelSafetyFooter(assembled);
  if (!text) throw new Error("empty_response");
  return text;
}
