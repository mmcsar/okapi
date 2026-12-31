import { NextResponse } from "next/server";

import { accountFromRequest } from "@/lib/ai/session";
import { mmcFromRequest } from "@/lib/mmc/session";
import { recordAudit } from "@/lib/funza-security/audit";
import { clientIp, deviceLabel, sessionCookie } from "@/lib/funza-security/http";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";
import { cleanPath, recordVisit, VISITOR_COOKIE, visitorIdFromRequest } from "@/lib/visits/store";

export async function POST(request: Request) {
  const ip = clientIp(request);
  if (await tooManyRequests(`visit:${ip}`, 90, 60_000)) {
    await recordAudit("visit_blocked", ip, "Trop de visites depuis cette adresse.");
    return NextResponse.json({ error: "Trop de requêtes." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { path?: string } | null;
  const path = cleanPath(body?.path);
  if (path.startsWith("/api/")) {
    return NextResponse.json({ ok: true });
  }

  const visitorId = visitorIdFromRequest(request) || crypto.randomUUID();
  const account = await accountFromRequest(request);
  const mmc = mmcFromRequest(request);

  try {
    await recordVisit({
      visitorId,
      path,
      ip,
      device: deviceLabel(request.headers.get("user-agent")),
      accountId: mmc ? undefined : account?.id,
      fullName: mmc ? undefined : account?.fullName,
      role: mmc ? undefined : account?.role,
      schoolName: mmc ? undefined : account?.schoolName,
      mmc,
    });
  } catch {
    // Le journal de visites ne doit pas bloquer la navigation.
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(VISITOR_COOKIE, visitorId, sessionCookie(60 * 60 * 24 * 180));
  return response;
}
