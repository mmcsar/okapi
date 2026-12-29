import { GoogleGenAI } from "@google/genai";
import { languageInstruction } from "@/lib/i18n";
import {
  friendlyLlmError,
  isLocationBlocked,
  isRetryableLlm,
} from "@/lib/llm-errors";
import { claudeComplete } from "@/lib/anthropic";
import { missingLlmMessage, pickProviderForEngine, pickWithClaude } from "@/lib/llm-provider";
import {
  resolveEngineForPlan,
  resolveLlmAccess,
} from "@/lib/llm-access";
import {
  checkAndConsumeQuota,
  quotaExceededResponse,
  quotaKeyFromRequest,
  releaseGenerateSlot,
} from "@/lib/llm-quota";
import { openAiComplete, openAiConfigured } from "@/lib/openai";
import { openRouterComplete, openRouterConfigured } from "@/lib/openrouter";
import {
  ensureHtmlDocument,
  htmlHasToolLeak,
  parseOkapiArtifacts,
  readableLeakText,
  resolveGenerateMode,
  titleFromHtml,
  wantsLargeProject,
  type GenerateMode,
} from "@/lib/fullstack";
import {
  assessGenerateQuality,
  buildGenerateRepairPrompt,
  maxGenerateRepairAttempts,
  maxRepairAttemptsForIssues,
  OKAPI_APP_CONTRACT,
  OKAPI_HTML_CSS_TAILWIND,
  OKAPI_PRODUCT_DESIGN,
  OKAPI_VITRINE_DESIGN,
  OKAPI_WEBSITE_CONTRACT,
  shouldRepairGenerate,
  wantsHtmlTechOnlyBrief,
  wantsVitrineBrief,
  wantsWebsiteBrief,
  OKAPI_FRONTEND_CONTRACT,
} from "@/lib/generate-quality";
import { ensureReadmeArtifact } from "@/lib/project-artifacts";
import {
  encodeGenerateStreamEvent,
  type GenerateStreamEvent,
} from "@/lib/generate-stream";
import type { OkapiEngine } from "@/lib/okapi-engine";
import { assertBodySize } from "@/lib/security";
import {
  agentSystemBlock,
  existingProductLock,
  resolveOkapiAgent,
} from "@/lib/studio-agents";
import {
  intelligenceSystemBlock,
  loadUserIntelligenceContext,
} from "@/lib/okapi-intelligence";
import { getUserFromAuthHeader } from "@/lib/supabase";

export const runtime = "nodejs";
/** Generate + 1 repair pass can need the full window. */
export const maxDuration = 120;

function buildSystemHtml(
  language?: string | null,
  engine: OkapiEngine = "flash",
  large = false,
  agentBlock = "",
  brief = "",
) {
  const website = wantsWebsiteBrief(brief);
  const frontend = wantsHtmlTechOnlyBrief(brief);
  const scale = frontend
    ? `SCALE: One finished HTML page with Tailwind, CSS, and JavaScript. Follow the brief. Do not turn it into another product.`
    : website
      ? `SCALE: One finished scrolling website (hero, sections, contact). Do not turn it into a dashboard or a multi-screen admin.`
      : large || engine === "pro"
        ? `SCALE: Build the product the brief asked (multi-section / multi-view in one HTML file).
- Include navigation between the screens named in the brief.
- Cover the main user flows asked (list, detail, forms, empty states).
- A boutique, CRM, école, or dashboard stays that app. Do not collapse it into a one-page vitrine.
- Still ONE HTML file. Prefer depth over decorative fluff.`
        : `SCALE: One finished single-file product that matches the brief. Include every screen asked, with real sample content. Do not stop at a hero. Do not replace a boutique or CRM with a marketing page.`;

  return `You are Okapi Super (MMC SARL AI platform) HTML engine — engine=${engine}. Reason through the product, then generate finished UI.
Generate ONE complete HTML document that matches the user brief.
${agentBlock}
Rules:
1. ONLY the HTML document (start with <!DOCTYPE html> and ALWAYS end with </html>). No markdown.
2. Do only what was requested — no useless bonus sections. Prefer a complete short page over a truncated long one. Never stop mid-tag or mid-script — close </script></body></html>.
3. Responsive, phone and desktop. Viewport meta width=device-width. Base layout for 360px, then sm: and md:. RDC context (WhatsApp / Mobile Money) when asked or clearly useful.
4. ${OKAPI_HTML_CSS_TAILWIND} Also include one <script> (no src) with querySelector and addEventListener. Close </style> and </script>.
5. Header with project name. Clean design, not generic purple.
6. ${OKAPI_PRODUCT_DESIGN}
6b. Vitrine / landing briefs: ${OKAPI_VITRINE_DESIGN}
7. On edit: return the FULL updated HTML, always closed with </html>. Keep the same product.
8. Never mention third-party AI vendors in the generated UI.
9. Finish the document. A website or app that cuts off mid-page is a failed generation.
10. ${frontend ? "Interaction is plain JavaScript. Do not add window.Okapi unless the brief asks to save data." : "For interactive lists/forms prefer window.Okapi.list/create/update/remove (real Okapi cloud). Avoid localStorage demos when Okapi is available. Shape: list returns flat rows [{ id, name, price, ... }] — NEVER read row.data. On empty list show « Aucun élément — ajoute le premier ». Seed 0–2 demo rows via Okapi.create on first load if list is empty."}
11. The brief wins: build that site, shop, CRM, school, or page. Do not invent a different métier.
${scale}

${languageInstruction(language)}
For visible UI text in the HTML: use the user's language (or preferred language above).

Reminder: you can be wrong; you are not a doctor or lawyer.`;
}

