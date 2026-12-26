"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { clearAccount, funzaIsOpen, useFunzaAccount } from "@/lib/ai/account";

export default function WaitingPage() {
  const router = useRouter();
  const { account, ready } = useFunzaAccount();

  useEffect(() => {
    if (!ready) return;
    if (!account) router.replace("/ai/signup");
    if (funzaIsOpen(account)) router.replace("/ai");
  }, [account, ready, router]);

  if (!ready || !account || funzaIsOpen(account)) return null;

  const refused = account.status === "refused";
  const suspended = account.status === "suspended";

  return (
    <div className="funza-auth flex min-h-screen items-center justify-center px-4">
      <div className="funza-auth-card w-full max-w-md rounded-[28px] bg-white p-8">
        <img src="/ai/logo.png" alt="FUNZA AI" className="funza-logo-float mx-auto h-14 w-auto object-contain" />
        <h1 className="mt-5 text-center font-[family-name:var(--font-fraunces)] text-3xl text-[#16325c]">
          {refused ? "Accès refusé" : suspended ? "Accès suspendu" : "En attente de MMC"}
        </h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-[#5b6f8f]">
          {refused
            ? "MMC SARL n'a pas accordé l'accès à ce compte."
            : suspended
              ? "MMC SARL a suspendu l'accès de ce compte."
              : `${account.fullName}, ton compte est créé. Pas de code SMS : MMC SARL valide l’accès depuis le tableau de bord.`}
        </p>
        <p className="mt-4 text-center text-sm text-[#5b6f8f]">
          {account.schoolName} · {account.grade}
        </p>
        <button
          type="button"
          className="mt-6 w-full rounded-2xl bg-[#1d6bff] py-3 text-sm font-bold text-white"
          onClick={() => window.location.reload()}
        >
          Vérifier à nouveau
        </button>
        <button
          type="button"
          className="mt-3 w-full text-sm font-semibold text-[#5b6f8f]"
          onClick={async () => {
            await clearAccount();
            router.replace("/ai/signup");
          }}
        >
          Utiliser un autre compte
        </button>
        <Link href="/" className="mt-4 block text-center text-sm font-semibold text-[#1d6bff]">
          Retour à l&apos;accueil
        </Link>
      </div>
    </div>
  );
}
