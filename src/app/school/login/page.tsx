"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { fetchAccount, funzaIsOpen } from "@/lib/ai/account";
import { funzaCanOpenSchool } from "@/lib/school-access";
import { SCHOOLS, saveSchool } from "@/lib/school-session";

export default function SchoolLoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const account = await fetchAccount();
      if (!account) {
        router.replace("/ai/login");
        return;
      }
      if (!funzaIsOpen(account)) {
        router.replace("/ai/attente");
        return;
      }
      if (!funzaCanOpenSchool(account.role)) {
        setError(
          "L’espace école est pour la direction et les enseignants, après validation MMC.",
        );
        return;
      }
      const known = SCHOOLS.find((school) => school.id === account.schoolId);
      saveSchool({
        id: account.schoolId,
        name: account.schoolName,
        city: known?.city || "",
      });
      router.push("/school/students");
    } catch {
      setError("Connexion impossible. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <Link href="/#funza" className="mb-8 block text-center">
          <img src="/ai/logo.png" alt="FUNZA AI" className="mx-auto h-16 w-auto object-contain" />
          <p className="mt-2 text-sm text-muted">Espace école · Direction</p>
        </Link>

        <form
          onSubmit={onSubmit}
          className="rounded-3xl bg-surface p-8 shadow-[0_16px_40px_rgba(12,40,56,0.08)]"
        >
          <h1 className="font-[family-name:var(--font-fraunces)] text-2xl">
            Connexion école
          </h1>
          <p className="mt-2 text-sm text-muted">
            Pas de code SMS. MMC SARL valide l’accès depuis le tableau de bord,
            puis tu ouvres l’école avec le même compte FUNZA.
          </p>

          {error ? (
            <p className="mt-4 text-sm font-semibold text-red-600">{error}</p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full rounded-2xl bg-brand py-3.5 text-sm font-bold text-white transition hover:bg-brand-deep disabled:opacity-60"
          >
            {busy ? "Vérification…" : "Continuer"}
          </button>
          <Link
            href="/ai/login"
            className="mt-4 block text-center text-sm font-semibold text-brand"
          >
            Se connecter à FUNZA
          </Link>
          <Link
            href="/ai/signup"
            className="mt-2 block text-center text-sm font-semibold text-brand"
          >
            Demander l’accès MMC
          </Link>
          <Link
            href="/#funza"
            className="mt-2 block text-center text-sm text-muted"
          >
            Retour à Okapi
          </Link>
        </form>
      </div>
    </div>
  );
}
