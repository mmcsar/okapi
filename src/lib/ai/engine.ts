import Anthropic from "@anthropic-ai/sdk";

import { funzaImageStatus } from "@/lib/ai/image";
import { buildSystemPrompt } from "@/lib/ai/prompts";
import type {
  AiCorrection,
  AiCorrectionItem,
  AiDictation,
  AiExercise,
  AiQuiz,
  AiQuizQuestion,
  AiReply,
  AiRequest,
  RagHit,
  TeacherPack,
} from "@/lib/ai/types";
import { holdDialogueReply } from "@/lib/ai/tutor-dialogue";
import { holdTutorExtras } from "@/lib/ai/types";

type ModelPayload = {
  reply?: string;
  formula?: string;
  steps?: string[];
  example?: string;
  exercise?: Partial<AiExercise>;
  quiz?: Partial<AiQuiz>;
  correction?: Partial<AiCorrection>;
  pack?: Partial<TeacherPack>;
  dictation?: Partial<AiDictation>;
  followUps?: string[];
};

export type FunzaAiStatus = {
  configured: boolean;
  provider: "funza-model" | "funza-local";
  model: string;
  endpoint: string;
  imageConfigured: boolean;
  imageProvider: "funza-local" | "google" | "openai" | "funza-image";
  imageModel: string;
  imageEndpoint: string;
};

type FunzaLlmRoute = {
  key: string;
  base: string;
  model: string;
  kind: "openrouter" | "openai" | "funza" | "grok" | "anthropic";
};

function grokApiKey() {
  return process.env.XAI_API_KEY?.trim() || process.env.GROK_API_KEY?.trim() || "";
}

function grokModel() {
  return process.env.GROK_MODEL?.trim() || process.env.XAI_MODEL?.trim() || "grok-4.7";
}

function grokBase() {
  return (process.env.GROK_API_URL?.trim() || process.env.XAI_API_URL?.trim() || "https://api.x.ai/v1").replace(
    /\/$/,
    "",
  );
}

/** Grok (xAI) si la clé est posée, sinon même pile qu’Okapi Agent. */
function funzaLlmRoute(): FunzaLlmRoute | null {
  const funzaKey = process.env.FUNZA_AI_API_KEY?.trim();
  if (funzaKey) {
    return {
      key: funzaKey,
      base: (process.env.FUNZA_AI_API_URL?.trim() || "https://api.openai.com/v1").replace(
        /\/$/,
        "",
      ),
      model: process.env.FUNZA_AI_MODEL?.trim() || "gpt-5-mini",
      kind: "funza",
    };
  }
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    return {
      key: anthropicKey,
      base: "https://api.anthropic.com/v1",
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5",
      kind: "anthropic",
    };
  }
  const grokKey = grokApiKey();
  if (grokKey) {
    return {
      key: grokKey,
      base: grokBase(),
      model: grokModel(),
      kind: "grok",
    };
  }
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey) {
    const explicit = process.env.FUNZA_AI_MODEL?.trim();
    return {
      key: openRouterKey,
      base: "https://openrouter.ai/api/v1",
      model:
        explicit && explicit.includes("/")
          ? explicit
          : process.env.OPENROUTER_MODEL_FLASH?.trim() ||
            process.env.OPENROUTER_MODEL?.trim() ||
            "anthropic/claude-opus-5.5",
      kind: "openrouter",
    };
  }
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    return {
      key: openAiKey,
      base: "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL?.trim() || "gpt-5-mini",
      kind: "openai",
    };
  }
  return null;
}

function isReasoningModel(model: string) {
  if (/haiku|flash|mini|lite|fast/i.test(model)) return false;
  return /claude-opus|claude-sonnet-5|anthropic\/claude|^grok-4|nemotron|glm-5/i.test(model);
}

/** Tours qui méritent le modèle lourd. Le reste part sur le modèle rapide. */
function needsDeepModel(request: AiRequest) {
  if (request.dialoguePhase) return false;
  return (
    request.action === "correct" ||
    request.action === "quiz" ||
    request.action === "exam" ||
    request.module === "exam" ||
    request.module === "teacher" ||
    request.module === "analytics" ||
    Boolean(request.attachment)
  );
}

function fastModel(route: FunzaLlmRoute) {
  const explicit = process.env.FUNZA_FAST_MODEL?.trim();
  if (explicit) return explicit;
  if (route.kind === "anthropic") return "claude-haiku-5-5";
  if (route.kind === "openrouter") return "anthropic/claude-haiku-5.5";
  if (route.kind === "grok") return "grok-4.7-fast";
  return route.model;
}

