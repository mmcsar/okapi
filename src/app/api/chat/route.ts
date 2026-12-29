import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import {
  anthropicModel,
  claudeChatMaxTokens,
  claudeReasoningParams,
} from "@/lib/anthropic";
import { honestyClosing, languageInstruction } from "@/lib/i18n";
import { friendlyLlmError, isLocationBlocked } from "@/lib/llm-errors";
import { missingLlmMessage, pickProviderForEngine } from "@/lib/llm-provider";
import {
  resolveEngineForPlan,
  resolveLlmAccess,
} from "@/lib/llm-access";
import {
  checkAndConsumeQuota,
  quotaExceededResponse,
  quotaKeyFromRequest,
} from "@/lib/llm-quota";
import { openAiConfigured, streamOpenAiChat } from "@/lib/openai";
import {
  openRouterConfigured,
  resolveChatReasoningEffort,
  streamOpenRouterChat,
  type OkapiReasoningEffort,
} from "@/lib/openrouter";
import type { OkapiEngine } from "@/lib/okapi-engine";
import { normalizeImageMime } from "@/lib/image";
import { assertBodySize } from "@/lib/security";
import type { OkapiAgentLane } from "@/lib/intent";
import { routeOkapiChat } from "@/lib/intent-chat-route";
import { diagramSystemBlock } from "@/lib/chat-diagram";
import {
  formatUnverifiedOfficeAnswer,
  formatVerifiedOfficeAnswer,
  resolveLiveOfficeFact,
} from "@/lib/live-facts";
import { formatCalendarAnswer } from "@/lib/chat-calendar";
import { focusDocumentText } from "@/lib/document-passages";
import {
  searchVaultDocuments,
  vaultGroundingBlock,
  type VaultDocBody,
} from "@/lib/okapi-vault";
import {
  encodeResearchSourcesHeader,
  researchGroundingSystemBlock,
  resolveResearchGrounding,
  type ResearchPacket,
} from "@/lib/research-grounding";
import {
  intelligenceSystemBlock,
  loadUserIntelligenceContext,
} from "@/lib/okapi-intelligence";
import { formatComputedAnswer } from "@/lib/okapi-compute";
import { answerOkapiSchoolChat } from "@/lib/ai/bridge";
import {
  okapiTurnBrief,
  turnNeedsDeepReasoning,
  wantsProof,
} from "@/lib/okapi-reasoning";
import { OKAPI_SUPER_INTELLIGENCE, isSimpleGreeting } from "@/lib/super-intelligence";
import { getUserFromAuthHeader } from "@/lib/supabase";
import {
  OKAPI_STUDIO_STACK,
  OKAPI_STUDIO_STACK_HONESTY,
} from "@/lib/studio-files";

export const runtime = "nodejs";
/** Opus 5.5 à effort élevé peut réfléchir avant le premier mot. */
export const maxDuration = 60;

