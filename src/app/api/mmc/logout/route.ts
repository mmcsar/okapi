import { NextResponse } from "next/server";

import { MMC_COOKIE } from "@/lib/mmc/session";
import { recordAudit } from "@/lib/funza-security/audit";
import { clientIp, sessionCookie } from "@/lib/funza-security/http";

export async function POST(request: Request) {
  await recordAudit("mmc_logout", clientIp(request), "Déconnexion MMC.");
  const response = NextResponse.json({ ok: true });
  response.cookies.set(MMC_COOKIE, "", { ...sessionCookie(0, "strict"), maxAge: 0 });
  return response;
}