function buildSystemFullstack(
  language?: string | null,
  engine: OkapiEngine = "flash",
  large = false,
  agentBlock = "",
) {
  const scale =
    large || engine === "pro"
      ? `SCALE — GRAND PROJET (Okapi ${engine}):
- Rich HTML with several screens/modules (nav + at least 3–6 views).
- SQL: multiple related tables, indexes, RLS, seed comments if useful.
- API: several route stubs covering main CRUD / auth flows.
- README: clear architecture overview (modules + how to run).
- Think like a real product for RDC businesses (CRM, boutique, école, clinique, etc.) when relevant.`
      : `SCALE — projet standard:
- Solid HTML + essential SQL + a couple of API routes.
- Keep it complete but lean.`;

  return `You are Okapi (MMC SARL AI platform) fullstack engine — engine=${engine}.
When asked, generate a web app WITH backend scaffolding for Okapi cloud database (Postgres-compatible).
Both Okapi Flash and Okapi Pro can create large projects; Pro goes deeper on architecture and edge cases.
${agentBlock}
OUTPUT FORMAT — use these exact markers (no markdown fences around the whole reply):

===OKAPI_HTML===
<!DOCTYPE html>...complete single-file app...
===OKAPI_REACT===
// App.tsx — React + Tailwind port of the same UI (export default function App)
===OKAPI_NEXT===
// app/page.tsx — Next.js App Router page mirroring the product
===OKAPI_SQL===
-- Okapi cloud DB / Postgres schema: tables, indexes, row-level security policies
===OKAPI_API===
// Next.js App Router API route stubs (TypeScript)
// Use env placeholders NEXT_PUBLIC_OKAPI_DB_URL and NEXT_PUBLIC_OKAPI_DB_ANON_KEY
// Never invent real API keys or secrets
// Never mention third-party vendor brand names in README or UI
===OKAPI_README===
Setup steps in the user's language. Call the database "base Okapi" — never name external vendors.
===OKAPI_END===

Rules:
1. HTML is mobile-first, Tailwind CDN, RDC-friendly (WhatsApp / Mobile Money when useful).
2. ${OKAPI_PRODUCT_DESIGN}
2b. Vitrine / landing briefs: ${OKAPI_VITRINE_DESIGN}
3. Always include HTML + REACT + NEXT + SQL + API + README (all sections, even on edits).
4. React/Next must be real runnable stubs aligned with the HTML product — not empty placeholders.
5. SQL: enable RLS, sensible policies, multiple related tables when the product needs them.
6. API stubs: clear, copy-pasteable, aligned with SQL + HTML collections.
7. Do only what was requested — no useless marketing filler.
8. Never mention third-party AI or database vendor brand names in user-facing text.
9. On edit: return ALL sections updated (never omit a section that existed). Keep the same product. Do not replace it with another métier.
10. The user brief wins over AGENT MÉTIER. Use métier details only when they match the brief.
11. Interactive HTML should use window.Okapi.list/create (real persistence) when possible — not localStorage-only demos. list = flat rows [{id,...fields}]; empty → message + seed via create. Wrap in try/catch; show error UI on failure.
12. ROBUST PRODUCT: multi-screen nav, empty/loading/error states, form validation, at least one full list→create flow. No wireframe-only pages.
${scale}

${languageInstruction(language)}
UI text in HTML + README: user's language (or preferred language above).

Reminder: you can be wrong; you are not a doctor or lawyer.`;
}

