import { buildSchoolAnalytics } from "@/lib/ai/school-analytics";
import { activeAccountFromRequest, listAccounts } from "@/lib/ai/session";
import { listMmcSchools } from "@/lib/mmc/store";
import { mmcFromRequest } from "@/lib/mmc/session";

export async function GET(request: Request) {
  if (mmcFromRequest(request)) {
    const schools = await listMmcSchools();
    const accounts = await listAccounts();
    const known = new Map(schools.map((school) => [school.id, school]));
    for (const account of accounts) {
      if (!known.has(account.schoolId)) {
        known.set(account.schoolId, {
          id: account.schoolId,
          name: account.schoolName,
          city: "",
          plan: "Standard",
          status: "active",
        });
      }
    }
    const boards = await Promise.all(
      [...known.values()].map(async (school) => ({
        schoolId: school.id,
        schoolName: school.name,
        analytics: await buildSchoolAnalytics(school.id),
      })),
    );
    return Response.json({ scope: "mmc", boards });
  }

  const account = await activeAccountFromRequest(request);
  if (!account) {
    return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
  }
  if (account.role !== "director") {
    return Response.json({ error: "Le tableau FUNZA est réservé au tableau de bord Okapi." }, { status: 403 });
  }
  const analytics = await buildSchoolAnalytics(account.schoolId);
  return Response.json({
    scope: "school",
    analytics,
    schoolName: account.schoolName,
    boards: [{ schoolId: account.schoolId, schoolName: account.schoolName, analytics }],
  });
}
