import { NextRequest, NextResponse } from "next/server";
import {
  applySecurityHeaders,
  checkRateLimit,
  clientIpFromRequest,
  isBlockedPath,
} from "@/lib/security";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isBlockedPath(pathname)) {
    return new NextResponse("Not found", { status: 404 });
  }

  // Rate limit APIs (anti brute-force / scrape / vol)
  if (pathname.startsWith("/api/")) {
    const ip = clientIpFromRequest(request);
    const isAdminApi = pathname.startsWith("/api/admin");
    const isLlm =
      pathname.startsWith("/api/chat") ||
      pathname.startsWith("/api/generate") ||
      pathname.startsWith("/api/studio-edit") ||
      pathname.startsWith("/api/studio-project") ||
      pathname.startsWith("/api/vault/ask") ||
      pathname.startsWith("/api/vault/draft") ||
      pathname.startsWith("/api/speech") ||
      pathname.startsWith("/api/bridge");
    const isAuthHeavy =
      pathname.startsWith("/api/projects") ||
      pathname.startsWith("/api/billing") ||
      pathname.startsWith("/api/kyc") ||
      pathname.startsWith("/api/apps");

    const limit = isAdminApi ? 40 : isLlm ? 40 : isAuthHeavy ? 120 : 200;
    const windowMs = 60_000;
    const hit = checkRateLimit(
      `mw:${ip}:${isAdminApi ? "admin" : isLlm ? "llm" : "api"}`,
      limit,
      windowMs,
    );
    if (!hit.ok) {
      const res = NextResponse.json(
        {
          error:
            "Trop de requêtes. Patiente un moment avant de réessayer.",
          code: "okapi_rate_limit",
        },
        {
          status: 429,
          headers: { "Retry-After": String(hit.retryAfterSec) },
        },
      );
      return applySecurityHeaders(res);
    }
  }

  const res = NextResponse.next();
  applySecurityHeaders(res, {
    isAdmin: pathname.startsWith("/admin") || pathname.startsWith("/mmc"),
  });

  // Ne pas indexer les pages compte / callback
  if (
    pathname.startsWith("/auth") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/mmc")
  ) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
