import { NextResponse } from "next/server";

import { presentAccount } from "@/lib/ai/avatar";
import { schoolBySlug } from "@/lib/ai/schools";
import { createAccount, encodeSession, SESSION_COOKIE } from "@/lib/ai/session";
import type { AiRole } from "@/lib/ai/types";
import { recordAudit } from "@/lib/funza-security/audit";
import { clipText } from "@/lib/funza-security/guard";
import { clientIp, sessionCookie } from "@/lib/funza-security/http";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

const ROLES: AiRole[] = ["student", "teacher", "parent", "director"];

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    fullName?: string;
    role?: string;
    schoolId?: string;
    grade?: string;
  } | null;

  const fullName = clipText(body?.fullName, 80);
  const role = body?.role as AiRole | undefined;
  const schoolId = clipText(body?.schoolId, 80);
  const grade = clipText(body?.grade, 40) || "5e Secondaire";

  if (fullName.length < 2) {
    return NextResponse.json({ error: "Indique ton nom pour créer le compte." }, { status: 400 });
  }
  if (!role || !ROLES.includes(role)) {
    return NextResponse.json({ error: "Rôle inconnu." }, { status: 400 });
  }
  const ip = clientIp(request);
  if (await tooManyRequests(`signup:${ip}`, 8, 15 * 60_000)) {
    await recordAudit("signup_blocked", ip, "Trop d'inscriptions depuis cette adresse.");
    return NextResponse.json({ error: "Trop d'inscriptions. Réessaie plus tard." }, { status: 429 });
  }
  try {
    if (!(await schoolBySlug(schoolId))) {
      return NextResponse.json({ error: "École inconnue." }, { status: 400 });
    }

    const account = await createAccount({ fullName, role, schoolId, grade });
    const token = encodeSession(account.id);
    const response = NextResponse.json({ account: await presentAccount(account), token });
    response.cookies.set(SESSION_COOKIE, token, sessionCookie(60 * 60 * 24 * 30));
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Compte impossible à créer." },
      { status: 400 },
    );
  }
}
