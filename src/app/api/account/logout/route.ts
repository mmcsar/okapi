import { NextResponse } from "next/server";

import { SESSION_COOKIE } from "@/lib/ai/session";
import { sessionCookie } from "@/lib/funza-security/http";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookie(0), maxAge: 0 });
  return response;
}
