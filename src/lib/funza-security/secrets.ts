import { createHmac } from "crypto";

function dedicated(name: "FUNZA_SESSION_SECRET" | "FUNZA_MMC_SECRET", banned: string) {
  const value = process.env[name]?.trim() || "";
  if (!value || value === banned) return "";
  return value;
}

function okapiMasterSecret() {
  return process.env.OKAPI_AES_KEY?.trim() || process.env.OKAPI_SESSION_SECRET?.trim() || "";
}

function derived(label: string) {
  const master = okapiMasterSecret();
  if (!master) return "";
  return createHmac("sha256", master).update(label).digest("hex");
}

/** Secret HMAC des sessions FUNZA. En production, OKAPI_AES_KEY sert de secours. */
export function funzaSessionSecret() {
  const value = dedicated("FUNZA_SESSION_SECRET", "funza-dev-session");
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    const fallback = derived("okapi-funza-session");
    if (fallback) return fallback;
    throw new Error("FUNZA_SESSION_SECRET manquant.");
  }
  return "funza-dev-session";
}

/** Secret HMAC MMC. En production, le secret de session FUNZA ou OKAPI_AES_KEY sert de secours. */
export function funzaMmcSecret() {
  const value = dedicated("FUNZA_MMC_SECRET", "funza-mmc");
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    try {
      return funzaSessionSecret();
    } catch {
      throw new Error("FUNZA_MMC_SECRET manquant.");
    }
  }
  return process.env.FUNZA_SESSION_SECRET?.trim() || "funza-mmc";
}

export function funzaSessionSecretConfigured() {
  try {
    const value = funzaSessionSecret();
    return Boolean(value && value !== "funza-dev-session");
  } catch {
    return false;
  }
}

export function funzaMmcSecretConfigured() {
  try {
    const value = funzaMmcSecret();
    return Boolean(value && value !== "funza-mmc");
  } catch {
    return false;
  }
}
