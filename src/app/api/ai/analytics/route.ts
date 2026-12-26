import { buildSchoolAnalytics } from "@/lib/ai/school-analytics";
import { activeAccountFromRequest, canUseModule } from "@/lib/ai/session";

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
  }
  if (!canUseModule(account.role, "analytics")) {
    return Response.json({ error: "Accès refusé pour ce rôle." }, { status: 403 });
  }
  const analytics = await buildSchoolAnalytics(account.schoolId);
  return Response.json({ analytics, schoolName: account.schoolName });
}