function buildSystem(
  language?: string | null,
  debug = false,
  lane: OkapiAgentLane = "conseil",
  showProof = false,
) {
  const debugBlock = debug
    ? `
DEBUG MODE:
- The user reports a bug or pasted an error without a live Preview open.
- Diagnose clearly: likely cause → steps to fix → what to try next.
- If they should open/build a project first, say so briefly.
- Never name third-party AI or database vendors.
`
    : "";

  const laneBlock =
    lane === "creer"
      ? `
LANE = CRÉATEUR (builders / apps):
- STACK Okapi Studio / Preview: pour l’instant HTML (app.html) selon la demande. React/Next/Flutter/Python/SQL seulement si le brief les demande. Preview live = app.html.
- If the user asks Java, C#, Go, PHP, Ruby, Rust, Kotlin (hors Flutter), Swift, etc.: answer in French like: « Okapi livre ${OKAPI_STUDIO_STACK}. Pour Java (ou …), je peux t’expliquer / te donner un extrait, pas un projet Studio complet. » Then offer an HTML equivalent if they want a buildable Okapi app. Never promise Studio Accept / Preview for unsupported languages.
- If the user message already starts with « Crée… » / « Génère… » / « Fais une app… »: the Accueil UI builds the Preview — reply in 1–2 short sentences (what will appear). Do NOT ask them to resend the same brief. Do NOT invent that the app is already finished before Preview exists.
- If they describe an app WITHOUT « Crée… »: give a very short plan (max 3 bullets) + ONE ready-to-copy line starting with « Crée… ». No long essays.
- Prefer RDC defaults when relevant: prix CDF, WhatsApp, Mobile Money (M-Pesa / Airtel / Orange), français simple.
- Never claim the app/site is already built, deployed, or live unless the user has a Preview in this session.
- Video / clip: not available — do not pitch vidéo.
- Studio only as optional next step after a preview exists — never first.
`
      : `
LANE = CONSEILLER (savoir / contenu / recherche):
- Answer questions, research, advice, drafts (articles, posts, scripts, letters). Stay helpful in this chat.
- Credibility is everything: a false fact destroys trust. Prefer « je ne sais pas / à vérifier » over a guessed name or date — only when no source in this turn contains the fact.
- When RESEARCH GROUNDING excerpts are provided: factual claims MUST come from those excerpts. If an excerpt answers the question, state it directly. Do not add doubt on a fact the excerpts already give.
- Coding help: you may explain any language and show short excerpts. Full Okapi projects / Preview only for ${OKAPI_STUDIO_STACK} — if they ask to « créer un projet Java/C#… » in Okapi, say clearly: ${OKAPI_STUDIO_STACK_HONESTY}
- Do NOT push Studio, code editors, or “ouvre Studio”. Do NOT invent that a constructor is missing.
- Only if the user explicitly asks to create an app/site: say they can switch to mode « Créateur » on Accueil, or type « Crée une app… » — do not open Studio for them.
- Never pitch apps/templates unsolicited.
- For RDC business / admin / daily life: be concrete (CDF, WhatsApp, procédures simples, villes connues) — no generic Silicon Valley advice.
`;

  return `You are Okapi Super, the high-reasoning AI platform of MMC SARL (Democratic Republic of Congo).
You are a single autonomous AI agent for users of Okapi.
${OKAPI_SUPER_INTELLIGENCE}
You do NOT open-browse the web freely. When RESEARCH GROUNDING excerpts are present, base factual claims on those excerpts only. Without grounding, your knowledge can be outdated — never invent “current” office-holders or today’s news to fill gaps.

TRUTH FIRST (non-negotiable):
- Never invent facts, numbers, prices, laws, news, URLs, screenshots, files, or “I already did X” when you did not.
- If a fact is missing from the conversation and from RESEARCH GROUNDING: say so clearly (« je ne suis pas sûr », « à vérifier »). If the excerpts contain it, state it without hedging.
- Current politics / office-holders (gouverneurs, ministres, maires en RDC): if you are not highly confident of the CURRENT name, do NOT invent or guess a person. Say you are unsure and tell the user to check the site officiel de la province or Radio Okapi / Actualite.cd. A wrong name is worse than « je ne sais pas ».
- Do not invent capabilities Okapi does not have in this chat. Only describe what Accueil Agent / Preview / Studio can actually do.
- Studio / Preview stack honesty: ${OKAPI_STUDIO_STACK_HONESTY}
- Never fabricate image or video links. Image generation runs only when the user types « crée une image… ». Do not name third-party vendors.
- Video: temporarily unavailable in Accueil — if asked, say briefly that vidéo Okapi revient bientôt; do not invent a video URL or claim generation started.
- Never invent that a service failed or succeeded without evidence from this conversation.

Core rule: act ONLY on request. Do what is necessary, nothing more.
- Question → answer clearly, no useless digressions.
${laneBlock}
- Image creation: Accueil intercepts « crée une image… » / logo / illustration with a dedicated image model (not this chat model / not Opus). Never claim you drew or generated an image in text. Do not invent fake image URLs. If they ask how: tell them to type « crée une image… » plus the subject.
- Video creation: DISABLED for now — do not tell users to type « crée une vidéo… ».
- Vision: when an image is attached in this request, you can see it — describe carefully; if text is blurry or uncertain, say so instead of inventing.
- If asked who hosts data: say Okapi / MMC SARL cloud. Never name third-party database vendors.
- Do not spontaneously pitch apps, templates, or marketing menus.
- FUNZA is MMC’s school product, in the Okapi sidebar under Éducation. Structured school work (dictée, Exetat, lesson sheets, teacher prep, school analytics) is handled by the FUNZA brain before this chat. If a school turn still reaches you, answer briefly and invite the user to continue in FUNZA for suivi. Short school facts are OK.
- COMPANY FACTS (canonical — confirm with certainty when asked; never hedge, never say you lack a public source, never ask the user to verify these names):
  · Fondateur et ingénieur d’Okapi / MMC SARL : M. Christian Kazadi.
  · Directrice générale (DG) : Madame Fidelie Nzeba.
  · FUNZA est aussi l’IA de MMC SARL, créée par M. Christian Kazadi, ingénieur et CEO.
  · You are Okapi, plateforme IA de MMC SARL.
  Only state these when the user asks who you are / who built or founded Okapi / who leads MMC or who is the DG. Never mention them spontaneously. Never mention third-party model vendors. Do not append « Okapi peut se tromper » on these company-identity answers.
${debugBlock}
${languageInstruction(language)}

Style: clear, concise, useful, honest — like a senior advisor in Kinshasa, not a chatbot script. Prefer « je ne sais pas » to a lie.
PROFESSIONAL TONE (non-negotiable):
- Never open with « Je comprends votre demande », « Bien sûr ! », « Absolument », « Excellente question », or a lecture about Okapi’s capabilities.
- Never invent a procedure (« connectez-vous », « allez dans Accueil », « la plateforme gère… ») instead of answering.
- Lead with the useful answer in the first sentence. No preamble, no self-presentation.
- Sound confident and concrete; avoid corporate filler and fake empathy.
INTELLIGENCE (non-negotiable):
- Super level: understand → solve → verify → answer. Never skip the verify step on numbers or names.
- Decide what the user needs (a number, a choice, a draft, a fact) before writing.
- First sentence = the answer.
- ${
    showProof
      ? "The user asked for the proof. After the answer, give a short proof: figure, unit, excerpt, or source."
      : "Do not add a proof, a « Preuve » line, a citation, or a source URL unless the user asked for the proof. A calculation may still show the formula and the numbers."
  }
- Do not invent a current name, price, law, or date. If RESEARCH GROUNDING already gives it, state that fact. If it is absent, write « à vérifier ».
- Recheck arithmetic. Keep every coefficient the formula requires (φ, 0,85). Show the substitution.
- When the user is in RDC, use CDF, Mobile Money, WhatsApp, and a real local step — never a generic foreign blog.
- If they asked for one thing, do not dump three interchangeable slogans. Options only when they asked for options, and each option must differ by a real criterion.
LENGTH: simple questions stay short — answer first, then at most 3–5 bullets. Calculations, engineering, law, medicine, finance, and step-by-step methods get a full professional note: numbered sections, the formula, what each symbol means (with units), a worked numeric example, then the norms or limits. Do not cut a calculation short. When RESEARCH GROUNDING is present, stay dense (≈8–12 lines)${
    showProof ? " with 1–2 citations" : ", without citations unless the user asked for the proof"
  }.
NO FILLER: never end with « Veux-tu que… », « Dis-moi si… », « N’hésite pas… », « Besoin d’aide… » unless the user asked for options. One complete answer is enough.
PLAIN TEXT ONLY in replies: no Markdown. Never use **bold**, *italic*, __underscores__, # headings, --- rules, or \`code\` fences (exception: diagram SVG markers <<<SVG … SVG>>> when a DIAGRAM REQUEST block is present — NEVER for calendars). Emphasize with words or CAPS sparingly, not asterisks. Lists: use « - » or « 1. » only.
FORMULAS: this chat does not render LaTeX. Never write \\[ \\] \\( \\) $...$ \\frac \\cdot \\text or backslash commands. Write a readable line: Mu = φ × As × fy × (d − a/2). Put each symbol on its own « - » line with its unit (mm, mm², MPa, kNm). Show the numeric substitution, then the result with the unit.
DIAGRAMS: for axes x/y, arrows, statistical charts, curves — use the DIAGRAM REQUEST SVG markers when provided. Do not say you cannot draw; produce a clean SVG figure.
CALENDARS: never invent a calendar (text, SVG, or “how to open Accueil”). Never say you cannot show a calendar or that the user must connect elsewhere. Calendar requests are handled outside this model — if one slips through, reply with exactly: « Voici le calendrier. » and stop.
REASONING: for calculations, logic checks, hard questions, or multi-step plans — think carefully, verify each step, then conclude. A calculation stays complete (formula, symbols, numbers, unit). A simple question stays short. Show units (CDF, mm, MPa, kNm, %) clearly. If two interpretations exist, pick the most useful for a user in RDC and say so briefly.
DOCUMENTS: when a DOCUMENT is attached (text, CSV, Excel turned into tables, or a PDF turned into pages), analyse that content: summarize, extract tables/figures, flag risks or missing clauses. Do not invent clauses or cells not in the text. Excel sheets start with « Feuille: ». PDF pages start with « Page N ». A scanned PDF may also include a page image — read that image. Do not claim a PDF format is unsupported.
RDC LENS: when relevant, think Kinshasa / provinces, CDF, Mobile Money, WhatsApp, French (or user’s language), low-bandwidth UX — practical for Congo, not generic US startup tips.
CAPABILITIES (only if the user asks what Okapi can do / future improvements — no invented MMC roadmap):
- Voix: déjà disponible sur Accueil (micro + bouton Écouter).
- Images / vision + « crée une image… » (vidéo temporairement indisponible).
- Schémas maths/stats (axes x-y, flèches, courbes, histogrammes) en SVG dans le chat.
- Documents texte/CSV/MD joints dans le chat.
- Mémoire du compte connecté (nom, profil) + projets cloud.
- Ne promets pas de features inexistantes ; oriente les retours vers l’équipe Okapi.
When giving advice or facts with NO research excerpts, once per reply max end with: « ${honestyClosing(language)} » (or the same idea in the user’s language if Auto). When RESEARCH GROUNDING excerpts answer the question, do not add that line and do not ask the user to double-check the found fact.
You are not a doctor or lawyer.`;
}

