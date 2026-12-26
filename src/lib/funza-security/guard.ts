import { NextResponse } from "next/server";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function requestOriginAllowed(request: Request) {
  if (!MUTATING.has(request.method.toUpperCase())) return true;

  const host = request.headers.get("host");
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  return true;
}

export function originRejected() {
  return NextResponse.json({ error: "Origine refusée." }, { status: 403 });
}

export function productionSecretsReady() {
  if (process.env.NODE_ENV !== "production") return true;
  const session = process.env.FUNZA_SESSION_SECRET?.trim() || "";
  const mmc = process.env.FUNZA_MMC_SECRET?.trim() || "";
  return Boolean(session && session !== "funza-dev-session" && mmc && mmc !== "funza-mmc");
}

export function clipText(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max) : "";
}
