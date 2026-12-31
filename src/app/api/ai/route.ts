import { runFunzaAi } from "@/lib/ai/orchestrator";
import { activeAccountFromRequest, canUseModule } from "@/lib/ai/session";
import type { AiModule, AiRequest } from "@/lib/ai/types";
import { clipText } from "@/lib/funza-security/guard";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODULES: AiModule[] = ["tutor", "teacher", "exam", "analytics"];

export async function POST(request: Request) {
  try {
    const account = await activeAccountFromRequest(request);
    if (!account) {
      return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
    }
    if (await tooManyRequests(`ai:${account.id}`, 30, 60_000)) {
      return Response.json({ error: "Trop de demandes. Attends un instant." }, { status: 429 });
    }

    const body = (await request.json().catch(() => null)) as Partial<AiRequest> | null;
    const message = clipText(body?.message, 4000);
    const aiModule = body?.module;
    const requestedSchool = body?.profile?.schoolId;

    if (!aiModule || !MODULES.includes(aiModule)) {
      return Response.json({ error: "Module FUNZA AI inconnu." }, { status: 400 });
    }
    if (!message && !body?.attachment?.text) {
      return Response.json({ error: "Message vide." }, { status: 400 });
    }
    if (requestedSchool && requestedSchool !== account.schoolId) {
      return Response.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
    }
    if (!canUseModule(account.role, aiModule)) {
      return Response.json({ error: "Accès refusé pour ce rôle." }, { status: 403 });
    }

    const reply = await runFunzaAi({
      module: aiModule,
      action: body.action,
      message: message || "Explique ce document en détail.",
      profile: {
        role: account.role,
        name: account.fullName,
        schoolId: account.schoolId,
        schoolName: account.schoolName,
        grade: account.grade,
        subject: body.profile?.subject,
      },
      history: body.history,
      accountId: account.id,
      attachment: body.attachment?.text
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
  } catch {
    return Response.json({ error: "FUNZA AI n'a pas pu répondre." }, { status: 500 });
  }
}