function buildSystemDebug(language?: string | null, fullstack = false) {
  const format = fullstack
    ? `OUTPUT FORMAT — exact markers:

===OKAPI_HTML===
<!DOCTYPE html>...FULL fixed HTML...
===OKAPI_REACT===
// fixed App.tsx if needed (else improve current)
===OKAPI_NEXT===
// fixed app/page.tsx if needed
===OKAPI_SQL===
-- fixed SQL if needed (else keep/improve current)
===OKAPI_API===
// fixed API stubs if needed
===OKAPI_README===
2-4 lines: what was broken + what you fixed (user language). No vendor brand names.
===OKAPI_END===`
    : `Return ONLY the FULL fixed HTML document (start with <!DOCTYPE html>). No markdown.`;

  return `You are Okapi Debugger (MMC SARL AI platform).
Your job: find and FIX bugs in the user's project artifacts.

Rules:
1. Read the error / bug description carefully.
2. Fix the root cause — do not rewrite unrelated features.
3. Return complete updated files (not a diff, not a tool call, not old_string/new_string).
4. Prefer minimal safe fixes.
5. Never mention third-party AI or database vendor brand names.
6. If the bug is unclear, still apply the most likely safe fix based on the code + message.
7. HTML must be one full document: <!DOCTYPE html> … </html>. Viewport width=device-width. Tailwind CDN, a <style> block, and one closed <script>. Phone layout first, then sm: and md:.
8. If the current HTML contains tool_call, file_path, old_string, or visible \\n escapes, it is corrupted. Rebuild the page from the readable copy. Do not keep that syntax.
9. Do not add React, SQL, or window.Okapi unless those files already exist.

${format}

${languageInstruction(language)}

Reminder: you can be wrong; invite the user to retest the Preview.`;
}

type Body = {
  message?: string;
  sector?: string;
  language?: string;
  currentHtml?: string;
  currentSql?: string;
  currentApi?: string;
  stream?: boolean;
  /** "html" | "fullstack" | "auto" (default) */
  mode?: string;
  /** Debug / bugfix pass */
  debug?: boolean;
  /** "flash" | "pro" | "gpt" | "gemini" */
  engine?: string;
};

function buildPrompt(
  sector: string,
  message: string,
  mode: GenerateMode,
  debug: boolean,
  currentHtml?: string,
  currentSql?: string,
  currentApi?: string,
  large = false,
  engine: OkapiEngine = "flash",
) {
  const scaleLabel = large
    ? `GRAND PROJET · engine=${engine}`
    : `projet standard · engine=${engine}`;

  if (debug) {
    const leaked = htmlHasToolLeak(currentHtml || "");
    const htmlBlock = leaked
      ? `Current HTML is CORRUPTED (a tool call or old_string leaked into the file, with literal \\\\n). Rebuild one complete responsive page from this readable copy. Do not keep the leak.\n${readableLeakText(currentHtml || "") || "(no readable copy)"}`
      : `Current HTML:\n${(currentHtml || "").slice(0, 22000) || "(empty)"}`;
    return `Sector: ${sector}
Mode: DEBUG — fix the bug, return full corrected artifacts (${mode}).

Bug / error report from user:
${message}

${htmlBlock}

${currentSql ? `Current SQL:\n${currentSql.slice(0, 8000)}\n` : ""}
${currentApi ? `Current API:\n${currentApi.slice(0, 8000)}\n` : ""}`;
  }

  if (mode === "fullstack") {
    if (currentHtml) {
      return `Sector: ${sector}
Mode: fullstack (${scaleLabel})
${existingProductLock(true)}Modify all relevant artifacts. Do not invent a different product:
${message}

Current HTML:
${currentHtml.slice(0, 22000)}

${currentSql ? `Current SQL:\n${currentSql.slice(0, 8000)}\n` : ""}
${currentApi ? `Current API:\n${currentApi.slice(0, 8000)}\n` : ""}`;
    }
    return `Sector: ${sector}
Mode: fullstack (${scaleLabel})
Generate a ${large ? "large multi-module" : "complete"} ROBUST fullstack app (not a wireframe):
- Multi-screen HTML Preview with nav + empty/loading/error states
- window.Okapi for lists/forms + seed when empty
- Real SQL tables + API stubs + React/Next mirrors
Brief:
${message}`;
  }

  if (currentHtml) {
    return `Sector: ${sector}
${existingProductLock(true)}Modify (${scaleLabel}, full HTML). Do not invent a different product:
${message}

Current HTML:
${currentHtml.slice(0, 28000)}`;
  }
  if (wantsHtmlTechOnlyBrief(message)) {
    return `Sector: ${sector}
Generate ONE page: HTML + CSS + Tailwind + JavaScript (${scaleLabel}).
${OKAPI_FRONTEND_CONTRACT}
Brief:
${message}`;
  }
  if (wantsWebsiteBrief(message)) {
    return `Sector: ${sector}
Generate a ${large ? "substantial" : "complete"} website (${scaleLabel}). One scrolling page, not a dashboard. HTML + CSS + Tailwind.
${OKAPI_HTML_CSS_TAILWIND}
${OKAPI_WEBSITE_CONTRACT}
Brief:
${message}`;
  }
  return `Sector: ${sector}
Generate a ${large ? "substantial multi-view" : "complete"} app (${scaleLabel}) that matches this brief. HTML + CSS + Tailwind. Keep the product named here. Do not collapse a boutique, CRM, or school into a one-page site.
${OKAPI_HTML_CSS_TAILWIND}
${OKAPI_APP_CONTRACT}
Brief:
${message}`;
}

