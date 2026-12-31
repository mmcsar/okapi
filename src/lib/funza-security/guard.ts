import { NextResponse } from "next/server";

import { funzaMmcSecretConfigured, funzaSessionSecretConfigured } from "@/lib/funza-security/secrets";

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
  return funzaSessionSecretConfigured() && funzaMmcSecretConfigured();
}

export function clipText(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max) : "";
}
