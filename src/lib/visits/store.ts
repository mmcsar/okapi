import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export const VISITOR_COOKIE = "funza_vid";

export type VisitRecord = {
  id: string;
  visitorId: string;
  path: string;
  at: string;
  ip: string;
  device: string;
  accountId?: string;
  fullName?: string;
  role?: string;
  schoolName?: string;
  mmc?: boolean;
};

type Store = { visits: VisitRecord[] };

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-visits.json");
const MAX_VISITS = 2500;

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { visits: Array.isArray(parsed.visits) ? parsed.visits : [] };
  } catch {
    return { visits: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

export function visitorIdFromRequest(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|; )${VISITOR_COOKIE}=([^;]+)`));
  const value = match?.[1] ? decodeURIComponent(match[1]) : "";
  return /^[a-zA-Z0-9-]{8,80}$/.test(value) ? value : "";
}

export function cleanPath(value: unknown) {
  if (typeof value !== "string") return "/";
  const pathOnly = value.split("?")[0]?.trim() || "/";
  if (!pathOnly.startsWith("/") || pathOnly.startsWith("//") || pathOnly.length > 180) return "/";
  return pathOnly;
}

export async function recordVisit(input: Omit<VisitRecord, "id" | "at">) {
  const store = await readStore();
  const last = store.visits.find((visit) => visit.visitorId === input.visitorId && visit.path === input.path);
  if (last && Date.now() - new Date(last.at).getTime() < 20_000) {
    return last;
  }
  const visit: VisitRecord = {
    ...input,
    id: randomUUID(),
    at: new Date().toISOString(),
  };
  store.visits.unshift(visit);
  store.visits = store.visits.slice(0, MAX_VISITS);
  await writeStore(store);
  return visit;
}

function dayKey(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
}

function lastDays(count: number) {
  const days: { day: string; label: string }[] = [];
  const now = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - offset);
    days.push({
      day: date.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" }),
      label: date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", timeZone: "Africa/Lubumbashi" }),
    });
  }
  return days;
}

function who(visit: VisitRecord) {
  if (visit.mmc) return "MMC SARL";
  if (visit.fullName) return visit.fullName;
  return "Visiteur";
}

export async function visitOverview() {
  const store = await readStore();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
  const todayVisits = store.visits.filter((visit) => dayKey(visit.at) === today);
  const pages = new Map<string, number>();
  for (const visit of store.visits) pages.set(visit.path, (pages.get(visit.path) ?? 0) + 1);

  const peopleMap = new Map<
    string,
    { id: string; name: string; role: string; schoolName: string; visits: number; lastAt: string; lastPath: string; signedIn: boolean }
  >();
  for (const visit of store.visits) {
    const id = visit.accountId || (visit.mmc ? "mmc" : visit.visitorId);
    const current = peopleMap.get(id);
    if (!current) {
      peopleMap.set(id, {
        id,
        name: who(visit),
        role: visit.mmc ? "MMC" : visit.role || "Visiteur",
        schoolName: visit.schoolName || "—",
        visits: 1,
        lastAt: visit.at,
        lastPath: visit.path,
        signedIn: Boolean(visit.accountId || visit.mmc),
      });
    } else {
      current.visits += 1;
      if (visit.at > current.lastAt) {
        current.lastAt = visit.at;
        current.lastPath = visit.path;
        current.name = who(visit);
      }
    }
  }

  return {
    today: todayVisits.length,
    uniqueToday: new Set(todayVisits.map((visit) => visit.accountId || visit.visitorId)).size,
    signedInToday: new Set(todayVisits.filter((visit) => visit.accountId || visit.mmc).map((visit) => visit.accountId || "mmc")).size,
    total: store.visits.length,
    pages: [...pages.entries()]
      .map(([path, value]) => ({ path, value }))
      .sort((left, right) => right.value - left.value)
      .slice(0, 8),
    activity: lastDays(7).map((day) => {
      const rows = store.visits.filter((visit) => dayKey(visit.at) === day.day);
      return {
        ...day,
        visits: rows.length,
        visitors: new Set(rows.map((visit) => visit.accountId || visit.visitorId)).size,
      };
    }),
    people: [...peopleMap.values()].sort((left, right) => right.lastAt.localeCompare(left.lastAt)).slice(0, 30),
    recent: store.visits.slice(0, 40).map((visit) => ({
      id: visit.id,
      name: who(visit),
      role: visit.mmc ? "MMC" : visit.role || "Visiteur",
      schoolName: visit.schoolName || "—",
      path: visit.path,
      device: visit.device,
      at: visit.at,
      signedIn: Boolean(visit.accountId || visit.mmc),
    })),
  };
}
