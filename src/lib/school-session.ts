"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

export type SchoolSession = {
  id: string;
  name: string;
  city: string;
};

export const SCHOOLS: SchoolSession[] = [
  { id: "sj-lushi", name: "École Saint Joseph", city: "Lubumbashi" },
  { id: "mk-kamp", name: "Collège Mwanga", city: "Kampemba" },
];

const SCHOOL_KEY = "funza.school";
const listeners = new Set<() => void>();

function emitSchoolChange() {
  listeners.forEach((listener) => listener());
}

export function readSchool(): SchoolSession | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(SCHOOL_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SchoolSession;
    return SCHOOLS.find((school) => school.id === parsed.id) ?? null;
  } catch {
    return null;
  }
}

export function saveSchool(school: SchoolSession) {
  sessionStorage.setItem(SCHOOL_KEY, JSON.stringify({ id: school.id, name: school.name, city: school.city }));
  emitSchoolChange();
}

function subscribeSchool(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

function emptySubscribe() {
  return () => undefined;
}

export function useSchoolSession() {
  return useSyncExternalStore(subscribeSchool, readSchool, () => null);
}

export function useSchoolHydrated() {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

export function useSchoolGate() {
  const router = useRouter();
  const school = useSchoolSession();
  const hydrated = useSchoolHydrated();

  useEffect(() => {
    if (hydrated && !school) router.replace("/school/login");
  }, [hydrated, router, school]);

  return { school, hydrated, ready: hydrated && Boolean(school) };
}
