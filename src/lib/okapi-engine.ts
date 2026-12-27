import { notifyStorageKey, subscribeStorageKey } from "@/lib/browser-store";

/** Moteurs Okapi — Flash/Pro inchangés. GPT et Gemini en plus. */

export type OkapiEngine = "flash" | "pro" | "gpt" | "gemini";

export const OKAPI_ENGINE_KEY = "okapi_engine";

export const OKAPI_ENGINES: {
  id: OkapiEngine;
  label: string;
  hint: string;
  badge?: string;
  paid?: boolean;
}[] = [
  {
    id: "flash",
    label: "Okapi Flash",
    hint: "Rapide — apps, Preview, questions simples",
    badge: "Créateur",
  },
  {
    id: "gpt",
    label: "GPT",
    hint: "OpenAI — réponses nettes, code et conseil",
  },
  {
    id: "gemini",
    label: "Gemini",
    hint: "Google — rapide, images et synthèse",
  },
  {
    id: "pro",
    label: "Okapi Pro",
    hint: "Super intelligence — raisonnement profond (Plus)",
    badge: "Plus",
    paid: true,
  },
];

export function isOkapiEngine(v: unknown): v is OkapiEngine {
  return v === "flash" || v === "pro" || v === "gpt" || v === "gemini";
}

export function engineRequiresPaid(engine: OkapiEngine) {
  return engine === "pro";
}

export function engineShortLabel(engine: OkapiEngine) {
  if (engine === "pro") return "Pro";
  if (engine === "gpt") return "GPT";
  if (engine === "gemini") return "Gemini";
  return "Flash";
}

export function getStoredEngine(): OkapiEngine {
  if (typeof window === "undefined") return "flash";
  const raw = window.localStorage.getItem(OKAPI_ENGINE_KEY);
  return isOkapiEngine(raw) ? raw : "flash";
}

export function subscribeStoredEngine(onStoreChange: () => void) {
  return subscribeStorageKey(OKAPI_ENGINE_KEY, onStoreChange);
}

export function setStoredEngine(engine: OkapiEngine) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(OKAPI_ENGINE_KEY, engine);
  notifyStorageKey(OKAPI_ENGINE_KEY);
}

/** Resolve API `engine` body field. Inconnu → Flash (ne casse pas). */
export function resolveEngine(raw?: string | null): OkapiEngine {
  const v = (raw || "flash").toLowerCase().trim();
  return isOkapiEngine(v) ? v : "flash";
}
