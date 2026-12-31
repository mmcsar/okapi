import { NextResponse } from "next/server";

import { encodeMmcSession, MMC_COOKIE, mmcSecretMatches } from "@/lib/mmc/session";
import { recordAudit } from "@/lib/funza-security/audit";
import { productionSecretsReady } from "@/lib/funza-security/guard";
import { clientIp, sessionCookie } from "@/lib/funza-security/http";
import { remainingLockMs, tooManyRequests } from "@/lib/funza-security/rate-limit";

export async function POST(request: Request) {
  try {
    if (!productionSecretsReady()) {
      return NextResponse.json({ error: "Secrets de production manquants." }, { status: 503 });
    }

    const ip = clientIp(request);
    const key = `mmc-login:${ip}`;
    if ((await remainingLockMs(key, 5)) > 0) {
      await recordAudit("mmc_login_blocked", ip, "Trop de tentatives de connexion MMC.");
      return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429 });
    }

    const body = (await request.json().catch(() => null)) as { secret?: string } | null;
    const secret = body?.secret?.trim() ?? "";
    if (!secret || !mmcSecretMatches(secret)) {
      const blocked = await tooManyRequests(key, 5, 15 * 60_000);
      await recordAudit(blocked ? "mmc_login_blocked" : "mmc_login_fail", ip, "Clé MMC incorrecte.");
      return NextResponse.json(
        { error: blocked ? "Trop de tentatives. Réessaie dans quelques minutes." : "Clé MMC incorrecte." },
        { status: blocked ? 429 : 401 },
      );
    }

    await recordAudit("mmc_login_ok", ip, "Connexion MMC réussie.");
    const response = NextResponse.json({ ok: true });
    response.cookies.set(MMC_COOKIE, encodeMmcSession(), sessionCookie(60 * 60 * 12, "strict"));
    return response;
  } catch {
    return NextResponse.json({ error: "Connexion MMC impossible." }, { status: 500 });
  }
}
