import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { schoolBySlug } from "@/lib/ai/schools";
import type { AiRole } from "@/lib/ai/types";
import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

export type AccessStatus = "pending" | "active" | "refused" | "suspended";

export type FunzaAccount = {
  id: string;
  fullName: string;
  role: AiRole;
  schoolId: string;
  schoolName: string;
  grade: string;
  status?: AccessStatus;
  createdAt?: string;
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
};

export { ACCOUNT_SCHOOLS } from "@/lib/ai/schools";

export const SESSION_COOKIE = "funza_ai_session";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-accounts.json");

type Store = { accounts: FunzaAccount[] };

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function secret() {
  const value = process.env.FUNZA_SESSION_SECRET?.trim() || "";
  if (process.env.NODE_ENV === "production" && (!value || value === "funza-dev-session")) {
    throw new Error("FUNZA_SESSION_SECRET manquant.");
  }
  return value || "funza-dev-session";
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function encodeSession(accountId: string) {
  const payload = Buffer.from(JSON.stringify({ id: accountId, at: Date.now() }), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined | null) {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { id?: string; at?: number };
    if (!parsed.id || typeof parsed.at !== "number") return null;
    if (Date.now() - parsed.at > SESSION_MAX_AGE_MS) return null;
    return parsed.id;
  } catch {
    return null;
  }
}

function normalizeAccount(account: FunzaAccount): FunzaAccount {
  return {
    ...account,
    status: account.status ?? "pending",
  };
}

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return { accounts: Array.isArray(parsed.accounts) ? parsed.accounts.map(normalizeAccount) : [] };
  } catch {
    return { accounts: [] };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

export async function schoolById(schoolId: string) {
  return schoolBySlug(schoolId);
}

async function createLocalAccount(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}): Promise<FunzaAccount> {
  const school = await schoolBySlug(input.schoolId);
  if (!school) {
    throw new Error("École inconnue.");
  }
  const account: FunzaAccount = {
    id: randomUUID(),
    fullName: input.fullName.trim(),
    role: input.role,
    schoolId: school.id,
    schoolName: school.name,
    grade: input.grade,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  const store = await readStore();
  store.accounts.push(account);
  await writeStore(store);
  return account;
}

async function createRemoteAccount(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}): Promise<FunzaAccount> {
  const school = await schoolBySlug(input.schoolId);
  if (!school?.uuid) {
    throw new Error("École inconnue.");
  }

  const admin = supabaseAdmin();
  const email = `funza-${randomUUID()}@users.funza.local`;
  const password = `${randomUUID()}${randomUUID()}`;
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName.trim() },
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message || "Compte impossible à créer.");
  }

  const userId = created.data.user.id;
  const fullName = input.fullName.trim();

  const profile = await admin.from("funza_profiles").upsert({
    id: userId,
    full_name: fullName,
    is_super_admin: false,
  });
  if (profile.error) throw new Error(profile.error.message);

  const membership = await admin.from("funza_memberships").insert({
    user_id: userId,
    school_id: school.uuid,
    role: input.role,
  });
  if (membership.error) throw new Error(membership.error.message);

  const accountRow = await admin.from("funza_ai_accounts").insert({
    user_id: userId,
    school_id: school.uuid,
    role: input.role,
    grade: input.grade,
    status: "pending",
  });
  if (accountRow.error) throw new Error(accountRow.error.message);

  if (input.role === "student") {
    const parts = fullName.split(/\s+/).filter(Boolean);
    await admin.from("funza_students").insert({
      school_id: school.uuid,
      user_id: userId,
      first_name: parts[0] || fullName,
      last_name: parts.slice(1).join(" ") || fullName,
      student_number: `AI-${userId.replace(/-/g, "").slice(0, 8)}`,
    });
  }

  return {
    id: userId,
    fullName,
    role: input.role,
    schoolId: school.id,
    schoolName: school.name,
    grade: input.grade,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
}

