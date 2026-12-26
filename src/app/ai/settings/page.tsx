"use client";

import { useEffect, useState } from "react";

import { AiShell } from "@/components/ai/ai-shell";
import { useFunzaAccount } from "@/lib/ai/account";

type Status = {
  configured: boolean;
  provider: "funza-model" | "funza-local";
  model: string;
  endpoint: string;
  imageConfigured?: boolean;
  imageProvider?: string;
  imageModel?: string;
  imageEndpoint?: string;
};

export default function SettingsPage() {
  const { account } = useFunzaAccount();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    fetch("/api/ai/status", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setStatus(data))
      .catch(() => setStatus(null));
  }, []);

  return (
    <AiShell>
      <h1 className="text-2xl font-bold">Paramètres</h1>
      <p className="mt-2 text-sm text-[#6d82a6]">Langue : français · École : {account?.schoolName ?? "—"}</p>
      <article className="mt-5 rounded-2xl bg-[#f4f7fd] px-4 py-4">
        <p className="text-sm font-bold text-[#16325c]">Brancher l&apos;API FUNZA AI</p>
        <p className="mt-2 text-sm text-[#6d82a6]">
          {status?.configured
            ? `API branchée · ${status.model} · ${status.endpoint}`
            : "Aucune clé LLM. Colle XAI_API_KEY (Grok) ou GROK_API_KEY, sinon FUNZA reprend l’API d’Okapi Agent."}
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#16325c]">
          <li>Grok : XAI_API_KEY ou GROK_API_KEY dans .env.local. Modèle : GROK_MODEL=grok-4.7</li>
          <li>Sinon Okapi Agent déjà branché : FUNZA reprend OPENROUTER_API_KEY, sans rien coller.</li>
        </ol>
        <p className="mt-3 text-xs text-[#6d82a6]">La clé n&apos;apparaît jamais dans l&apos;application. Elle reste côté serveur.</p>
      </article>
      <article className="mt-4 rounded-2xl bg-[#f4f7fd] px-4 py-4">
        <p className="text-sm font-bold text-[#16325c]">Brancher un générateur d&apos;images</p>
        <p className="mt-2 text-sm text-[#6d82a6]">
          {status?.imageConfigured
            ? `Images distantes prêtes · ${status.imageProvider} · ${status.imageModel}`
            : "Sans clé d'images, FUNZA dessine déjà un schéma local pour aider à comprendre."}
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#16325c]">
          <li>Pour Google, colle la clé dans FUNZA_AI_IMAGE_KEY et mets FUNZA_AI_IMAGE_PROVIDER=google.</li>
          <li>Pour OpenAI ou un autre générateur compatible, mets FUNZA_AI_IMAGE_PROVIDER=openai et FUNZA_AI_IMAGE_URL.</li>
          <li>Ajuste FUNZA_AI_IMAGE_MODEL si ton fournisseur demande un autre modèle.</li>
          <li>Relance le serveur avec npm run dev.</li>
        </ol>
      </article>
    </AiShell>
  );
}
