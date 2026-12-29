import { NextResponse } from "next/server";
import { agentComplete } from "@/lib/agent-complete";
import { resolveEngineForPlan, resolveLlmAccess } from "@/lib/llm-access";
import { friendlyLlmError } from "@/lib/llm-errors";
import {
  checkAndConsumeQuota,
  quotaExceededResponse,
  quotaKeyFromRequest,
} from "@/lib/llm-quota";
import { VAULT_MAX_CHARS } from "@/lib/okapi-vault";
import { assertBodySize } from "@/lib/security";
import { requireUser } from "@/lib/supabase";
import { getVaultTemplate } from "@/lib/vault-templates";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const tooBig = assertBodySize(request, 40_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as {
    templateId?: string;
    brief?: string;
    engine?: string;
  } | null;

  const template = getVaultTemplate(body?.templateId?.trim());
  if (!template) {
    return NextResponse.json({ error: "Modèle inconnu." }, { status: 400 });
  }

  const brief = body?.brief?.trim() || "";
  if (!brief) {
    return NextResponse.json({
      ok: true,
      title: template.title,
      kind: template.kind,
      text: template.body,
      filled: false,
    });
  }

  const access = await resolveLlmAccess(request);
  const quota = await checkAndConsumeQuota(
    quotaKeyFromRequest(request, access.userId),
    "chat",
    { paid: access.paid },
  );
  if (!quota.ok) return quotaExceededResponse(quota);

  const engine = resolveEngineForPlan(body?.engine, access.paid);

  try {
    const text = await agentComplete({
      engine,
      maxTokens: 3500,
      system: `Tu es Okapi (MMC SARL), collaborateur documentaire pour une entreprise ou une institution en RDC.
Tu remplis un modèle avec les informations fournies.
Tu conserves la structure du modèle.
Tu n’inventes aucun nom, montant, date, RCCM, NIF ou clause absente du brief : tu laisses [À COMPLÉTER].
Tu écris en français clair.
Tu termines par la mention de brouillon déjà présente, ou tu l’ajoutes.
Tu ne présentes pas le document comme un acte définitif.`,
      user: `MODÈLE (${template.title}) :
${template.body}

INFORMATIONS FOURNIES :
${brief.slice(0, 6000)}

Rends uniquement le document complété.`,
    });

    const clean = text.trim().slice(0, VAULT_MAX_CHARS);
    if (!clean) {
      return NextResponse.json(
        { error: "Okapi n’a pas pu préparer le brouillon. Réessaie." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      title: template.title,
      kind: template.kind,
      text: clean,
      filled: true,
    });
  } catch (err) {
    return NextResponse.json({ error: friendlyLlmError(err) }, { status: 502 });
  }
}