function funzaReasoningEffort(request: AiRequest) {
  if (request.dialoguePhase) return "medium";
  const text = request.message.toLowerCase();
  if (
    request.action === "correct" ||
    request.action === "quiz" ||
    request.module === "exam" ||
    Boolean(request.attachment) ||
    /\b(calcule|equation|équation|ohm|corrige|exetat|dissertation|pourquoi|preuve|moyenne|aire)\b/.test(text)
  ) {
    return "xhigh";
  }
  return "high";
}

/** Même secours qu’Okapi Agent quand Opus n’a plus de crédit. */
const OPENROUTER_FREE_FALLBACKS = [
  process.env.OPENROUTER_MODEL_FREE?.trim(),
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "openrouter/free",
].filter((model, index, list): model is string => Boolean(model) && list.indexOf(model) === index);

let paidBlockedUntil = 0;
const rateLimitedUntil = new Map<string, number>();

function isFreeModel(model: string) {
  return model === "openrouter/free" || /:free$/i.test(model);
}

function shouldRetryStatus(status: number) {
  return status === 0 || [404, 408, 429, 500, 502, 503].includes(status);
}

const GROK_MODEL_FALLBACKS = [
  grokModel(),
  "grok-4.7",
  "grok-4.6",
  "grok-4.5",
  "grok-4",
].filter((model, index, list) => list.indexOf(model) === index);

function chatHeaders(route: FunzaLlmRoute) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${route.key}`,
  };
  if (route.kind === "openrouter") {
    headers["HTTP-Referer"] =
      process.env.OPENROUTER_SITE_URL || "https://okapi-elf9.vercel.app";
    headers["X-Title"] = "FUNZA by MMC SARL";
  }
  return headers;
}

function chatMessages(request: AiRequest) {
  const history = (request.history ?? []).slice(-16).map((item) => ({
    role: item.role === "assistant" ? "assistant" : "user",
    content: typeof item.content === "string" ? item.content : String(item.content ?? ""),
  }));
  return [
    ...history,
    {
      role: "user" as const,
      content: request.attachment?.imageDataUrl
        ? [
            { type: "text" as const, text: request.message },
            { type: "image_url" as const, image_url: { url: request.attachment.imageDataUrl } },
          ]
        : request.message,
    },
  ];
}

export function funzaAiStatus(): FunzaAiStatus {
  const route = funzaLlmRoute();
  return {
    configured: Boolean(route),
    provider: route ? "funza-model" : "funza-local",
    model: route?.model || "",
    endpoint: route?.base || "",
    ...funzaImageStatus(),
  };
}

function messageText(content: unknown) {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function choiceText(choice: { message?: { content?: unknown; reasoning?: unknown; reasoning_details?: unknown }; text?: unknown } | undefined) {
  if (!choice) return "";
  const details = Array.isArray(choice.message?.reasoning_details)
    ? choice.message.reasoning_details
        .map((item) => (item && typeof item === "object" && "text" in item ? String((item as { text?: unknown }).text ?? "") : ""))
        .join("")
    : "";
  return messageText(choice.message?.content) || messageText(choice.message?.reasoning) || details.trim() || messageText(choice.text);
}

function extractJson(text: string): ModelPayload | null {
  const candidates = [text.trim()];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const braced = text.match(/\{[\s\S]*\}/);
  if (braced?.[0]) candidates.push(braced[0]);
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as ModelPayload;
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

function asStringList(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : undefined;
}

async function callChatCompletions(
  request: AiRequest,
  sources: RagHit[],
  jsonMode: boolean,
  modelOverride?: string,
) {
  const route = funzaLlmRoute();
  if (!route) {
    return { ok: false as const, status: 0, detail: "Aucune clé LLM" };
  }
  const model = modelOverride || route.model;
  const reasoning = isReasoningModel(model);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    isFreeModel(model) ? 15_000 : reasoning ? 60_000 : 20_000,
  );
  const maxTokens = reasoning ? 8_000 : request.dialoguePhase ? 700 : 2_000;
  if (route.kind === "anthropic") {
    try {
      return await callAnthropic(route, request, sources, model, maxTokens, controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }
  const body: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: buildSystemPrompt(request.module, request.profile, request.action ?? "ask", sources, request.message, request.diagnosisBlock, request.dialoguePhase) },
      ...chatMessages(request),
    ],
  };
  if (route.kind === "openrouter") {
    body.reasoning = reasoning
      ? { effort: funzaReasoningEffort(request), exclude: true }
      : { enabled: false, exclude: true };
  } else if (route.kind === "openai" || route.kind === "funza") {
    body.temperature = 0.2;
  }
  // Claude via OpenRouter refuse souvent json_object (400). Le prompt impose déjà du JSON.
  if (jsonMode && route.kind !== "openrouter") {
    body.response_format = { type: "json_object" };
  }
  try {
    const response = await fetch(`${route.base}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: chatHeaders(route),
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return { ok: false as const, status: response.status, detail };
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown; reasoning?: unknown; reasoning_details?: unknown }; text?: unknown }>;
    };
    const text = choiceText(data.choices?.[0]);
    return { ok: true as const, text };
  } catch (error) {
    return { ok: false as const, status: 0, detail: error instanceof Error ? error.message : "API injoignable" };
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropic(
  route: FunzaLlmRoute,
  request: AiRequest,
  sources: RagHit[],
  model: string,
  maxTokens: number,
  signal: AbortSignal,
) {
  const anthropic = new Anthropic({ apiKey: route.key });
  const history = (request.history ?? [])
    .slice(-16)
    .filter((item) => typeof item.content === "string" && item.content.trim())
    .map((item) => ({ role: item.role === "assistant" ? ("assistant" as const) : ("user" as const), content: item.content }));
  const image = request.attachment?.imageDataUrl?.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/);
  const userContent: Anthropic.MessageParam["content"] = image
    ? [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: image[1] as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: image[2],
          },
        },
        { type: "text", text: request.message },
      ]
    : request.message;
  try {
    const effort = funzaReasoningEffort(request);
    const res = await anthropic.messages.create(
      {
        model,
        max_tokens: Math.max(maxTokens, 12_000),
        system: buildSystemPrompt(
          request.module,
          request.profile,
          request.action ?? "ask",
          sources,
          request.message,
          request.diagnosisBlock,
          request.dialoguePhase,
        ),
        messages: [...history, { role: "user", content: userContent }],
        thinking: { type: "adaptive", display: "omitted" },
        output_config: {
          effort: effort === "xhigh" ? "xhigh" : effort === "medium" ? "medium" : "high",
        },
      },
      { signal },
    );
    const text = res.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    return { ok: true as const, text };
  } catch (error) {
    const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 0;
    return { ok: false as const, status, detail: error instanceof Error ? error.message : "API injoignable" };
  }
}

