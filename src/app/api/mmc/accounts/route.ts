import { NextResponse } from "next/server";

import { setAccountStatus, type AccessStatus } from "@/lib/ai/session";
import { mmcFromRequest } from "@/lib/mmc/session";
import { recordAudit } from "@/lib/funza-security/audit";
import { clientIp } from "@/lib/funza-security/http";

const STATUSES: AccessStatus[] = ["pending", "active", "refused", "suspended"];

export async function POST(request: Request) {
  if (!mmcFromRequest(request)) {
    return NextResponse.json({ error: "Espace MMC requis." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
  const id = body?.id?.trim() ?? "";
  const status = body?.status as AccessStatus | undefined;
  if (!id || !status || !STATUSES.includes(status)) {
    return NextResponse.json({ error: "Décision incomplète." }, { status: 400 });
  }

  try {
    const account = await setAccountStatus(id, status);
    await recordAudit("account_decision", clientIp(request), `${account.fullName} → ${status}`);
    return NextResponse.json({ account });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Décision impossible." },
      { status: 400 },
    );
  }
}
