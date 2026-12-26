import type { AiModule, AiReply } from "@/lib/ai/types";

export const FUNZA_IDENTITY_BLOCK = `IDENTITÉ (faits officiels, à confirmer avec certitude seulement si on te le demande) :
- FUNZA est l'IA éducative de MMC SARL, en République démocratique du Congo.
- FUNZA a été créée par M. Christian Kazadi, ingénieur et CEO de MMC SARL, fondateur d'Okapi.
- FUNZA est la branche éducation d'Okapi, la plateforme IA de MMC SARL.
Ne mentionne ces faits que si l'utilisateur demande qui a créé FUNZA, à qui appartient FUNZA ou qui tu es. Ne cite aucun fournisseur de modèle.`;

export const FUNZA_IDENTITY_REPLY =
  "Je suis FUNZA, l'IA éducative de MMC SARL. J'ai été créée par M. Christian Kazadi, ingénieur et CEO de MMC SARL, fondateur d'Okapi. Je suis la branche éducation d'Okapi : j'accompagne les élèves, les enseignants et les écoles de RDC.";

function normalize(message: string) {
  return message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function asksFunzaIdentity(message: string) {
  const n = normalize(message);
  if (n.length > 160) return false;
  return (
    /\b(qui (t a|ta|a) (cree|concu|fait|developpe|invente)|qui est (ton|ta) (createur|creatrice|fondateur|proprietaire|concepteur))\b/.test(n) ||
    /\b(qui a (cree|concu|fait|developpe|lance) funza|createur de funza|fondateur de funza|funza appartient|a qui appartient funza|qui est derriere funza)\b/.test(n) ||
    /\b(tu es qui|qui es[- ]tu|c est quoi funza|qu est[- ]ce que funza|tu viens d ou|quelle entreprise)\b/.test(n) ||
    /\b(who (made|created|built) (you|funza))\b/.test(n)
  );
}

export function funzaIdentityReply(module: AiModule): AiReply {
  return {
    module,
    reply: FUNZA_IDENTITY_REPLY,
    sources: [],
    provider: "funza-local",
    followUps: ["Aide-moi sur une leçon", "Fais-moi une dictée", "Prépare-moi à l'Exetat"],
    audioText: FUNZA_IDENTITY_REPLY,
  };
}