export async function createAccount(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}): Promise<FunzaAccount> {
  const existing = await findAccountForLogin(input);
  if (existing) return existing;
  if (supabaseConfigured()) return createRemoteAccount(input);
  return createLocalAccount(input);
}

async function remoteAccountById(id: string): Promise<FunzaAccount | null> {
  const admin = supabaseAdmin();
  const account = await admin
    .from("funza_ai_accounts")
    .select("user_id, school_id, role, grade, status, created_at")
    .eq("user_id", id)
    .maybeSingle();
  if (account.error || !account.data) return null;

  const [profile, school] = await Promise.all([
    admin.from("funza_profiles").select("full_name").eq("id", id).maybeSingle(),
    admin.from("funza_schools").select("slug, name").eq("id", account.data.school_id).maybeSingle(),
  ]);
  if (!school.data?.slug) return null;

  return {
    id: account.data.user_id as string,
    fullName: (profile.data?.full_name as string) || "Compte FUNZA",
    role: account.data.role as AiRole,
    schoolId: school.data.slug as string,
    schoolName: school.data.name as string,
    grade: account.data.grade as string,
    status: (account.data.status as AccessStatus) || "pending",
    createdAt: account.data.created_at as string,
  } satisfies FunzaAccount;
}

export async function accountById(id: string) {
  if (supabaseConfigured()) return remoteAccountById(id);
  const store = await readStore();
  const account = store.accounts.find((item) => item.id === id);
  return account ? normalizeAccount(account) : null;
}

function normalizeIdentity(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export async function findAccountsForLogin(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}) {
  const name = normalizeIdentity(input.fullName);
  const grade = normalizeIdentity(input.grade);
  const accounts = await listAccounts();
  return accounts.filter(
    (account) =>
      normalizeIdentity(account.fullName) === name &&
      account.role === input.role &&
      account.schoolId === input.schoolId &&
      normalizeIdentity(account.grade) === grade,
  );
}

export async function findAccountForLogin(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}) {
  const matches = await findAccountsForLogin(input);
  if (!matches.length) return null;
  const active = matches.filter((account) => account.status === "active");
  const pool = active.length ? active : matches;
  return [...pool].sort((a, b) => {
    const left = a.createdAt ? Date.parse(a.createdAt) : 0;
    const right = b.createdAt ? Date.parse(b.createdAt) : 0;
    return right - left;
  })[0];
}

export async function listAccounts() {
  if (supabaseConfigured()) {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("funza_ai_accounts")
      .select("user_id, school_id, role, grade, status, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const accounts = await Promise.all(rows.map((row) => remoteAccountById(row.user_id as string)));
    return accounts.filter((account): account is FunzaAccount => account !== null);
  }
  const store = await readStore();
  return store.accounts.map(normalizeAccount);
}

export async function setAccountStatus(accountId: string, status: AccessStatus) {
  if (supabaseConfigured()) {
    const { error } = await supabaseAdmin().from("funza_ai_accounts").update({ status }).eq("user_id", accountId);
    if (error) throw new Error(error.message);
    const account = await remoteAccountById(accountId);
    if (!account) throw new Error("Compte introuvable.");
    return account;
  }

  const store = await readStore();
  const account = store.accounts.find((item) => item.id === accountId);
  if (!account) throw new Error("Compte introuvable.");
  account.status = status;
  await writeStore(store);
  return normalizeAccount(account);
}

export function tokenFromRequest(request: Request) {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export async function accountFromRequest(request: Request) {
  const id = decodeSession(tokenFromRequest(request));
  if (!id) return null;
  return accountById(id);
}

export function accountIsActive(account: FunzaAccount | null) {
  return Boolean(account && account.status === "active");
}

export async function activeAccountFromRequest(request: Request) {
  const account = await accountFromRequest(request);
  if (!accountIsActive(account)) return null;
  return account;
}

export function canUseModule(role: AiRole, module: string) {
  if (module === "tutor" || module === "exam") return true;
  if (module === "teacher") return role === "teacher" || role === "director";
  if (module === "analytics") return role === "director";
  return false;
}
