import {
  bridgeAuthorized,
  guestProfile,
  profileFromAccount,
  runBridgedFunza,
  sanitizeAction,
  sanitizeBridgeProfile,
  sanitizeModule,
} from "@/lib/ai/bridge";
import { funzaAiStatus } from "@/lib/ai/engine";
import { activeAccountFromRequest, canUseModule } from "@/lib/ai/session";
import type { AiRequest } from "@/lib/ai/types";
import { clipText } from "@/lib/funza-security/guard";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!bridgeAuthorized(request)) {
    const account = await activeAccountFromRequest(request);
    if (!account) {
      return Response.json({ error: "Pont FUNZA refusé." }, { status: 403 });
    }
  }
  const status = funzaAiStatus();
  return Response.json({
    bridge: true,
    brain: "okapi-funza",
    ready: status.configured,
    illustrations: true,
  });
}

export async function POST(request: Request) {
  const bridged = bridgeAuthorized(request);
  const account = bridged ? null : await activeAccountFromRequest(request);
  if (!bridged && !account) {
    return Response.json({ error: "Pont FUNZA refusé." }, { status: 403 });
  }
  if (await tooManyRequests(`bridge-funza:${account?.id || "server"}`, 40, 60_000)) {
    return Response.json({ error: "Trop de demandes. Attends un instant." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as Partial<AiRequest> | null;
  const message = clipText(body?.message, 4000);
  const aiModule = sanitizeModule(body?.module, "tutor");
  if (!message && !body?.attachment?.text) {
    return Response.json({ error: "Message vide." }, { status: 400 });
  }

  if (account) {
    if (body?.profile?.schoolId && body.profile.schoolId !== account.schoolId) {
      return Response.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
    }
    if (!canUseModule(account.role, aiModule)) {
      return Response.json({ error: "Accès refusé pour ce rôle." }, { status: 403 });
    }
  }

  const profile = account
    ? profileFromAccount(account, body?.profile?.subject)
    : sanitizeBridgeProfile(body?.profile, "student");

  const reply = await runBridgedFunza({
    module: aiModule,
    action: sanitizeAction(body?.action, "ask"),
    message: message || "Explique ce document en détail.",
    profile: profile ?? guestProfile("student"),
    history: Array.isArray(body?.history) ? body.history.slice(-16) : undefined,
    accountId: account?.id,
    attachment: body?.attachment?.text
      ? {
          name: body.attachment.name || "document",
          kind: body.attachment.kind === "pdf" || body.attachment.kind === "word" ? body.attachment.kind : "image",
          text: body.attachment.text.slice(0, 12000),
          imageDataUrl: body.attachment.imageDataUrl?.startsWith("data:image/")
            ? body.attachment.imageDataUrl.slice(0, 2_000_000)
            : undefined,
        }
      : undefined,
  });

  return Response.json(reply);
}
