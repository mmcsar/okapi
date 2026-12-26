import { ACCOUNT_SCHOOLS } from "@/lib/ai/school-catalog";
import { listActiveMmcSchools } from "@/lib/mmc/store";
import { supabaseConfigured } from "@/lib/funza-supabase/admin";

export { ACCOUNT_SCHOOLS };

export type AccountSchool = {
  id: string;
  name: string;
  city: string;
  uuid?: string;
};

export async function listAccountSchools(): Promise<AccountSchool[]> {
  if (!supabaseConfigured()) {
    const schools = await listActiveMmcSchools();
    return schools.map((school) => ({ id: school.id, name: school.name, city: school.city }));
  }

  const schools = await listActiveMmcSchools();
  return schools.map((school) => ({
    id: school.id,
    name: school.name,
    city: school.city,
    uuid: school.uuid,
  }));
}

export async function schoolBySlug(slug: string) {
  const schools = await listAccountSchools();
  return schools.find((school) => school.id === slug) ?? null;
}

export async function schoolUuidBySlug(slug: string) {
  const school = await schoolBySlug(slug);
  if (!school) return null;
  if (school.uuid) return school.uuid;
  return null;
}

export { ACCOUNT_SCHOOLS as FALLBACK_SCHOOLS };
