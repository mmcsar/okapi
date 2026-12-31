import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/funza-security/audit";
import { createMmcSchool, setMmcSchoolStatus, type SchoolStatus } from "@/lib/mmc/store";
import { assertBodySize, assertSameOrigin, clientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";

const STATUSES: SchoolStatus[] = ["pending", "active", "suspended"];

/** Valider, suspendre ou ajouter une école FUNZA depuis l’admin Okapi. */
export async function POST(request: Request) {
  const badOrigin = assertSameOrigin(request);
  if (badOrigin) return badOrigin;

  const gate = await requireAdmin();
  if ("error" in gate) return gate.error;

  const tooBig = assertBodySize(request, 16_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as
    | { name?: string; city?: string; plan?: string; id?: string; status?: string }
    | null;

  try {
    if (body?.id && body.status && STATUSES.includes(body.status as SchoolStatus)) {
      const school = await setMmcSchoolStatus(body.id, body.status as SchoolStatus);
      await recordAudit("school_decision", clientIpFromRequest(request), `${school.name} → ${school.status}`);
      return NextResponse.json({ school });
    }

    const school = await createMmcSchool({
      name: body?.name ?? "",
      city: body?.city ?? "",
      plan: body?.plan ?? "Standard",
    });
    await recordAudit("school_created", clientIpFromRequest(request), `${school.name} · ${school.city}`);
    return NextResponse.json({ school });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "École impossible à enregistrer." },
      { status: 400 },
    );
  }
}
