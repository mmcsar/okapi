import { NextResponse } from "next/server";
import { agentComplete } from "@/lib/agent-complete";
import { resolveEngineForPlan, resolveLlmAccess } from "@/lib/llm-access";
import { friendlyLlmError } from "@/lib/llm-errors";
import {
  checkAndConsumeQuota,
  quotaExceededResponse,
  quotaKeyFromRequest,
} from "@/lib/llm-quota";
import {
  missingVaultTable,
  searchVaultDocuments,
  vaultGroundingBlock,
  VAULT_KIND_LABEL,
  VAULT_MAX_CHARS,
  type VaultDocBody,
  type VaultHit,
  type VaultKind,
} from "@/lib/okapi-vault";
import { assertBodySize } from "@/lib/security";
import { requireUser } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 60;

async function answerFromHits(
  request: Request,
  question: string,
  hits: VaultHit[],
  engineRaw?: string,
) {
  const access = await resolveLlmAccess(request);
  const quota = await checkAndConsumeQuota(
    quotaKeyFromRequest(request, access.userId),
    "chat",
    { paid: access.paid },
  );
  if (!quota.ok) return quotaExceededResponse(quota);

  const engine = resolveEngineForPlan(engineRaw, access.paid);

  try {
    const answer = await agentComplete({
      engine,
      maxTokens: 1800,
      system: `Tu es Okapi (MMC SARL), collaborateur documentaire.
Tu réponds en français, clairement, pour une entreprise ou une institution en RDC.
Tu t’appuies uniquement sur les extraits fournis.
Tu cites le titre du document entre crochets, par exemple [Contrat bail Gombe].
Tu n’inventes aucun chiffre, aucune clause, aucune date.
Si l’extrait est incomplet, tu le dis et tu demandes la pièce manquante.
Tu expliques aussi ce qui reste à compléter dans un brouillon, sans inventer les données manquantes.
Tu ne présentes pas la réponse comme un avis juridique définitif.`,
      user: `${vaultGroundingBlock(hits)}

QUESTION:
${question}`,
    });

    const citations = hits.map((hit) => ({
      docId: hit.docId,
      title: hit.title,
      kind: hit.kind,
      kindLabel: VAULT_KIND_LABEL[hit.kind as VaultKind],
      excerpt: hit.excerpt.slice(0, 280),
    }));

    return NextResponse.json({
      ok: true,
      answer: answer.trim(),
      citations,
    });
  } catch (err) {
    return NextResponse.json({ error: friendlyLlmError(err) }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const tooBig = assertBodySize(request, 120_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as {
    question?: string;
    engine?: string;
    documentText?: string;
    documentTitle?: string;
    documentKind?: string;
  } | null;
  const question = body?.question?.trim() || "";
  if (!question) {
    return NextResponse.json({ error: "Pose une question sur tes documents." }, { status: 400 });
  }

  const draftText = body?.documentText?.replace(/\0/g, "").trim() || "";
  if (draftText) {
    const title = body?.documentTitle?.trim().slice(0, 160) || "Brouillon";
    const kind = (body?.documentKind?.trim() || "autre") as VaultKind;
    const draftDoc = {
      id: "draft",
      title,
      kind,
      body_text: draftText.slice(0, VAULT_MAX_CHARS),
    };
    const hits = searchVaultDocuments([draftDoc], question);
    const fallback: VaultHit[] = hits.length
      ? hits
      : [
          {
            docId: "draft",
            title,
            kind,
            excerpt: draftDoc.body_text.slice(0, 4000),
            score: 1,
          },
        ];
    return answerFromHits(request, question, fallback, body?.engine);
  }

  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.session.supabase
    .from("vault_documents")
    .select("id, title, kind, file_name, mime_type, char_count, created_at, body_text")
    .eq("user_id", auth.session.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    const missing = missingVaultTable(error.message);
    return NextResponse.json(
      {
        error: missing
          ? "Coffre documentaire indisponible. Exécute supabase/migrations/20261228_okapi_vault.sql"
          : error.message,
        setupRequired: missing,
      },
      { status: missing ? 503 : 500 },
    );
  }

  const docs = (data ?? []) as VaultDocBody[];
  if (!docs.length) {
    return NextResponse.json(
      { error: "Le coffre est vide. Importe d’abord un contrat, une facture ou un rapport." },
      { status: 400 },
    );
  }

  const hits = searchVaultDocuments(docs, question);
  if (!hits.length) {
    return NextResponse.json({
      ok: true,
      answer:
        "Je n’ai trouvé aucun passage correspondant dans ton coffre. Reformule, ou importe le document concerné.",
      citations: [],
    });
  }

  return answerFromHits(request, question, hits, body?.engine);
}
