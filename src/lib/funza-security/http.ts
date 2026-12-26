export function clientIp(request: Request) {
  if (process.env.FUNZA_TRUST_PROXY === "1") {
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) return forwarded;
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }
  return "local";
}

export function maskIp(ip: string) {
  if (!ip || ip === "local") return "local";
  if (ip.includes(":")) {
    const parts = ip.split(":");
    return `${parts.slice(0, 3).join(":")}:…`;
  }
  const parts = ip.split(".");
  if (parts.length !== 4) return "masquée";
  return `${parts[0]}.${parts[1]}.${parts[2]}.…`;
}

export function cookieSecure() {
  return process.env.NODE_ENV === "production";
}

export function sessionCookie(maxAge: number, sameSite: "lax" | "strict" = "lax") {
  return {
    httpOnly: true,
    sameSite,
    path: "/",
    maxAge,
    secure: cookieSecure(),
  };
}

export function deviceLabel(userAgent: string | null) {
  const value = (userAgent || "").toLowerCase();
  if (!value) return "Inconnu";
  if (value.includes("android")) return "Android";
  if (value.includes("iphone") || value.includes("ipad")) return "iPhone";
  if (value.includes("windows")) return "Windows";
  if (value.includes("mac os")) return "Mac";
  if (value.includes("linux")) return "Linux";
  return "Navigateur";
}
