"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { funzaIsOpen, useFunzaAccount } from "@/lib/ai/account";
import { SCHOOLS, saveSchool } from "@/lib/school-session";

export function funzaCanOpenSchool(role: string | undefined) {
  return role === "director" || role === "teacher";
}

export function useFunzaSchoolGate() {
  const router = useRouter();
  const { account, ready } = useFunzaAccount();

  useEffect(() => {
    if (!ready) return;
    if (!account) {
      router.replace("/ai/signup");
      return;
    }
    if (!funzaIsOpen(account)) {
      router.replace("/ai/attente");
      return;
    }
    if (!funzaCanOpenSchool(account.role)) {
      router.replace("/ai");
      return;
    }
    const known = SCHOOLS.find((school) => school.id === account.schoolId);
    saveSchool({
      id: account.schoolId,
      name: account.schoolName,
      city: known?.city || "",
    });
  }, [account, ready, router]);

  const allowed = Boolean(
    ready && funzaIsOpen(account) && funzaCanOpenSchool(account?.role),
  );

  return { ready, account, allowed };
}
