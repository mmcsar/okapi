"use client";

import { useEffect, useState } from "react";

import type { AiProfile, AiRole } from "@/lib/ai/types";

export type FunzaAccount = {
  id: string;
  fullName: string;
  role: AiRole;
  schoolId: string;
  schoolName: string;
  grade: string;
  status?: "pending" | "active" | "refused" | "suspended";
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
};

/** Seul un compte explicitement validé par MMC ouvre FUNZA. Pas d’OTP. */
export function funzaIsOpen(
  account: FunzaAccount | null | undefined,
): account is FunzaAccount & { status: "active" } {
  return account?.status === "active";
}

export const ACCOUNT_SCHOOLS = [
  { id: "sj-lushi", name: "École Saint Joseph", city: "Lubumbashi" },
  { id: "mk-kamp", name: "Collège Mwanga", city: "Kampemba" },
];

export function firstNameOf(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "toi";
  const title = parts[0].toLowerCase().replace(".", "");
  if ((title === "mme" || title === "m" || title === "mr") && parts[1]) return parts[1];
  return parts[0];
}

export async function fetchAccount(): Promise<FunzaAccount | null> {
  const response = await fetch("/api/account/me", { credentials: "include" });
  if (!response.ok) return null;
  const data = (await response.json()) as { account?: FunzaAccount };
  return data.account ?? null;
}

export async function compressAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Photo illisible.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("Photo illisible.");
  return blob;
}

export async function uploadAvatar(file: Blob) {
  const form = new FormData();
  form.set("photo", file, "photo.jpg");
  const response = await fetch("/api/account/avatar", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = (await response.json()) as { account?: FunzaAccount; error?: string };
  if (!response.ok || !data.account) {
    throw new Error(data.error || "Photo impossible à enregistrer.");
  }
  return data.account;
}

export function avatarSrc(account: Pick<FunzaAccount, "hasPhoto" | "photoUpdatedAt"> | null | undefined) {
  if (!account?.hasPhoto) return "/ai/avatar.png";
  return `/api/account/avatar?v=${encodeURIComponent(account.photoUpdatedAt || "1")}`;
}

export async function loginAccount(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
}) {
  const response = await fetch("/api/account/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: input.fullName,
      role: input.role,
      schoolId: input.schoolId,
      grade: input.grade,
    }),
  });
  const data = (await response.json()) as { account?: FunzaAccount; error?: string };
  if (!response.ok || !data.account) {
    throw new Error(data.error || "Connexion impossible.");
  }
  return data.account;
}

export async function saveAccount(input: {
  fullName: string;
  role: AiRole;
  schoolId: string;
  grade: string;
  photo?: Blob | null;
}) {
  const response = await fetch("/api/account/signup", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: input.fullName,
      role: input.role,
      schoolId: input.schoolId,
      grade: input.grade,
    }),
  });
  const data = (await response.json()) as { account?: FunzaAccount; error?: string };
  if (!response.ok || !data.account) {
    throw new Error(data.error || "Création du compte impossible.");
  }
  if (input.photo) {
    return uploadAvatar(input.photo);
  }
  return data.account;
}

export async function clearAccount() {
  await fetch("/api/account/logout", { method: "POST", credentials: "include" });
}

export function accountProfile(account: FunzaAccount, subject?: string): AiProfile {
  return {
    role: account.role,
    name: account.fullName,
    schoolId: account.schoolId,
    schoolName: account.schoolName,
    grade: account.grade,
    subject,
  };
}

export function useFunzaAccount() {
  const [account, setAccount] = useState<FunzaAccount | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAccount()
      .then((next) => {
        if (alive) setAccount(next);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { account, ready, firstName: account ? firstNameOf(account.fullName) : "" };
}