export async function askFunzaModel(request: AiRequest, sources: RagHit[]): Promise<{ text: string; payload: ModelPayload | null } | null> {
  const route = funzaLlmRoute();
  if (!route) return null;

  const wantJson = route.kind !== "openrouter";
  const primary = needsDeepModel(request) ? route.model : fastModel(route);
  const paidChain = [primary, route.model].filter((model, index, list) => list.indexOf(model) === index);
  const models =
    route.kind === "openrouter"
      ? [...paidChain, ...OPENROUTER_FREE_FALLBACKS.filter((model) => !paidChain.includes(model))]
      : route.kind === "grok"
        ? [...paidChain, ...GROK_MODEL_FALLBACKS.filter((model) => !paidChain.includes(model))]
        : paidChain;

  let lastDetail = "Aucune tentative";
  let skipPaid = route.kind === "openrouter" && Date.now() < paidBlockedUntil;
  for (const model of models) {
    if (skipPaid && route.kind === "openrouter" && !isFreeModel(model)) continue;
    if ((rateLimitedUntil.get(model) ?? 0) > Date.now()) continue;
    let result = await callChatCompletions(request, sources, wantJson, model);
    if ((!result.ok && (result.status === 400 || result.status === 422)) || (result.ok && !result.text && wantJson)) {
      result = await callChatCompletions(request, sources, false, model);
    }
    if (result.ok && result.text) {
      return { text: result.text, payload: extractJson(result.text) };
    }
    lastDetail = result.ok ? "réponse vide" : `${result.status || "réseau"} : ${result.detail.slice(0, 300)}`;
    if (!result.ok && result.status === 402) {
      paidBlockedUntil = Date.now() + 10 * 60_000;
      skipPaid = true;
      console.warn(`[FUNZA AI] ${model} @ ${route.base} → crédit insuffisant, passage au modèle de secours`);
      continue;
    }
    if (!result.ok && result.status === 429) {
      rateLimitedUntil.set(model, Date.now() + 60_000);
    }
    if ((result.ok && !result.text) || (!result.ok && shouldRetryStatus(result.status))) {
      console.warn(`[FUNZA AI] ${model} @ ${route.base} → ${lastDetail}`);
      continue;
    }
    console.warn(`[FUNZA AI] ${model} @ ${route.base} → ${lastDetail}`);
    return null;
  }
  console.warn(`[FUNZA AI] ${route.model} @ ${route.base} → ${lastDetail}`);
  return null;
}

function exerciseFrom(value: Partial<AiExercise> | undefined, fallback?: AiExercise) {
  if (!value?.prompt) return fallback;
  return {
    prompt: value.prompt,
    hint: value.hint || fallback?.hint || "",
    answer: value.answer || fallback?.answer || "",
  };
}