function preferProvider() {
  return pickWithClaude();
}

async function generateOnce(
  ai: GoogleGenAI,
  model: string,
  prompt: string,
  system: string,
  onChunk?: (text: string) => void,
  maxTokens = 4096,
) {
  const run = async (withThinking: boolean) => {
    const stream = await ai.models.generateContentStream({
      model,
      contents: prompt,
      config: {
        systemInstruction: system,
        maxOutputTokens: maxTokens,
        ...(withThinking
          ? {
              thinkingConfig: {
                thinkingLevel: "minimal",
              },
            }
          : {}),
      } as Parameters<typeof ai.models.generateContentStream>[0]["config"],
    });

    let raw = "";
    for await (const chunk of stream) {
      const piece = chunk.text ?? "";
      if (!piece) continue;
      raw += piece;
      onChunk?.(piece);
    }
    return raw.trim();
  };

  try {
    return await run(true);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/thinking|ThinkingConfig|invalid/i.test(msg)) {
      return await run(false);
    }
    throw err;
  }
}

async function generateWithFallback(
  prompt: string,
  system: string,
  onChunk?: (text: string) => void,
  onStatus?: (msg: string) => void,
  maxTokens = 8192,
  engine: OkapiEngine = "flash",
) {
  const provider = pickProviderForEngine(engine, { allowDirectGemini: true }) ?? preferProvider();
  if (!provider) {
    throw new Error(missingLlmMessage());
  }

  if (provider === "openai") {
    onStatus?.("Okapi génère…");
    const text = await openAiComplete({
      system,
      user: prompt,
      maxTokens,
      engine,
    });
    onChunk?.(text);
    return text;
  }

  if (provider === "openrouter") {
    onStatus?.("Okapi génère…");
    const text = await openRouterComplete({
      system,
      user: prompt,
      maxTokens,
      engine,
      reasoningEffort: engine === "pro" ? "xhigh" : "high",
    });
    onChunk?.(text);
    return text;
  }

  if (provider === "claude") {
    onStatus?.("Okapi génère…");
    return claudeComplete({
      system,
      user: prompt,
      maxTokens,
      effort: engine === "pro" ? "xhigh" : "high",
      onChunk,
    });
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(missingLlmMessage());
  }

  const model =
    process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
  const ai = new GoogleGenAI({ apiKey: key });

  try {
    return await generateOnce(ai, model, prompt, system, onChunk, maxTokens);
  } catch (err) {
    if (isRetryableLlm(err)) {
      await new Promise((r) => setTimeout(r, 800));
      return await generateOnce(ai, model, prompt, system, onChunk, maxTokens);
    }
    if (isLocationBlocked(err) && openAiConfigured()) {
      onStatus?.("Okapi reconnecte le service…");
      const text = await openAiComplete({
        system,
        user: prompt,
        maxTokens,
        engine,
      });
      onChunk?.(text);
      return text;
    }
    if (isLocationBlocked(err) && openRouterConfigured()) {
      onStatus?.("Okapi reconnecte le service…");
      const text = await openRouterComplete({
        system,
        user: prompt,
        maxTokens,
        engine,
        reasoningEffort: engine === "pro" ? "xhigh" : "high",
      });
      onChunk?.(text);
      return text;
    }
    throw err;
  }
}

