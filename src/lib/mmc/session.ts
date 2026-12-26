import { createHmac, timingSafeEqual } from "crypto";

export const MMC_COOKIE = "funza_mmc_session";

function secret() {
  const value = process.env.FUNZA_MMC_SECRET?.trim() || "";
  if (process.env.NODE_ENV === "production" && (!value || value === "funza-mmc")) {
    throw new Error("FUNZA_MMC_SECRET manquant.");
  }
  return value || process.env.FUNZA_SESSION_SECRET?.trim() || "funza-mmc";
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function mmcSecret() {
  return secret();
}

export function encodeMmcSession() {
  const payload = Buffer.from(JSON.stringify({ role: "mmc", at: Date.now() }), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function mmcSecretMatches(value: string) {
  const expected = Buffer.from(secret());
  const given = Buffer.from(value);
  if (expected.length !== given.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(expected, given);
}

export function mmcSessionValid(token: string | undefined | null) {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { role?: string; at?: number };
    if (parsed.role !== "mmc" || typeof parsed.at !== "number") return false;
    return Date.now() - parsed.at <= 12 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function mmcTokenFromRequest(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|; )${MMC_COOKIE}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function mmcFromRequest(request: Request) {
  return mmcSessionValid(mmcTokenFromRequest(request));
}
