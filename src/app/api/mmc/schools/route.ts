import { NextResponse } from "next/server";

import { mmcFromRequest } from "@/lib/mmc/session";
import { createMmcSchool, setMmcSchoolStatus, type SchoolStatus } from "@/lib/mmc/store";
import { recordAudit } from "@/lib/funza-security/audit";
import { clientIp } from "@/lib/funza-security/http";

const STATUSES: SchoolStatus[] = ["pending", "active", "suspended"];

export async function POST(request: Request) {
  if (!mmcFromRequest(request)) {
    return NextResponse.json({ error: "Espace MMC requis." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { name?: string; city?: string; plan?: string; id?: string; status?: string }
    | null;

  try {
    if (body?.id && body.status && STATUSES.includes(body.status as SchoolStatus)) {
      const school = await setMmcSchoolStatus(body.id, body.status as SchoolStatus);
      await recordAudit("school_decision", clientIp(request), `${school.name} → ${school.status}`);
      return NextResponse.json({ school });
    }

    const school = await createMmcSchool({
      name: body?.name ?? "",
      city: body?.city ?? "",
      plan: body?.plan ?? "Standard",
    });
    await recordAudit("school_created", clientIp(request), `${school.name} · ${school.city}`);
    return NextResponse.json({ school });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "École impossible à enregistrer." },
      { status: 400 },
    );
  }
}
