"use client";

import { useEffect, useState } from "react";

import { AiShell } from "@/components/ai/ai-shell";

type Status = {
  configured: boolean;
  provider: "funza-model" | "funza-local";
  model: string;
  imageConfigured?: boolean;
  imageProvider?: string;
};

export default function HelpPage() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    fetch("/api/ai/status", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setStatus(data))
      .catch(() => setStatus(null));
  }, []);

  return (
    <AiShell>
      <h1 className="text-2xl font-bold">Aide</h1>
      <p className="mt-2 text-sm text-[#6d82a6]">
        L&apos;enseignant ouvre FUNZA Enseignant, choisit la matière et la classe, prépare une interrogation, une dictée ou une fiche de leçon, modifie le contenu, puis imprime la copie élève ou le corrigé. Ouvre FUNZA Tuteur, retrouve d&apos;abord tes anciennes conversations, puis commence-en une nouvelle si tu veux. Pose ta question, importe une image, un PDF ou un Word, ou prends une photo pour résoudre l&apos;exercice. Il enseigne aussi l&apos;anglais de 5e : la règle est expliquée en français, avec des exemples en anglais. Pour le français, il peut faire une dictée : tu écoutes la voix française, tu écris, puis il corrige chaque faute. Pour l&apos;année terminale, il aide en culture générale et en dissertation : institutions, citoyenneté, méthode du devoir, problématique et plan. Il crée aussi un schéma ou une image pour aider à comprendre. Il génère des questionnaires pour te faire raisonner, corrige ton travail point par point, puis lit l&apos;explication ou la correction avec une voix française nette.
      </p>
      <p className="mt-4 rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm text-[#16325c]">
        {status?.configured
          ? `Moteur distant prêt · modèle ${status.model}`
          : "Moteur local actif. Colle XAI_API_KEY (Grok) ou GROK_API_KEY, sinon FUNZA reprend l’API d’Okapi Agent."}
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[#16325c]">
        <li>Grok : XAI_API_KEY ou GROK_API_KEY, GROK_MODEL=grok-4.7, puis relance.</li>
        <li>Sinon, si Okapi Agent répond déjà, FUNZA Tuteur utilise la même API.</li>
      </ol>
      <p className="mt-3 text-sm text-[#6d82a6]">
        La clé reste sur le serveur. Les questionnaires, les corrections et les explications passent alors par le modèle distant. Si l&apos;API ne répond pas, FUNZA local continue.
      </p>
      <p className="mt-4 text-sm text-[#16325c]">
        {status?.imageConfigured
          ? `Générateur d'images branché · ${status.imageProvider}`
          : "Les images de compréhension fonctionnent déjà avec les schémas FUNZA. Pour Google ou un autre générateur, ajoute FUNZA_AI_IMAGE_KEY dans web/.env.local."}
      </p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#16325c]">
        <li>Google : FUNZA_AI_IMAGE_KEY=ta_clé et FUNZA_AI_IMAGE_PROVIDER=google.</li>
        <li>Autre générateur compatible OpenAI : FUNZA_AI_IMAGE_PROVIDER=openai et FUNZA_AI_IMAGE_URL=.</li>
        <li>Relance npm run dev. Si le générateur ne répond pas, le schéma local reste affiché.</li>
      </ol>
    </AiShell>
  );
}
