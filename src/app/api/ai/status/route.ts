import { funzaAiStatus } from "@/lib/ai/engine";
import { activeAccountFromRequest } from "@/lib/ai/session";

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
  }
  const status = funzaAiStatus();
  return Response.json({
    ready: status.configured,
    illustrations: true,
  });
}
