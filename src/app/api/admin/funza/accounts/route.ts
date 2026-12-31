import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { setAccountStatus, type AccessStatus } from "@/lib/ai/session";
import { recordAudit } from "@/lib/funza-security/audit";
import { assertBodySize, assertSameOrigin, clientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";

const STATUSES: AccessStatus[] = ["pending", "active", "refused", "suspended"];

/** Accorder, refuser ou suspendre un compte FUNZA depuis l’admin Okapi. */
export async function POST(request: Request) {
  const badOrigin = assertSameOrigin(request);
  if (badOrigin) return badOrigin;

  const gate = await requireAdmin();
  if ("error" in gate) return gate.error;

  const tooBig = assertBodySize(request, 16_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
  const id = body?.id?.trim() ?? "";
  const status = body?.status as AccessStatus | undefined;
  if (!id || !status || !STATUSES.includes(status)) {
    return NextResponse.json({ error: "Décision incomplète." }, { status: 400 });
  }

  try {
    const account = await setAccountStatus(id, status);
    await recordAudit("account_decision", clientIpFromRequest(request), `${account.fullName} → ${status}`);
    return NextResponse.json({ account });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Décision impossible." },
      { status: 400 },
    );
  }
}
