import { friendlyLlmError, stripModelSafetyFooter } from "@/lib/llm-errors";
import type { OkapiEngine } from "@/lib/okapi-engine";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | {
            type: "image_url";
            image_url: { url: string };
          }
      >;
};

/** Niveau de raisonnement OpenRouter (Opus 5.5 = adaptive thinking). */
export type OkapiReasoningEffort = "low" | "medium" | "high" | "xhigh";

/**
 * Secours chat quand Opus n’a plus de crédit.
 * Chaîne déc. 2026 : modèles encore servis, raisonnement d’abord.
 * Éviter les petits modèles (1–3B) : réponses trop faibles ou coupées.
 */
const FREE_CHAT_FALLBACKS = [
  process.env.OPENROUTER_MODEL_FREE?.trim(),
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-26b-a4b-it:free",
  "openrouter/free",
].filter((m, i, arr): m is string => Boolean(m) && arr.indexOf(m) === i);

const FREE_FALLBACK_MODEL =
  FREE_CHAT_FALLBACKS[FREE_CHAT_FALLBACKS.length - 1] || "openrouter/free";
const FAST_FREE_CHAT_MODEL = FREE_CHAT_FALLBACKS[0] || FREE_FALLBACK_MODEL;
/** Pro / Flash par défaut : Opus 5.5 (Flash = effort plus bas, pas un modèle faible). */
const DEFAULT_PRO_MODEL = "anthropic/claude-opus-5.5";
const DEFAULT_FLASH_MODEL = "anthropic/claude-opus-5.5";
const DEFAULT_GPT_MODEL = "openai/gpt-5-mini";
const DEFAULT_GEMINI_MODEL = "google/gemini-2.5-flash";
/** Fallback vision (doit supporter les images). */
const FREE_VISION_FALLBACK =
  process.env.OPENROUTER_MODEL_VISION_FREE?.trim() ||
  FREE_CHAT_FALLBACKS[0] ||
  "openrouter/free";

function isReasoningModel(model: string) {
  return /claude-opus|claude-sonnet-5|anthropic\/claude|nemotron|glm-5|intellect-4/i.test(
    model,
  );
}

/** Les modèles :free saturent vite ; 2 048 tokens coupent le raisonnement + la réponse. */
function freeMaxTokens(requested: number) {
  return Math.min(Math.max(requested, 4_096), 8_192);
}

function isFreeModel(model: string) {
  return /:free$/i.test(model) || model === FREE_FALLBACK_MODEL;
}

/**
 * Effort chat — niveau Super intelligence.
 * Salutation : low (premier mot immédiat).
 * Question normale : high. Calcul / droit / doc / stratégie : xhigh.
 */
export function resolveChatReasoningEffort(opts: {
  engine: OkapiEngine;
  message: string;
  hard?: boolean;
  greeting?: boolean;
}): OkapiReasoningEffort | undefined {
  if (opts.greeting) return "low";
  const hard =
    opts.hard ||
    /\b(calcule|calcul|combien|debug|corrige|architecture|juridique|contrat|refacto|poutre|beton|formule|strategie|preuve|explique|comment|pourquoi|exetat|dissertation|moyenne|tva|equation)\b/i.test(
      opts.message
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, ""),
    );
  if (opts.engine === "pro" || hard) return "xhigh";
  if (opts.engine === "gpt" || opts.engine === "gemini") return "high";
  return "high";
}

export function openRouterConfigured() {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

function requireOpenRouterKey(): string {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) throw new Error("OPENROUTER_API_KEY manquante");
  return key;
}

export function openRouterModel(
  engine: OkapiEngine = "flash",
  opts?: { vision?: boolean },
) {
  if (engine === "gpt") {
    return process.env.OPENROUTER_MODEL_GPT?.trim() || DEFAULT_GPT_MODEL;
  }
  if (engine === "gemini") {
    return process.env.OPENROUTER_MODEL_GEMINI?.trim() || DEFAULT_GEMINI_MODEL;
  }
  if (opts?.vision) {
    return (
      process.env.OPENROUTER_MODEL_VISION?.trim() ||
      (engine === "pro"
        ? process.env.OPENROUTER_MODEL_PRO?.trim()
        : process.env.OPENROUTER_MODEL_FLASH?.trim()) ||
      process.env.OPENROUTER_MODEL?.trim() ||
      "google/gemini-2.0-flash-001"
    );
  }
  if (engine === "pro") {
    return (
      process.env.OPENROUTER_MODEL_PRO?.trim() ||
      process.env.OPENROUTER_MODEL?.trim() ||
      DEFAULT_PRO_MODEL
    );
  }
  return (
    process.env.OPENROUTER_MODEL_FLASH?.trim() ||
    process.env.OPENROUTER_MODEL?.trim() ||
    DEFAULT_FLASH_MODEL
  );
}