function correctionFrom(value: Partial<AiCorrection> | undefined, fallback?: AiCorrection): AiCorrection | undefined {
  const items: AiCorrectionItem[] = Array.isArray(value?.items)
    ? value.items
        .map((item) => ({
          label: String(item?.label ?? "").trim(),
          status: (item?.status === "ok" || item?.status === "missing" ? item.status : "fix") as AiCorrectionItem["status"],
          student: String(item?.student ?? "").trim(),
          expected: String(item?.expected ?? "").trim(),
          why: String(item?.why ?? "").trim(),
        }))
        .filter((item) => item.label || item.expected || item.why)
    : [];
  if (!value?.verdict && !items.length) return fallback;
  return {
    verdict: value?.verdict?.trim() || fallback?.verdict || "Correction",
    score: value?.score?.trim() || fallback?.score || "",
    items: items.length ? items : fallback?.items ?? [],
    method: asStringList(value?.method) ?? fallback?.method ?? [],
  };
}

function quizFrom(value: Partial<AiQuiz> | undefined, fallback?: AiQuiz): AiQuiz | undefined {
  const questions: AiQuizQuestion[] = Array.isArray(value?.questions)
    ? value.questions
        .map((item, index) => {
          const question = item as Partial<AiQuizQuestion>;
          const kind: AiQuizQuestion["kind"] =
            question.kind === "erreur" || question.kind === "si" || question.kind === "expliquer" ? question.kind : "pourquoi";
          return {
            id: String(question.id ?? `q${index + 1}`),
            prompt: String(question.prompt ?? "").trim(),
            kind,
            hint: String(question.hint ?? "").trim(),
            expected: String(question.expected ?? "").trim(),
          };
        })
        .filter((item) => item.prompt)
    : [];
  if (!questions.length) return fallback;
  return {
    title: value?.title?.trim() || fallback?.title || "Questionnaire de raisonnement",
    goal: value?.goal?.trim() || fallback?.goal || "Justifier chaque réponse.",
    questions,
  };
}

function dictationFrom(value: Partial<AiDictation> | undefined, fallback?: AiDictation): AiDictation | undefined {
  const text = value?.text?.trim() || fallback?.text || "";
  if (!text) return fallback;
  const phrases = asStringList(value?.phrases) ?? fallback?.phrases ?? text.split(/(?<=[.!?])\s+/).map((item) => item.trim()).filter(Boolean);
  return {
    title: value?.title?.trim() || fallback?.title || "Dictée",
    text,
    phrases,
    hint: value?.hint?.trim() || fallback?.hint || "Écoute, puis écris ce que tu as entendu.",
  };
}

function packFrom(value: Partial<TeacherPack> | undefined, fallback?: TeacherPack) {
  if (!value) return fallback;
  return {
    title: value.title || fallback?.title || "Proposition pédagogique",
    questions: asStringList(value.questions) ?? fallback?.questions ?? [],
    exercises: asStringList(value.exercises) ?? fallback?.exercises ?? [],
    rubric: asStringList(value.rubric) ?? fallback?.rubric ?? [],
    answers: asStringList(value.answers) ?? fallback?.answers ?? [],
    pedagogy: asStringList(value.pedagogy) ?? fallback?.pedagogy ?? [],
  };
}

export function buildModelReply(
  request: AiRequest,
  sources: RagHit[],
  result: { text: string; payload: ModelPayload | null },
  fallback: AiReply,
): AiReply {
  const payload = result.payload;
  const reply = payload?.reply?.trim() || result.text;
  const built = holdTutorExtras(
    {
      module: request.module,
      reply,
      formula: payload?.formula?.trim() || undefined,
      steps: asStringList(payload?.steps),
      example: payload?.example?.trim() || undefined,
      exercise: exerciseFrom(payload?.exercise, request.module === "exam" ? fallback.exercise : undefined),
      quiz: quizFrom(payload?.quiz, request.action === "quiz" || fallback.quiz ? fallback.quiz : undefined),
      correction: correctionFrom(payload?.correction, request.action === "correct" || request.module === "exam" ? fallback.correction : undefined),
      dictation: dictationFrom(
        payload?.dictation,
        request.action === "dictate" || fallback.dictation ? fallback.dictation : undefined,
      ),
      pack: request.module === "teacher" ? packFrom(payload?.pack, fallback.pack) : undefined,
      sources,
      provider: "funza-model",
      followUps: asStringList(payload?.followUps) ?? fallback.followUps,
      disclaimer:
        request.module === "analytics"
          ? "L'IA fournit des indicateurs à examiner. Elle ne décide pas qu'un élève échoue ni qu'un enseignant est mauvais."
          : request.module === "teacher"
            ? "FUNZA Enseignant propose. L'enseignant valide toujours le contenu."
            : fallback.disclaimer,
      phase: request.dialoguePhase ? "dialogue" : "teach",
    },
    request.action,
    request.message,
  );
  return request.dialoguePhase ? holdDialogueReply(built) : built;
}
