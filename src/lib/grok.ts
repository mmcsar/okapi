import { stripModelSafetyFooter } from "@/lib/llm-errors";

export function grokApiKey() {
  return process.env.XAI_API_KEY?.trim() || process.env.GROK_API_KEY?.trim() || "";
}

export function grokConfigured() {
  return Boolean(grokApiKey());
}

export function grokModel() {
  return process.env.GROK_MODEL?.trim() || process.env.XAI_MODEL?.trim() || "grok-4.7";
}

export function grokBase() {
  return (
    process.env.GROK_API_URL?.trim() ||
    process.env.XAI_API_URL?.trim() ||
    "https://api.x.ai/v1"
  ).replace(/\/$/, "");
}

function grokFallbacks() {
  return [grokModel(), "grok-4.7", "grok-4.6", "grok-4.5", "grok-4"].filter(
    (model, index, list) => list.indexOf(model) === index,
  );
}

function messageText(content: unknown) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        typeof part === "string"
          ? part
          : typeof part?.text === "string"
            ? part.text
            : "",
      )
      .join("");
  }
  return "";
}

function choiceText(choice: {
  message?: { content?: unknown };
  delta?: { content?: unknown };
  text?: unknown;
} | undefined) {
  if (!choice) return "";
  return (
    messageText(choice.delta?.content) ||
    messageText(choice.message?.content) ||
    messageText(choice.text)
  );
}

async function grokFetch(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  stream: boolean;
  signal: AbortSignal;
}) {
  const key = grokApiKey();
  if (!key) throw new Error("empty_response");
  return fetch(`${grokBase()}/chat/completions`, {
    method: "POST",
    signal: opts.signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: opts.model,
      max_tokens: opts.maxTokens,
      stream: opts.stream,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
    }),
  });
}

async function readError(res: Response) {
  const raw = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } | string };
    if (typeof parsed.error === "string") return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    /* texte brut */
  }
  return raw.slice(0, 280) || `Erreur IA Okapi (${res.status})`;
}

async function readStream(
  res: Response,
  onChunk?: (text: string) => void,
) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let assembled = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{
            delta?: { content?: unknown };
            message?: { content?: unknown };
            text?: unknown;
          }>;
        };
        const piece = choiceText(json.choices?.[0]);
        if (!piece) continue;
        assembled += piece;
        onChunk?.(piece);
      } catch {
        /* fragment SSE incomplet */
      }
    }
  }
  return assembled;
}

async function completeOnce(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  onChunk?: (text: string) => void;
}) {
  const stream = Boolean(opts.onChunk);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    stream ? 280_000 : 90_000,
  );
  try {
    const res = await grokFetch({
      model: opts.model,
      system: opts.system,
      user: opts.user,
      maxTokens: opts.maxTokens,
      stream,
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await readError(res);
      const err = new Error(detail) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    if (stream) {
      const text = stripModelSafetyFooter(await readStream(res, opts.onChunk));
      if (text) return text;
      const retry = await grokFetch({
        model: opts.model,
        system: opts.system,
        user: opts.user,
        maxTokens: opts.maxTokens,
        stream: false,
        signal: controller.signal,
      });
      if (!retry.ok) throw new Error(await readError(retry));
      const data = (await retry.json()) as {
        choices?: Array<{ message?: { content?: unknown }; text?: unknown }>;
      };
      const fallback = stripModelSafetyFooter(choiceText(data.choices?.[0]).trim());
      if (fallback) opts.onChunk?.(fallback);
      return fallback;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: unknown }; text?: unknown }>;
    };
    return stripModelSafetyFooter(choiceText(data.choices?.[0]).trim());
  } finally {
    clearTimeout(timer);
  }
}

/** Completion Studio via l’API Grok (xAI), compatible OpenAI. */
export async function grokComplete(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  onChunk?: (text: string) => void;
}) {
  const maxTokens = Math.min(32_000, Math.max(opts.maxTokens ?? 12_000, 4_000));
  let lastError: unknown = new Error("empty_response");
  for (const model of grokFallbacks()) {
    try {
      const text = await completeOnce({
        model,
        system: opts.system,
        user: opts.user,
        maxTokens,
        onChunk: opts.onChunk,
      });
      if (text) return text;
      lastError = new Error("empty_response");
    } catch (error) {
      lastError = error;
      const status = typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status
        : 0;
      if (![400, 404, 422].includes(status)) throw error;
    }
  }
  if (lastError instanceof Error && /empty/i.test(lastError.message)) {
    throw new Error("empty_response");
  }
  throw lastError instanceof Error ? lastError : new Error("empty_response");
}