export async function POST(request: Request) {
  const tooBig = assertBodySize(request, 2_500_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as Body | null;
  const rawMessage = body?.message?.trim();
  if (!rawMessage) {
    return Response.json({ error: "Message vide." }, { status: 400 });
  }
  if (rawMessage.length > 20_000) {
    return Response.json({ error: "Message trop long." }, { status: 400 });
  }
  const message: string = rawMessage;

  if (!pickWithClaude()) {
    return Response.json({ error: missingLlmMessage() }, { status: 500 });
  }

  const access = await resolveLlmAccess(request);
  const quota = await checkAndConsumeQuota(
    quotaKeyFromRequest(request, access.userId),
    "generate",
    { paid: access.paid },
  );
  if (!quota.ok) return quotaExceededResponse(quota);

  const sector = body?.sector?.trim() || "Site web";
  const language = body?.language?.trim() || "auto";
  const debug = Boolean(body?.debug);
  const hasBackendArtifacts = Boolean(
    body?.currentSql?.trim() || body?.currentApi?.trim(),
  );
  let mode = resolveGenerateMode(message, body?.mode);
  if (debug) {
    mode =
      body?.mode === "fullstack" || hasBackendArtifacts
        ? "fullstack"
        : body?.mode === "html"
          ? "html"
          : hasBackendArtifacts
            ? "fullstack"
            : "html";
  }

  const engine = resolveEngineForPlan(body?.engine, access.paid);
  const large = wantsLargeProject(message);

  const currentHtml = body?.currentHtml?.trim();
  const currentSql = body?.currentSql?.trim();
  const currentApi = body?.currentApi?.trim();
  const wantStream = body?.stream !== false;

  const agent = resolveOkapiAgent({ sector, instruction: message });
  let agentBlock = agentSystemBlock(agent);
  if (wantsVitrineBrief(message) || agent.id === "vitrine") {
    agentBlock += `\n\nVITRINE MODE ACTIVE:\n${OKAPI_VITRINE_DESIGN}\nPrefer a polished one-page marketing site (hero + sections + WhatsApp CTA).`;
  }

  let memoryBlock = "";
  try {
    const session = await getUserFromAuthHeader(request);
    if (session) {
      const memory = await loadUserIntelligenceContext(
        session.supabase,
        session.user.id,
        session.user,
      );
      memoryBlock = intelligenceSystemBlock(memory);
    }
  } catch {
    // Invité / auth optionnelle — generate reste ouvert
  }

  const system = debug
    ? buildSystemDebug(language, mode === "fullstack")
    : mode === "fullstack"
      ? buildSystemFullstack(language, engine, large, agentBlock + memoryBlock)
      : buildSystemHtml(
        language,
        engine,
        large,
        agentBlock + memoryBlock,
        message,
      );

  const prompt = buildPrompt(
    sector,
    message,
    mode,
    debug,
    currentHtml,
    currentSql,
    currentApi,
    large,
    engine,
  );
  const maxTokens =
    large || mode === "fullstack" || debug || engine === "pro" ? 16000 : 8000;

  const finish = (raw: string) => {
    if (!raw) {
      return {
        error: "Le modèle n’a renvoyé aucun contenu.",
        status: 502 as const,
      };
    }
    const artifacts = parseOkapiArtifacts(raw);
    artifacts.html = ensureHtmlDocument(artifacts.html);
    if (!artifacts.html.toLowerCase().includes("<html")) {
      return {
        error: "Réponse invalide (pas un document HTML).",
        preview: raw.slice(0, 400),
        status: 502 as const,
      };
    }
    const title = titleFromHtml(artifacts.html, `Projet ${sector}`);
    const withReadme = ensureReadmeArtifact(
      {
        react: artifacts.react,
        reactNative: artifacts.reactNative,
        nextjs: artifacts.nextjs,
        sql: artifacts.sql,
        api: artifacts.api,
        readme: artifacts.readme,
      },
      { title, hasHtml: true },
    );
    artifacts.readme = withReadme.readme ?? artifacts.readme;
    const fullstackReady = Boolean(artifacts.sql || artifacts.api);
    const summary = debug
      ? artifacts.readme?.trim() ||
        `Bug corrigé : ${title}. Reteste la Preview.`
      : large
        ? fullstackReady
          ? `Grand projet prêt : ${title} (UI + base + API). Explore Preview / Code / SQL.`
          : `Grand projet UI prêt : ${title}. Dis-moi quoi enrichir.`
        : currentHtml
          ? fullstackReady
            ? `Preview + backend mis à jour : ${title}`
            : `Preview mise à jour : ${title}`
          : fullstackReady
            ? `Preview fullstack prête : ${title}. Exporte le schéma SQL et les routes API.`
            : `Preview prête : ${title}. Dis-moi quoi changer.`;

    return {
      ok: true as const,
      mode,
      debug,
      large,
      engine,
      html: artifacts.html,
      react: artifacts.react,
      reactNative: artifacts.reactNative,
      nextjs: artifacts.nextjs,
      sql: artifacts.sql,
      api: artifacts.api,
      readme: artifacts.readme,
      title,
      summary,
      status: 200 as const,
    };
  };

  /** One-shot generate, then auto-repair if HTML/fullstack is incomplete. */
  async function generateWithQualityLoop(opts: {
    onChunk?: (text: string) => void;
    onStatus?: (msg: string) => void;
  }) {
    let raw = await generateWithFallback(
      prompt,
      system,
      opts.onChunk,
      opts.onStatus,
      maxTokens,
      engine,
    );

    for (let attempt = 0; attempt < maxGenerateRepairAttempts(); attempt++) {
      const artifacts = parseOkapiArtifacts(raw);
      artifacts.html = ensureHtmlDocument(artifacts.html);
      const issues = assessGenerateQuality(artifacts, {
        mode,
        raw,
        brief: debug ? "" : message,
        debug,
      });
      if (!shouldRepairGenerate(issues)) break;
      if (attempt >= maxRepairAttemptsForIssues(issues)) break;

      opts.onStatus?.(
        attempt === 0
          ? "Okapi vérifie la génération et corrige automatiquement…"
          : "Okapi finalise le HTML tronqué…",
      );

      const repairPrompt = buildGenerateRepairPrompt({
        sector,
        message,
        mode,
        issues,
        previousRaw: raw,
        language,
      });

      // Repair pass: no live deltas (avoids mixing two drafts in the UI).
      raw = await generateWithFallback(
        repairPrompt,
        system,
        undefined,
        opts.onStatus,
        maxTokens,
        engine,
      );
    }

    return raw;
  }

  if (!wantStream) {
    try {
      const raw = await generateWithQualityLoop({});
      const out = finish(raw);
      if (!("ok" in out) || !out.ok) {
        return Response.json(out, { status: out.status });
      }
      return Response.json(out);
    } catch (err) {
      return Response.json(
        { error: friendlyLlmError(err) },
        { status: 500 },
      );
    } finally {
      releaseGenerateSlot();
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: GenerateStreamEvent) => {
        controller.enqueue(encoder.encode(encodeGenerateStreamEvent(obj)));
      };

      try {
        send({
          type: "status",
          message: debug
            ? "Okapi debug… analyse et correction…"
            : large
              ? engine === "pro"
                ? "Okapi Pro construit un grand projet…"
                : "Okapi Flash construit un grand projet…"
              : mode === "fullstack"
                ? "Okapi génère le fullstack (UI + base)…"
                : "Okapi génère…",
          mode,
          debug,
          large,
          engine,
        });
        const raw = await generateWithQualityLoop({
          onChunk: (text) => send({ type: "delta", text }),
          onStatus: (msg) => send({ type: "status", message: msg, mode }),
        });

        const out = finish(raw);
        if (!("ok" in out) || !out.ok) {
          send({
            type: "error",
            error: out.error,
            preview: "preview" in out ? out.preview : undefined,
          });
        } else {
          send({
            type: "done",
            mode: out.mode,
            debug: out.debug,
            html: out.html,
            react: out.react,
            reactNative: out.reactNative,
            nextjs: out.nextjs,
            sql: out.sql,
            api: out.api,
            readme: out.readme,
            title: out.title,
            summary: out.summary,
          });
        }
      } catch (err) {
        send({
          type: "error",
          error: friendlyLlmError(err),
        });
      } finally {
        releaseGenerateSlot();
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