function isModelGone(status: number, message?: string) {
  return (
    status === 404 ||
    /no endpoints found|unavailable for free|not found|is not a valid model/i.test(
      message || "",
    )
  );
}

function isPaymentBlocked(status: number, message?: string) {
  return (
    status === 402 ||
    /payment required|no credits|insufficient|can only afford|billing/i.test(
      message || "",
    )
  );
}

/** Voix française naturelle via la clé déjà utilisée pour le chat. */
export async function openRouterSpeech(text: string) {
  const key = requireOpenRouterKey();
  const model =
    process.env.OPENROUTER_TTS_MODEL?.trim() || "fish-audio/s2.1-pro-free:free";
  const voice = process.env.OPENROUTER_TTS_VOICE?.trim();
  const res = await fetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: openRouterHeaders(key),
    body: JSON.stringify({
      model,
      input: text,
      ...(voice ? { voice } : {}),
      response_format: "mp3",
      instructions:
        "Tu es un francophone de France. Lis le texte en français, avec une prononciation naturelle, des liaisons, et un ton posé de discussion. N’utilise pas d’accent anglais.",
    }),
  });
  if (!res.ok) {
    throw new Error(`speech ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function openRouterHeaders(key: string) {
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "HTTP-Referer":
      process.env.OPENROUTER_SITE_URL || "https://okapi-elf9.vercel.app",
    "X-Title": "Okapi by MMC SARL",
  };
}

async function openRouterFetch(opts: {
  key: string;
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  stream?: boolean;
  temperature?: number;
  reasoningEffort?: OkapiReasoningEffort;
  /** Pas de réflexion interne : le texte visible part tout de suite. */
  reasoningOff?: boolean;
  /** Choisit le fournisseur le plus rapide (Flash). */
  preferFast?: boolean;
}) {
  const reasoning = isReasoningModel(opts.model);
  // Opus 5.5 : temperature non supportée (400 / dégradé). Effort = le levier qualité.
  const body: Record<string, unknown> = {
    model: opts.model,
    messages: opts.messages,
    max_tokens: opts.maxTokens,
    stream: opts.stream === true,
  };
  if (opts.preferFast) {
    body.provider = { sort: "latency" };
  }
  if (opts.reasoningOff) {
    body.reasoning = { enabled: false };
  } else if (reasoning) {
    // Sans effort explicite : high. low coupait le raisonnement des questions ordinaires.
    body.reasoning = {
      effort: opts.reasoningEffort ?? "high",
      exclude: true,
    };
  } else if (typeof opts.temperature === "number") {
    body.temperature = opts.temperature;
  }
  return fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: openRouterHeaders(opts.key),
    body: JSON.stringify(body),
  });
}

function textFromContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((part) => {
      if (typeof part === "string") return part;
      if (
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof (part as { text?: unknown }).text === "string"
      ) {
        return (part as { text: string }).text;
      }
      return "";
    })
    .join("");
}

function reasoningText(choice: {
  delta?: { reasoning?: unknown; reasoning_details?: unknown };
  message?: { reasoning?: unknown; reasoning_details?: unknown };
} | undefined): string {
  if (!choice) return "";
  const details = choice.delta?.reasoning_details ?? choice.message?.reasoning_details;
  const fromDetails = Array.isArray(details)
    ? details
        .map((item) =>
          item && typeof item === "object" && "text" in item
            ? String((item as { text?: unknown }).text ?? "")
            : "",
        )
        .join("")
    : "";
  return (
    textFromContent(choice.delta?.reasoning) ||
    textFromContent(choice.message?.reasoning) ||
    fromDetails
  );
}

function choiceText(choice: {
  delta?: { content?: unknown; text?: unknown; reasoning?: unknown; reasoning_details?: unknown };
  message?: { content?: unknown; reasoning?: unknown; reasoning_details?: unknown };
  text?: unknown;
} | undefined): string {
  if (!choice) return "";
  return (
    textFromContent(choice.delta?.content) ||
    textFromContent(choice.delta?.text) ||
    textFromContent(choice.message?.content) ||
    textFromContent(choice.text)
  );
}

/** Réponse visible ; si le modèle n’a renvoyé que le raisonnement, on le prend en dernier recours. */
function choiceAnswer(choice: {
  delta?: { content?: unknown; text?: unknown; reasoning?: unknown; reasoning_details?: unknown };
  message?: { content?: unknown; reasoning?: unknown; reasoning_details?: unknown };
  text?: unknown;
} | undefined): string {
  return choiceText(choice) || reasoningText(choice);
}

/** Read OpenRouter SSE body → full text, optional per-delta callback. */
async function consumeOpenRouterSse(
  body: ReadableStream<Uint8Array>,
  onChunk?: (text: string) => void,
): Promise<string> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let buffer = "";
  let assembled = "";
  /** Dernier snapshot cumulatif (certains modèles renvoient le texte entier à chaque chunk). */
  let lastSnapshot = "";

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
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload) as {
          choices?: {
            delta?: { content?: string | null; text?: string | null };
            message?: { content?: string | null };
            text?: string;
          }[];
          error?: { message?: string };
        };
        if (json.error?.message) {
          throw new Error(json.error.message);
        }
        const piece = choiceText(json.choices?.[0]);
        if (!piece) continue;

        let neu = piece;
        // Snapshot cumulatif : n’émettre que le suffixe nouveau
        if (lastSnapshot && piece.startsWith(lastSnapshot) && piece.length > lastSnapshot.length) {
          neu = piece.slice(lastSnapshot.length);
          lastSnapshot = piece;
        } else if (lastSnapshot && lastSnapshot.startsWith(piece) && piece.length < lastSnapshot.length) {
          // Chunk plus court que le snapshot = bruit, ignorer
          neu = "";
        } else {
          // Delta classique
          lastSnapshot += piece;
        }
        if (neu) {
          assembled += neu;
          onChunk?.(neu);
        }
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.includes("JSON")) {
          throw err;
        }
        /* skip bad chunk */
      }
    }
  }

  return assembled.trim();
}

/** Completion — stream tokens via onChunk when provided (Agent live code). */
export async function openRouterComplete(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  engine?: OkapiEngine;
  reasoningEffort?: OkapiReasoningEffort;
  onChunk?: (text: string) => void;
}) {
  const key = requireOpenRouterKey();

  const engine = opts.engine ?? "flash";
  const primary = openRouterModel(engine);
  const messages: ChatMessage[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user },
  ];
  // Free models: plafonner — trop de tokens → refus / réponse vide fréquente
  // Opus : thinking + réponse partagent max_tokens → marge haute (Studio JSON).
  const rawMax = opts.maxTokens ?? 8192;
  const maxTokens = isFreeModel(primary)
    ? freeMaxTokens(rawMax)
    : isReasoningModel(primary)
      ? Math.min(Math.max(rawMax, 16_000), 48_000)
      : rawMax;
  const reasoningEffort: OkapiReasoningEffort =
    opts.reasoningEffort ??
    (engine === "pro" ? "high" : "medium");
  const wantStream = Boolean(opts.onChunk);

  async function once(model: string, stream: boolean): Promise<string> {
    const res = await openRouterFetch({
      key,
      model,
      messages,
      maxTokens,
      stream,
      reasoningEffort: isReasoningModel(model) ? reasoningEffort : undefined,
    });

    if (!res.ok) {
      const failBody = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const msg = failBody?.error?.message || "";
      if (
        (isPaymentBlocked(res.status, msg) ||
          isModelGone(res.status, msg) ||
          res.status === 429 ||
          res.status === 503) &&
        !isFreeModel(model)
      ) {
        return once(FAST_FREE_CHAT_MODEL, stream);
      }
      if (
        (isPaymentBlocked(res.status, msg) ||
          isModelGone(res.status, msg) ||
          res.status === 429 ||
          res.status === 503) &&
        isFreeModel(model)
      ) {
        const idx = FREE_CHAT_FALLBACKS.indexOf(model);
        const next = FREE_CHAT_FALLBACKS[idx + 1];
        if (next) return once(next, stream);
      }
      throw new Error(
        msg ||
          (res.status === 402
            ? "Le crédit IA Okapi est épuisé."
            : res.status === 429
              ? "Okapi reçoit beaucoup de demandes. Réessaie dans un instant."
              : `Erreur IA Okapi (${res.status})`),
      );
    }

    if (stream) {
      if (!res.body) throw new Error("Okapi a renvoyé une réponse vide.");
      return consumeOpenRouterSse(res.body, opts.onChunk);
    }

    const data = (await res.json().catch(() => null)) as {
      error?: { message?: string };
      choices?: { message?: { content?: string } }[];
    } | null;
    if (!res.ok) {
      throw new Error(
        data?.error?.message ||
          (res.status === 402
            ? "Le crédit IA Okapi est épuisé."
            : `Erreur IA Okapi (${res.status})`),
      );
    }
    return choiceAnswer(data?.choices?.[0]).trim();
  }

  let text = await once(primary, wantStream);

  // Stream vide → non-stream sur free (Opus à crédit 0 renverrait encore vide).
  if (!text && wantStream) {
    text = await once(FAST_FREE_CHAT_MODEL, false);
    if (text && opts.onChunk) opts.onChunk(text);
  }

  text = stripModelSafetyFooter(text);
  if (!text) throw new Error("Okapi a renvoyé une réponse vide.");
  return text;
}

/** Streaming text response for chat. */
export async function streamOpenRouterChat(opts: {
  system: string;
  engine?: OkapiEngine;
  messages: ChatMessage[];
  vision?: boolean;
  temperature?: number;
  reasoningEffort?: OkapiReasoningEffort;
}): Promise<Response> {
  const key = requireOpenRouterKey();

  const vision = Boolean(opts.vision);
  const engine = opts.engine ?? "flash";
  const primary = openRouterModel(engine, { vision });
  const fallback = vision ? FREE_VISION_FALLBACK : FAST_FREE_CHAT_MODEL;
  const messages: ChatMessage[] = [
    { role: "system", content: opts.system },
    ...opts.messages,
  ];
  const temperature = opts.temperature ?? 0.4;
  const reasoningEffort = opts.reasoningEffort;
  const maxTokens = isReasoningModel(primary)
    ? reasoningEffort === "xhigh"
      ? 12_000
      : reasoningEffort === "high"
        ? 6_000
        : 2_048
    : 2048;
  const preferFast = engine !== "pro";

  async function tryModels(
    models: string[],
    stream: boolean,
  ): Promise<Response | null> {
    let last: Response | null = null;
    for (const model of models) {
      if (last?.body) await last.body.cancel().catch(() => undefined);
      last = await openRouterFetch({
        key,
        model,
        messages,
        maxTokens: isFreeModel(model)
          ? freeMaxTokens(maxTokens)
          : maxTokens,
        stream,
        temperature,
        reasoningEffort: isReasoningModel(model) ? reasoningEffort : undefined,
        preferFast: preferFast || isFreeModel(model),
      });
      if (last.ok && last.body) return last;
      const failBody = (await last.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const msg = failBody?.error?.message || "";
      // Continuer la chaîne sur crédit / modèle mort / surcharge / param invalide
      const keepGoing =
        isPaymentBlocked(last.status, msg) ||
        isModelGone(last.status, msg) ||
        last.status === 429 ||
        last.status === 400 ||
        last.status === 503 ||
        (vision &&
          /vision|image|multimodal|content type|not support/i.test(msg));
      if (!keepGoing) {
        throw new Error(
          msg ||
            (last.status === 402
              ? "Le crédit IA Okapi est épuisé."
              : `Erreur IA Okapi (${last.status})`),
        );
      }
    }
    return last;
  }

  const paidThenFree = vision
    ? [primary, fallback].filter((m, i, a) => a.indexOf(m) === i)
    : [primary, ...FREE_CHAT_FALLBACKS].filter(
        (m, i, a) => a.indexOf(m) === i,
      );

  const upstream = await tryModels(paidThenFree, true);

  if (!upstream?.ok || !upstream.body) {
    const fail = upstream
      ? ((await upstream.json().catch(() => null)) as {
          error?: { message?: string };
        } | null)
      : null;
    throw new Error(
      fail?.error?.message ||
        (upstream?.status === 402
          ? "Le crédit IA Okapi est épuisé. Recharge OpenRouter ou pose une clé avec crédit."
          : upstream?.status === 429
            ? "Okapi reçoit beaucoup de demandes. Réessaie dans un instant."
            : "Okapi n’a pas pu répondre. Réessaie dans quelques secondes."),
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();

  const readable = new ReadableStream({
    async start(controller) {
      let buffer = "";
      let assembled = "";
      try {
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
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload) as {
                choices?: {
                  delta?: { content?: string };
                  message?: { content?: string };
                }[];
              };
              const piece = choiceText(json.choices?.[0]);
              if (!piece) continue;

              let neu = piece;
              if (assembled && piece.startsWith(assembled) && piece.length > assembled.length) {
                neu = piece.slice(assembled.length);
                assembled = piece;
              } else if (assembled && assembled.startsWith(piece) && piece.length < assembled.length) {
                neu = "";
              } else {
                assembled += piece;
              }
              if (
                neu &&
                !/^(?:User|Response|Assistant)\s+Safety\s*:/i.test(neu.trim())
              ) {
                controller.enqueue(encoder.encode(neu));
              }
            } catch {
              /* skip bad chunk */
            }
          }
        }
        if (!stripModelSafetyFooter(assembled)) {
          // Stream vide → rejouer en non-stream sur free (pas Opus à crédit 0)
          const recoverModels = vision
            ? [primary, fallback]
            : FREE_CHAT_FALLBACKS;
          for (const model of recoverModels) {
            const retry = await openRouterFetch({
              key,
              model,
              messages,
              maxTokens: isFreeModel(model)
                ? freeMaxTokens(maxTokens)
                : Math.max(maxTokens, 4_096),
              stream: false,
              temperature,
              reasoningEffort: isReasoningModel(model)
                ? reasoningEffort
                : undefined,
              preferFast: true,
            });
            if (!retry.ok) continue;
            const data = (await retry.json().catch(() => null)) as {
              choices?: { message?: { content?: unknown } }[];
            } | null;
            const recovered = stripModelSafetyFooter(
              choiceAnswer(data?.choices?.[0]),
            );
            if (recovered) {
              controller.enqueue(encoder.encode(recovered));
              break;
            }
          }
        }
        controller.close();
      } catch (err) {
        controller.enqueue(encoder.encode(`\n\n${friendlyLlmError(err)}`));
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Okapi-Provider": "okapi",
    },
  });
}

/** Modèles image à essayer (ordre). Opus = texte seulement — images = modèles dédiés. */
export function openRouterImageModels(): string[] {
  const primary = process.env.OPENROUTER_IMAGE_MODEL?.trim();
  const list = [
    primary,
    // Catalogue Image API OpenRouter (Opus / Claude ne génèrent pas d’images)
    "google/gemini-3.1-flash-image",
    "google/gemini-2.5-flash-image",
    "google/gemini-3.1-flash-lite-image",
    "black-forest-labs/flux.2-flex",
    "black-forest-labs/flux.2-pro",
  ].filter((m): m is string => Boolean(m));
  return [...new Set(list)];
}

/** @deprecated use openRouterImageModels */
export function openRouterImageModel() {
  return openRouterImageModels()[0]!;
}

function extractImageDataUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;

  // /api/v1/images → data[].b64_json | url | b64
  const data = root.data;
  if (Array.isArray(data) && data[0] && typeof data[0] === "object") {
    const first = data[0] as Record<string, unknown>;
    const b64 =
      (typeof first.b64_json === "string" && first.b64_json) ||
      (typeof first.b64 === "string" && first.b64) ||
      null;
    if (b64 && b64.length > 32) {
      const mt =
        typeof first.media_type === "string"
          ? first.media_type
          : typeof first.mime_type === "string"
            ? first.mime_type
            : "image/png";
      return `data:${mt};base64,${b64}`;
    }
    if (typeof first.url === "string" && /^https?:|^data:/.test(first.url)) {
      return first.url;
    }
    // Certains providers : { image_url: { url } }
    const nested = (first as { image_url?: { url?: string } }).image_url?.url;
    if (nested && /^https?:|^data:/.test(nested)) return nested;
  }

  // Racine images[]
  const topImages = root.images;
  if (Array.isArray(topImages)) {
    for (const im of topImages) {
      if (!im || typeof im !== "object") continue;
      const url = (im as { image_url?: { url?: string }; url?: string }).image_url
        ?.url || (im as { url?: string }).url;
      if (url && /^https?:|^data:/.test(url)) return url;
    }
  }

  // chat/completions → choices[0].message.images[] or content parts
  const choices = root.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const msg = (choices[0] as { message?: Record<string, unknown> }).message;
    if (msg) {
      const images = msg.images;
      if (Array.isArray(images)) {
        for (const im of images) {
          if (!im || typeof im !== "object") continue;
          const url = (im as { image_url?: { url?: string } }).image_url?.url;
          if (url && /^https?:|^data:/.test(url)) return url;
        }
      }
      const content = msg.content;
      if (Array.isArray(content)) {
        for (const part of content) {
          if (!part || typeof part !== "object") continue;
          const url = (part as { image_url?: { url?: string } }).image_url
            ?.url;
          if (url && /^https?:|^data:/.test(url)) return url;
        }
      }
      if (typeof content === "string") {
        const m = content.match(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]+/);
        if (m?.[0]) return m[0];
      }
    }
  }
  return null;
}

/**
 * Génère une image via OpenRouter (même clé que le chat).
 * Retourne data URL + modèle, ou error pour l’UI.
 */
export async function generateOpenRouterImage(
  prompt: string,
  opts?: { timeoutMs?: number },
): Promise<
  | { dataUrl: string; model: string; error?: undefined }
  | { dataUrl?: undefined; model?: string; error: string }
  | null
> {
  if (!openRouterConfigured()) return null;
  const key = requireOpenRouterKey();
  const timeoutMs = opts?.timeoutMs ?? 55_000;
  const userPrompt = `Create exactly this image. Keep the requested subject, place, people, animals and objects. Do not replace the request with a different portrait or scene. Request: ${prompt.trim().slice(0, 400)}`;
  const models = openRouterImageModels();
  const errors: string[] = [];

  for (const model of models) {
    // A) Dedicated images API
    try {
      const imgRes = await fetch("https://openrouter.ai/api/v1/images", {
        method: "POST",
        headers: openRouterHeaders(key),
        body: JSON.stringify({
          model,
          prompt: userPrompt,
          aspect_ratio: "4:3",
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const imgText = await imgRes.text();
      let imgJson: unknown = null;
      try {
        imgJson = JSON.parse(imgText);
      } catch {
        /* ignore */
      }
      if (imgRes.ok) {
        const dataUrl = extractImageDataUrl(imgJson);
        if (dataUrl) return { dataUrl, model };
        errors.push(`${model} /images: réponse sans image`);
      } else {
        const errMsg =
          (imgJson as { error?: { message?: string } } | null)?.error
            ?.message || imgText.slice(0, 160);
        errors.push(`${model} /images ${imgRes.status}: ${errMsg}`);
        if (imgRes.status === 402) {
          return {
            error:
              "Crédit IA image épuisé. Réessaie plus tard, ou vérifie le crédit image Okapi.",
          };
        }
      }
    } catch (e) {
      errors.push(
        `${model} /images: ${e instanceof Error ? e.message : "timeout"}`,
      );
    }

    // B) Chat + modalities
    try {
      const chatRes = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: openRouterHeaders(key),
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: userPrompt }],
            modalities: ["image", "text"],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      const chatText = await chatRes.text();
      let chatJson: unknown = null;
      try {
        chatJson = JSON.parse(chatText);
      } catch {
        /* ignore */
      }
      if (chatRes.ok) {
        const dataUrl = extractImageDataUrl(chatJson);
        if (dataUrl) return { dataUrl, model };
        errors.push(`${model} chat: pas d’image dans la réponse`);
      } else {
        const errMsg =
          (chatJson as { error?: { message?: string } } | null)?.error
            ?.message || chatText.slice(0, 160);
        errors.push(`${model} chat ${chatRes.status}: ${errMsg}`);
        if (chatRes.status === 402) {
          return {
            error:
              "Crédit IA image épuisé. Réessaie plus tard, ou vérifie le crédit image Okapi.",
          };
        }
      }
    } catch (e) {
      errors.push(
        `${model} chat: ${e instanceof Error ? e.message : "timeout"}`,
      );
    }
  }

  return {
    error:
      "Okapi n’a pas pu générer l’image pour le moment. Réessaie ou vérifie le crédit IA Okapi.",
  };
}
