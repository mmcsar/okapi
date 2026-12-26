import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { ACCOUNT_SCHOOLS } from "@/lib/ai/school-catalog";
import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

export type SchoolStatus = "pending" | "active" | "suspended";

export type MmcSchool = {
  id: string;
  name: string;
  city: string;
  plan: string;
  status: SchoolStatus;
  uuid?: string;
};

type LocalSchool = MmcSchool;

type Store = {
  schools: LocalSchool[];
};

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "funza-mmc.json");

function seedSchools(): LocalSchool[] {
  return ACCOUNT_SCHOOLS.map((school) => ({
    id: school.id,
    name: school.name,
    city: school.city,
    plan: school.id === "sj-lushi" ? "Premium" : "Standard",
    status: "active" as const,
  }));
}

function slugify(name: string, city: string) {
  const base = `${name}-${city}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${base || "ecole"}-${randomUUID().slice(0, 6)}`;
}

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    const schools = Array.isArray(parsed.schools) && parsed.schools.length ? parsed.schools : seedSchools();
    return { schools };
  } catch {
    return { schools: seedSchools() };
  }
}

async function writeStore(store: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

function planLabel(plan: string) {
  if (plan === "premium" || plan === "Premium") return "Premium";
  if (plan === "starter" || plan === "Starter") return "Starter";
  return "Standard";
}

function planValue(plan: string) {
  const label = planLabel(plan);
  if (label === "Premium") return "premium";
  if (label === "Starter") return "starter";
  return "standard";
}

export async function listMmcSchools(): Promise<MmcSchool[]> {
  if (!supabaseConfigured()) {
    const store = await readStore();
    if (!(await fileExists())) await writeStore(store);
    return store.schools;
  }

  const { data, error } = await supabaseAdmin()
    .from("funza_schools")
    .select("id, slug, name, city, subscription_plan, status")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((school) => ({
    id: (school.slug as string) || (school.id as string),
    uuid: school.id as string,
    name: school.name as string,
    city: (school.city as string) || "",
    plan: planLabel(String(school.subscription_plan || "standard")),
    status: school.status === "pending" || school.status === "suspended" ? school.status : "active",
  }));
}

async function fileExists() {
  try {
    await readFile(DATA_FILE, "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function listActiveMmcSchools() {
  const schools = await listMmcSchools();
  return schools.filter((school) => school.status === "active");
}

export async function createMmcSchool(input: { name: string; city: string; plan: string }) {
  const name = input.name.trim();
  const city = input.city.trim();
  if (name.length < 2 || city.length < 2) {
    throw new Error("Indique le nom et la ville de l'école.");
  }

  if (!supabaseConfigured()) {
    const store = await readStore();
    const school: LocalSchool = {
      id: slugify(name, city),
      name,
      city,
      plan: planLabel(input.plan),
      status: "pending",
    };
    store.schools.unshift(school);
    await writeStore(store);
    return school;
  }

  const slug = slugify(name, city);
  const inserted = await supabaseAdmin()
    .from("funza_schools")
    .insert({
      name,
      city,
      slug,
      status: "pending",
      subscription_plan: planValue(input.plan),
    })
    .select("id, slug, name, city, subscription_plan, status")
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message || "École impossible à créer.");
  return {
    id: inserted.data.slug as string,
    uuid: inserted.data.id as string,
    name: inserted.data.name as string,
    city: (inserted.data.city as string) || "",
    plan: planLabel(String(inserted.data.subscription_plan || "standard")),
    status: "pending" as const,
  };
}

export async function setMmcSchoolStatus(schoolId: string, status: SchoolStatus) {
  if (!supabaseConfigured()) {
    const store = await readStore();
    const school = store.schools.find((item) => item.id === schoolId);
    if (!school) throw new Error("École introuvable.");
    school.status = status;
    await writeStore(store);
    return school;
  }

  const updated = await supabaseAdmin()
    .from("funza_schools")
    .update({ status })
    .eq("slug", schoolId)
    .select("id, slug, name, city, subscription_plan, status")
    .maybeSingle();
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data) throw new Error("École introuvable.");
  return {
    id: updated.data.slug as string,
    uuid: updated.data.id as string,
    name: updated.data.name as string,
    city: (updated.data.city as string) || "",
    plan: planLabel(String(updated.data.subscription_plan || "standard")),
    status,
  };
}

