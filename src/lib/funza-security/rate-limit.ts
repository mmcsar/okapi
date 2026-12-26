import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-locks.json");
let loaded = false;

async function loadPersisted() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Record<string, Bucket>;
    const now = Date.now();
    for (const [key, bucket] of Object.entries(parsed)) {
      if (bucket?.resetAt > now) buckets.set(key, bucket);
    }
  } catch {
    // Aucun verrou enregistré.
  }
}

async function persist() {
  const now = Date.now();
  const payload: Record<string, Bucket> = {};
  for (const [key, bucket] of buckets) {
    if (key.startsWith("mmc-login:") && bucket.resetAt > now) payload[key] = bucket;
  }
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(payload, null, 2), "utf8");
}

export async function tooManyRequests(key: string, max: number, windowMs: number) {
  if (key.startsWith("mmc-login:")) await loadPersisted();
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (key.startsWith("mmc-login:")) await persist();
    return false;
  }
  current.count += 1;
  if (key.startsWith("mmc-login:")) await persist();
  return current.count > max;
}

export async function remainingLockMs(key: string, max: number) {
  if (key.startsWith("mmc-login:")) await loadPersisted();
  const current = buckets.get(key);
  if (!current || current.resetAt <= Date.now() || current.count < max) return 0;
  return Math.max(0, current.resetAt - Date.now());
}
