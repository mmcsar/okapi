import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export type AuditKind =
  | "mmc_login_ok"
  | "mmc_login_fail"
  | "mmc_login_blocked"
  | "mmc_logout"
  | "account_decision"
  | "school_decision"
  | "school_created"
  | "signup_blocked"
  | "visit_blocked";

export type AuditEvent = {
  id: string;
  kind: AuditKind;
  at: string;
  ip: string;
  detail: string;
};

type Store = { events: AuditEvent[] };

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-audit.json");
const MAX_EVENTS = 400;

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { events: Array.isArray(parsed.events) ? parsed.events : [] };
  } catch {
    return { events: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

export async function recordAudit(kind: AuditKind, ip: string, detail: string) {
  const store = await readStore();
  store.events.unshift({
    id: randomUUID(),
    kind,
    at: new Date().toISOString(),
    ip,
    detail: detail.slice(0, 240),
  });
  store.events = store.events.slice(0, MAX_EVENTS);
  await writeStore(store);
}

export async function listAuditEvents() {
  const store = await readStore();
  return store.events;
}

export async function securityOverview() {
  const events = await listAuditEvents();
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const recent = events.filter((event) => new Date(event.at).getTime() >= since);
  const mmcSecret = process.env.FUNZA_MMC_SECRET?.trim();
  const sessionSecret = process.env.FUNZA_SESSION_SECRET?.trim();

  return {
    failedLogins24h: recent.filter((event) => event.kind === "mmc_login_fail").length,
    blocked24h: recent.filter((event) => event.kind === "mmc_login_blocked" || event.kind === "signup_blocked" || event.kind === "visit_blocked")
      .length,
    events: events.slice(0, 40),
    protections: [
      {
        id: "cookies",
        label: "Cookies de session",
        ok: true,
        detail: "HttpOnly, cookie MMC en SameSite=Strict, inaccessibles au JavaScript.",
      },
      {
        id: "mmc-expiry",
        label: "Sessions",
        ok: true,
        detail: "Session MMC 12 heures, session élève 7 jours, signature HMAC.",
      },
      {
        id: "rate-limit",
        label: "Limitation des tentatives",
        ok: true,
        detail: "Connexion MMC persistée, inscriptions, IA, imports, audio et visites plafonnés.",
      },
      {
        id: "headers",
        label: "En-têtes de sécurité",
        ok: true,
        detail: "CSP, anti-iframe, nosniff, CORP, politique de référent et permissions navigateur.",
      },
      {
        id: "origin",
        label: "Contrôle d'origine",
        ok: true,
        detail: "Les requêtes qui modifient des données sont refusées si elles viennent d'un autre site.",
      },
      {
        id: "proxy-ip",
        label: "Adresse IP",
        ok: process.env.FUNZA_TRUST_PROXY !== "1",
        detail:
          process.env.FUNZA_TRUST_PROXY === "1"
            ? "Les en-têtes proxy sont acceptés. À n'activer que derrière un reverse proxy de confiance."
            : "Les en-têtes X-Forwarded-For ne sont pas crus, pour éviter de contourner les plafonds.",
      },
      {
        id: "audit",
        label: "Journal MMC",
        ok: true,
        detail: "Connexions, décisions d'accès et validations d'écoles sont journalisées.",
      },
      {
        id: "mmc-secret",
        label: "Clé MMC",
        ok: Boolean(mmcSecret && mmcSecret !== "funza-mmc"),
        detail: mmcSecret && mmcSecret !== "funza-mmc" ? "Une clé MMC dédiée est configurée." : "La clé locale par défaut est encore utilisée.",
      },
      {
        id: "session-secret",
        label: "Secret de session",
        ok: Boolean(sessionSecret && sessionSecret !== "funza-dev-session"),
        detail:
          sessionSecret && sessionSecret !== "funza-dev-session"
            ? "Le secret de session FUNZA est configuré."
            : "Le secret de session local par défaut est encore utilisé.",
      },
      {
        id: "school-office",
        label: "Espace école",
        ok: false,
        detail: "La connexion direction reste une démo locale, sans authentification serveur.",
      },
    ],
  };
}