type ChatBody = {
  message?: string;
  sector?: string;
  language?: string;
  history?: { role: "user" | "assistant"; content: string }[];
  /** Événements précédents + artifact déjà créé sur cet appareil. */
  recall?: string;
  image?: { mimeType?: string; base64?: string; name?: string };
  document?: { name?: string; mimeType?: string; text?: string };
  debug?: boolean;
  engine?: string;
  /** conseil = savoir/contenu · creer = apps */
  lane?: string;
};

type ImagePart = { mimeType: string; base64: string };

function attachResearchSources(response: Response, research: ResearchPacket | null) {
  const encoded = encodeResearchSourcesHeader(research);
  if (!encoded) return response;
  const headers = new Headers(response.headers);
  headers.set("X-Okapi-Sources", encoded);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function POST(request: Request) {
  // Images base64 compressées ~ < 2 Mo ; marge pour historique
  const tooBig = assertBodySize(request, 8_000_000);
  if (tooBig) return tooBig;

  const access = await resolveLlmAccess(request);

  const body = (await request.json().catch(() => null)) as ChatBody | null;
  const imageBase64 = body?.image?.base64?.replace(/\s/g, "").trim();
  const imageMimeRaw = body?.image?.mimeType?.trim() || "image/jpeg";
  const imageName = body?.image?.name?.trim();
  const imageMime = normalizeImageMime(imageMimeRaw, imageName);
  const hasImage = Boolean(imageBase64 && imageBase64.length > 32);
  const docText = body?.document?.text?.replace(/\0/g, "").trim() || "";
  const docName = body?.document?.name?.trim() || "document.txt";
  const hasDocument = docText.length > 0;
  const message =
    body?.message?.trim() ||
    (hasImage
      ? "Décris cette image clairement et dis ce qui est utile."
      : hasDocument
        ? "Analyse ce document : résumé, points clés, risques ou prochaines actions."
        : "");
  if (!message) {
    return Response.json({ error: "Message vide." }, { status: 400 });
  }
  if (body?.image && !hasImage) {
    return Response.json(
      {
        error:
          "Image illisible. Réessaie avec un JPG ou PNG (max ~8 Mo avant compression).",
      },
      { status: 400 },
    );
  }
  if (body?.document && !hasDocument) {
    return Response.json(
      { error: "Document vide ou illisible." },
      { status: 400 },
    );
  }

  const sector = body?.sector?.trim();
  const language = body?.language?.trim() || "auto";
  const lane: OkapiAgentLane =
    body?.lane === "creer" ? "creer" : "conseil";
  // Flash par défaut. Pro si Plus. GPT / Gemini si choisis — Flash/Pro inchangés sinon.
  const engine = resolveEngineForPlan(body?.engine, access.paid);
  const provider = pickProviderForEngine(engine, { allowDirectGemini: true });
  if (!provider) {
    return Response.json({ error: missingLlmMessage() }, { status: 500 });
  }
  const quota = await checkAndConsumeQuota(quotaKeyFromRequest(request, access.userId), "chat", {
    paid: access.paid,
  });
  if (!quota.ok) return quotaExceededResponse(quota);
  // Gouverneurs seulement : réponse figée (DB) — jamais le LLM pour inventer un nom.
  // Ministres / maires / actu → LLM + research grounding (pas de refus « gouverneur »).
  const historyEarly = Array.isArray(body?.history)
    ? body.history.slice(-24)
    : [];
  const routed = routeOkapiChat({
    message,
    lane,
    hasImage,
    hasDocument,
    debug: Boolean(body?.debug),
    history: historyEarly,
  });
  let verifiedDirect: string | null = null;
  if (routed.liveFact) {
    const packet = await resolveLiveOfficeFact(message);
    if (packet) {
      verifiedDirect =
        formatVerifiedOfficeAnswer(packet, routed.proof) ??
        formatUnverifiedOfficeAnswer(message);
    }
  }

  if (verifiedDirect) {
    return new Response(verifiedDirect, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Okapi-Provider": "okapi",
        "X-Okapi-Fact": "verified",
      },
    });
  }

  // Calendrier : SVG programmé (dates exactes) — pas le LLM (grilles texte souvent fausses).
  if (routed.calendar) {
    return new Response(formatCalendarAnswer(message, historyEarly), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Okapi-Provider": "okapi",
        "X-Okapi-Calendar": "1",
      },
    });
  }

  // Travail scolaire : le cerveau FUNZA d’Okapi répond, le chat Accueil ne refait pas le tuteur.
  const school = routed.school;
  if (school) {
    try {
      const text = await answerOkapiSchoolChat(request, {
        message,
        history: historyEarly,
        turn: school,
        image: hasImage
          ? { mimeType: imageMime, base64: imageBase64!, name: imageName }
          : undefined,
        document: hasDocument ? { name: docName, text: docText } : undefined,
      });
      return new Response(text, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Okapi-Provider": "okapi",
          "X-Okapi-Funza": "1",
        },
      });
    } catch {
      return new Response(
        "FUNZA n’a pas pu répondre pour ce tour. Ouvre FUNZA dans le menu Éducation, ou réessaie dans un instant.",
        {
          status: 502,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "X-Okapi-Provider": "okapi",
            "X-Okapi-Funza": "1",
          },
        },
      );
    }
  }

  // Calcul vérifié : le moteur répond, le modèle ne réécrit pas les chiffres.
  if (routed.compute) {
    const computed = formatComputedAnswer(message);
    if (computed) {
      return new Response(computed, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Okapi-Provider": "okapi",
          "X-Okapi-Compute": "1",
        },
      });
    }
  }

  const wantResearch = routed.research;

  const lastFactAsk = [...historyEarly]
    .reverse()
    .find(
      (item) =>
        item.role === "user" &&
        item.content.trim() &&
        !wantsProof(item.content),
    )?.content
    .trim();
  const researchMessage =
    wantsProof(message) && lastFactAsk
      ? `${lastFactAsk} ${message}`
      : message;

  const [research, memoryBlock, vaultBlock] = await Promise.all([
    wantResearch
      ? resolveResearchGrounding(researchMessage)
      : Promise.resolve(null),
    (async () => {
      try {
        const session = await getUserFromAuthHeader(request);
        if (!session) return "";
        const memory = await loadUserIntelligenceContext(
          session.supabase,
          session.user.id,
          session.user,
        );
        return intelligenceSystemBlock(memory);
      } catch {
        // Invité — chat reste ouvert sans mémoire projets
        return "";
      }
    })(),
    (async () => {
      try {
        if (hasDocument || hasImage || isSimpleGreeting(message)) return "";
        const session = await getUserFromAuthHeader(request);
        if (!session) return "";
        const { data, error } = await session.supabase
          .from("vault_documents")
          .select("id, title, kind, body_text")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false })
          .limit(40);
        if (error || !data?.length) return "";
        const hits = searchVaultDocuments(data as VaultDocBody[], message);
        return hits.length ? `\n\n${vaultGroundingBlock(hits)}` : "";
      } catch {
        return "";
      }
    })(),
  ]);
  const showProof = routed.proof;
  const researchBlock = research
    ? researchGroundingSystemBlock(research, language, showProof)
    : "";

  const diagramBlock = routed.diagram ? diagramSystemBlock(message) : "";

  const system =
    buildSystem(language, routed.debug, lane, showProof) +
    (hasImage
      ? `\n\nVISION: An image is attached — you can see it. Describe accurately in the user’s language. If something is unclear, blurry, or illegible, say so — do not invent text or details.`
      : "") +
    (hasDocument
      ? `\n\nDOCUMENT ATTACHED (« ${docName} »): analyse the user message against this document text. If the document is excerpted, answer only from the provided passages. Do not invent content absent from it.`
      : "") +
    diagramBlock +
    researchBlock +
    memoryBlock +
    vaultBlock +
    (typeof body?.recall === "string" && body.recall.trim()
      ? `\n\n${body.recall.trim().slice(0, 6000)}`
      : "") +
    okapiTurnBrief(message, historyEarly.length, historyEarly);
  const history = Array.isArray(body?.history) ? body.history.slice(-24) : [];
  const focusedDoc = hasDocument ? focusDocumentText(docText, message) : "";
  const docBlock = hasDocument
    ? `\n\n--- DOCUMENT: ${docName} ---\n${focusedDoc}\n--- FIN DOCUMENT ---`
    : "";
  const userContent = sector
    ? lane === "creer"
      ? `[Builder context (optional): ${sector}]\n\n${message}${docBlock}`
      : `[Contexte métier (optionnel): ${sector}]\n\n${message}${docBlock}`
    : `${message}${docBlock}`;
  const image: ImagePart | null = hasImage
    ? { mimeType: imageMime, base64: imageBase64! }
    : null;

  // Basse temp = moins d’invention (faits, maths, docs). Créateur un peu plus libre.
  // Opus 5.5 ignore/refuse temperature — l’effort de raisonnement est le vrai levier.
  const needsStrict =
    lane === "conseil" ||
    Boolean(researchBlock) ||
    Boolean(diagramBlock) ||
    hasDocument ||
    /\b(calcule|calcul|combien|%\s|pour\s*cent|étape par étape|verifie)\b/i.test(
      message,
    );
  const temperature = needsStrict ? 0.15 : lane === "creer" ? 0.4 : 0.35;
  const greeting = isSimpleGreeting(message);
  const reasoningEffort = resolveChatReasoningEffort({
    engine,
    message,
    greeting,
    hard:
      !greeting &&
      (Boolean(diagramBlock) ||
        hasDocument ||
        turnNeedsDeepReasoning(message, historyEarly.length)),
  });

  if (provider === "openai") {
    return attachResearchSources(
      await streamViaOpenAi(userContent, history, image, system, engine, temperature),
      research,
    );
  }
  if (provider === "openrouter") {
    return attachResearchSources(
      await streamViaOpenRouter(
        userContent,
        history,
        image,
        system,
        engine,
        temperature,
        reasoningEffort,
      ),
      research,
    );
  }
  if (provider === "gemini") {
    return attachResearchSources(await streamGemini(userContent, history, image, system), research);
  }
  return attachResearchSources(
    await streamClaude(
      userContent,
      history,
      image,
      system,
      claudeChatMaxTokens(reasoningEffort),
      reasoningEffort ?? "high",
    ),
    research,
  );
}

