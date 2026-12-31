"use client";

import { AiShell } from "@/components/ai/ai-shell";
import { useFunzaAccount } from "@/lib/ai/account";

export default function SettingsPage() {
  const { account } = useFunzaAccount();

  return (
    <AiShell>
      <h1 className="text-2xl font-bold">Paramètres</h1>
      <p className="mt-2 text-sm text-[#6d82a6]">Langue : français · École : {account?.schoolName ?? "—"}</p>
      <article className="mt-5 rounded-2xl bg-[#f4f7fd] px-4 py-4">
        <p className="text-sm font-bold text-[#16325c]">FUNZA AI</p>
        <p className="mt-2 text-sm text-[#6d82a6]">
          FUNZA répond à tes questions, lit tes documents et t&apos;aide à comprendre, dans ta langue et pour ta classe.
        </p>
      </article>
      <article className="mt-4 rounded-2xl bg-[#f4f7fd] px-4 py-4">
        <p className="text-sm font-bold text-[#16325c]">Schémas et images</p>
        <p className="mt-2 text-sm text-[#6d82a6]">
          Quand c&apos;est utile, FUNZA affiche un schéma pour t&apos;aider à comprendre la leçon.
        </p>
      </article>
    </AiShell>
  );
}
