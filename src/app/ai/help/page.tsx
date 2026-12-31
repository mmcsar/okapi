"use client";

import { AiShell } from "@/components/ai/ai-shell";

export default function HelpPage() {
  return (
    <AiShell>
      <h1 className="text-2xl font-bold">Aide</h1>
      <p className="mt-2 text-sm text-[#6d82a6]">
        L&apos;enseignant ouvre FUNZA Enseignant, choisit la matière et la classe, prépare une interrogation, une dictée ou une fiche de leçon, modifie le contenu, puis imprime la copie élève ou le corrigé. Ouvre FUNZA Tuteur, retrouve d&apos;abord tes anciennes conversations, puis commence-en une nouvelle si tu veux. Pose ta question, importe une image, un PDF ou un Word, ou prends une photo pour résoudre l&apos;exercice. Il enseigne aussi l&apos;anglais de 5e : la règle est expliquée en français, avec des exemples en anglais. Pour le français, il peut faire une dictée : tu écoutes la voix française, tu écris, puis il corrige chaque faute. Pour l&apos;année terminale, il aide en culture générale et en dissertation : institutions, citoyenneté, méthode du devoir, problématique et plan. Il crée aussi un schéma ou une image pour aider à comprendre. Il génère des questionnaires pour te faire raisonner, corrige ton travail point par point, puis lit l&apos;explication ou la correction avec une voix française nette.
      </p>
      <p className="mt-4 rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm text-[#16325c]">
        FUNZA t&apos;accompagne dans tes leçons, tes exercices et tes corrections. Si une réponse tarde, réessaie dans un instant.
      </p>
      <p className="mt-4 text-sm text-[#16325c]">
        Les schémas FUNZA restent disponibles pour aider à comprendre, même quand une image plus détaillée n&apos;est pas prête.
      </p>
    </AiShell>
  );
}