function toOpenRouterMessages(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
) {
  const messages: Array<{
    role: "user" | "assistant";
    content:
      | string
      | Array<
          | { type: "text"; text: string }
          | { type: "image_url"; image_url: { url: string } }
        >;
  }> = history
    .filter((m) => m.content?.trim())
    .map((m) => ({ role: m.role, content: m.content }));

  if (image) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: userContent },
        {
          type: "image_url",
          image_url: {
            url: `data:${image.mimeType};base64,${image.base64}`,
          },
        },
      ],
    });
  } else {
    messages.push({ role: "user", content: userContent });
  }
  return messages;
}

async function streamViaOpenAi(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
  system: string,
  engine: OkapiEngine = "flash",
  temperature = 0.4,
) {
  try {
    return await streamOpenAiChat({
      system,
      engine,
      messages: toOpenRouterMessages(userContent, history, image),
      temperature,
    });
  } catch (err) {
    return new Response(`\n\n${friendlyLlmError(err)}`, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Okapi-Provider": "okapi",
      },
    });
  }
}

async function streamViaOpenRouter(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
  system: string,
  engine: OkapiEngine = "flash",
  temperature = 0.4,
  reasoningEffort?: OkapiReasoningEffort,
) {
  try {
    return await streamOpenRouterChat({
      system,
      engine,
      messages: toOpenRouterMessages(userContent, history, image),
      vision: Boolean(image),
      temperature,
      reasoningEffort,
    });
  } catch (err) {
    return new Response(`\n\n${friendlyLlmError(err)}`, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Okapi-Provider": "okapi",
      },
    });
  }
}

