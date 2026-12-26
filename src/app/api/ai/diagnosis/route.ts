import { diagnoseStudent } from "@/lib/ai/diagnosis";
import { activeAccountFromRequest } from "@/lib/ai/session";

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
  }
  const diagnosis = await diagnoseStudent(account.id, account.grade);
  return Response.json({ diagnosis });
}