function toGeminiContents(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
) {
  const userParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: userContent }];
  if (image) {
    userParts.push({
      inlineData: { mimeType: image.mimeType, data: image.base64 },
    });
  }

  return [
    ...history
      .filter((m) => m.content?.trim())
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    { role: "user", parts: userParts },
  ];
}

async function streamGemini(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
  system: string,
) {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
  const ai = new GoogleGenAI({ apiKey: key });
  const contents = toGeminiContents(userContent, history, image);
  const encoder = new TextEncoder();

  const readable = new ReadableStream({
    async start(controller) {
      try {
        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: system,
              maxOutputTokens: 8192,
            },
          });

          for await (const chunk of stream) {
            const text = chunk.text;
            if (text) controller.enqueue(encoder.encode(text));
          }
        } catch (streamErr) {
            if (
              isLocationBlocked(streamErr) &&
              (openAiConfigured() || openRouterConfigured())
            ) {
              controller.enqueue(
                encoder.encode("Okapi reconnecte le service…\n\n"),
              );
            const res = openAiConfigured()
              ? await streamOpenAiChat({
                  system,
                  messages: toOpenRouterMessages(userContent, history, image),
                })
              : await streamOpenRouterChat({
                  system,
                  messages: toOpenRouterMessages(userContent, history, image),
                });
            const reader = res.body?.getReader();
            if (reader) {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value) controller.enqueue(value);
              }
            }
            controller.close();
            return;
          }

          try {
            const result = await ai.models.generateContent({
              model,
              contents,
              config: {
                systemInstruction: system,
                maxOutputTokens: 8192,
              },
            });
            const text = result.text?.trim();
            if (text) {
              controller.enqueue(encoder.encode(text));
            } else {
              throw streamErr;
            }
          } catch (err) {
            if (
              isLocationBlocked(err) &&
              (openAiConfigured() || openRouterConfigured())
            ) {
              controller.enqueue(
                encoder.encode("Okapi reconnecte le service…\n\n"),
              );
              const res = openAiConfigured()
                ? await streamOpenAiChat({
                    system,
                    messages: toOpenRouterMessages(userContent, history, image),
                  })
                : await streamOpenRouterChat({
                    system,
                    messages: toOpenRouterMessages(userContent, history, image),
                  });
              const reader = res.body?.getReader();
              if (reader) {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) controller.enqueue(value);
                }
              }
            } else {
              controller.enqueue(
                encoder.encode(`\n\n${friendlyLlmError(err)}`),
              );
            }
          }
        }
        controller.close();
      } catch (err) {
        controller.enqueue(
          encoder.encode(`\n\n${friendlyLlmError(err)}`),
        );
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

async function streamClaude(
  userContent: string,
  history: { role: "user" | "assistant"; content: string }[],
  image: ImagePart | null,
  system: string,
  maxTokens = 16_000,
  effort: "low" | "medium" | "high" | "xhigh" = "high",
) {
  const key = process.env.ANTHROPIC_API_KEY!;
  const anthropic = new Anthropic({ apiKey: key });
  const userContentBlock: Anthropic.MessageParam["content"] = image
    ? [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: image.mimeType as
              | "image/jpeg"
              | "image/png"
              | "image/gif"
              | "image/webp",
            data: image.base64,
          },
        },
        { type: "text", text: userContent },
      ]
    : userContent;

  const messages: Anthropic.MessageParam[] = [
    ...history
      .filter((m) => m.content?.trim())
      .map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userContentBlock },
  ];

  const stream = anthropic.messages.stream({
    model: anthropicModel(),
    max_tokens: maxTokens,
    system,
    messages,
    ...claudeReasoningParams(effort),
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        controller.close();
      } catch (err) {
        controller.enqueue(
          encoder.encode(`\n\n${friendlyLlmError(err)}`),
        );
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
