/** Profondeur du tour — suite de conversation, décision, calcul. Pas les salutations. */

import {
  computeFromMessage,
  computeSystemBlock,
  missingCalcData,
} from "@/lib/okapi-compute";

function normalize(message: string) {
  return message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isGreeting(n: string) {
  return (
    /^(salut|bonjour|bonsoir|mbote|hello|hi|hey|merci|ok|oui|non|ca va|cv|bon)\b/.test(
      n,
    ) && n.length < 42
  );
}

function isFollowUp(n: string, historyCount: number) {
  if (historyCount < 1) return false;
  return /^(et |aussi |continue|precize|precise|pourquoi|combien|lequel|laquelle|du coup|donc |ok mais|et si|ca |c est |cest |pareil|encore|developpe|detaille|et le |et la |et les )/.test(
    n,
  );
}

function isDecision(n: string) {
  return /\b(que faire|conseil|choisir|lequel|laquelle|mieux|risque|plan|strategie|budget|combien|coute|cout|investir|ouvrir|lancer|priorite|vaut le coup|compar|diagnosti|analyse)\b/.test(
    n,
  );
}

function isCalc(n: string) {
  return (
    /\b(calcule|calcul|%\s|pour\s*cent|pourcent|somme|total|marge|benefice|benef|taux|x\s*\d|\d+\s*[\*x×]\s*\d+|formule|equation|poutre|beton|resistance|moyenne|tva|aire|perimetre|vitesse|convertis)\b/.test(
      n,
    ) || /\d[\d\s.,]{2,}\s*(cdf|usd|fc|franc|mm|mpa|knm)/.test(n)
  );
}

function extractConstraints(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
) {
  const blob = `${history
    .slice(-4)
    .map((item) => item.content)
    .join(" ")} ${message}`;
  const found: string[] = [];
  const amounts = blob.match(/\d[\d\s.,]*\s*(?:cdf|usd|fc|%|km|kg|m|h)\b/gi) ?? [];
  for (const item of amounts.slice(0, 6)) found.push(item.replace(/\s+/g, " ").trim());
  const places =
    blob.match(
      /\b(kinshasa|lubumbashi|goma|bukavu|kisangani|kolwezi|matadi|kananga|gombe|limete|rdc|congo)\b/gi,
    ) ?? [];
  for (const item of places.slice(0, 3)) found.push(item);
  if (/\b(budget|delai|demain|semaine|mois|whatsapp|mobile money|m-pesa|airtel|orange)\b/i.test(blob)) {
    found.push("contrainte locale / délai / paiement");
  }
  return [...new Set(found)];
}

function isExpertAsk(n: string) {
  return (
    /\b(explique|comment|pourquoi|etape|methode|corrige|preuve|juridique|contrat|loi|sante|diagnostic|architecture|refacto|debug|exetat|dissertation|physique|chimie)\b/.test(
      n,
    ) || n.length > 140
  );
}

/** La personne demande explicitement la preuve, la source, ou d’où vient le fait. */
export function wantsProof(message: string): boolean {
  const n = normalize(message);
  if (!n) return false;
  if (/\b(preuve|preuves|prouver)\b/.test(n)) return true;
  if (/\bprouve[- ]?(le|la|moi|nous)?\b/.test(n)) return true;
  if (
    /\b(d ou (tu |vous |ca |cela )?(sors|sort|vient|tiens)|d ou ca sort|sur quoi tu te bases|d apres quoi)\b/.test(
      n,
    )
  ) {
    return true;
  }
  if (/\bcomment (tu |vous )?(le |la )?sais\b/.test(n)) return true;
  if (
    /\b((montre|donne|cite|quelle est|quelles sont|ta |tes ).{0,28}(preuve|preuves|source|sources|citation|citations))\b/.test(
      n,
    )
  ) {
    return true;
  }
  if (/\b(justifie|justification|ta source|tes sources)\b/.test(n)) return true;
  return false;
}

/** Enlève la preuve non demandée (paragraphe Preuve, URL collée, « l’extrait indique »). */
export function stripUnsolicitedProof(text: string): string {
  const original = text.replace(/\r\n/g, "\n").trim();
  if (!original) return original;
  let t = original;
  t = t.replace(/(^|\n)[ \t]*(preuve|preuves|source|sources)\s*[:：][^\n]*/gi, "$1");
  t = t.replace(/\s*\(\s*sources?\s*:\s*https?:\/\/[^\s)]+\s*\)/gi, "");
  t = t.replace(/\s*sources?\s*:\s*https?:\/\/[^\s)]+/gi, "");
  t = t.replace(
    /(^|\n)[^\n]*\b(l['’]extrait indique|selon l['’]extrait|d['’]apres l['’]extrait)\b[^\n]*/gi,
    "$1",
  );
  t = t.replace(/\n{3,}/g, "\n\n").trim();
  return t || original;
}

function clipTurn(text: string, max = 420) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function turnNeedsDeepReasoning(
  message: string,
  historyCount = 0,
): boolean {
  const n = normalize(message);
  if (!n || isGreeting(n)) return false;
  if (computeFromMessage(message).length) return true;
  return (
    isDecision(n) ||
    isCalc(n) ||
    isExpertAsk(n) ||
    (isFollowUp(n, historyCount) && (n.includes("?") || n.length > 18))
  );
}

/**
 * Consigne interne pour ce message. Vide si le tour est une simple salutation.
 */
export function okapiTurnBrief(
  message: string,
  historyCount = 0,
  history: { role: "user" | "assistant"; content: string }[] = [],
): string {
  const n = normalize(message);
  if (!n) return "";
  if (isGreeting(n)) {
    return `\n\nTOUR SIMPLE: salutation. Une phrase naturelle, dans la langue du message. Pas de cours, pas de liste.`;
  }

  const follow = isFollowUp(n, historyCount);
  const decision = isDecision(n);
  const calc = isCalc(n) || computeFromMessage(message).length > 0;
  const expert = isExpertAsk(n);
  const deep = decision || calc || expert || follow;
  const computed = computeFromMessage(message);
  const missing = missingCalcData(message);
  const proofAsked = wantsProof(message);

  const constraints = extractConstraints(message, history);
  const lines = [
    `\n\nINTELLIGENCE DE CE TOUR (interne — n’écris pas ces étapes, seulement la réponse):`,
    `- Super intelligence: extraire les contraintes → planifier → résoudre → recouper → répondre. Première phrase = le résultat.`,
    `- Identifie le besoin (chiffre, choix, texte, fait) puis réponds à ça, pas à côté.`,
    `- Garde toutes les contraintes du message et de l’historique. N’en laisse tomber aucune.`,
    proofAsked
      ? `- La personne demande la preuve. Après le résultat, donne la preuve courte : chiffre, extrait, ou source.`
      : `- N’écris pas de preuve, pas de « Preuve : », pas d’URL, pas « l’extrait indique ». Réponds au fait. La preuve seulement si on la demande.`,
    `- Si un calcul ou un choix le demande, garde le nombre, l’unité, la condition, ou la raison qui change le choix — sans coller une source.`,
    `- Recoupe le résultat avec les chiffres donnés. Si deux lectures existent, prends celle qui respecte les contraintes.`,
    `- Pas de ** gras, pas de titre #, pas de LaTeX. Texte brut.`,
    `- Sûr vs supposé: si RESEARCH GROUNDING contient le fait, affirme-le sans « à vérifier ». Ce doute seulement pour un point absent des sources. Ne l’invente pas.`,
    `- Si une donnée manque pour répondre juste, dis exactement ce qui manque. N’invente pas le chiffre.`,
  ];
  if (constraints.length) {
    lines.push(`- Contraintes repérées : ${constraints.join(" · ")}.`);
  }
  if (follow) {
    lines.push(
      `- Suite: le sujet est déjà dans l’historique. Résous « ça », « et », « le prix », « pourquoi ». Ne demande pas de répéter le contexte.`,
    );
    const lastUser = [...history].reverse().find((item) => item.role === "user");
    const lastAssistant = [...history]
      .reverse()
      .find((item) => item.role === "assistant");
    if (lastUser?.content) {
      lines.push(`- Dernière question utile: ${clipTurn(lastUser.content)}`);
    }
    if (lastAssistant?.content) {
      lines.push(`- Dernière réponse utile: ${clipTurn(lastAssistant.content)}`);
    }
  }
  if (calc) {
    lines.push(
      `- Calcul: note complète, pas un résumé. Formule demandée avec tous ses coefficients (φ, 0,85, etc. — ne les retire pas), chaque symbole et son unité, substitution chiffrée, résultat avec l’unité. Vérifie l’arithmétique. Texte lisible, jamais de LaTeX.`,
    );
  }
  if (computed.length) {
    lines.push(
      `- Le moteur a déjà vérifié le calcul. Reprends le RÉSULTAT VÉRIFIÉ. Ne le change pas.`,
    );
  }
  if (missing) {
    lines.push(`- Donnée manquante: ${missing}`);
  }
  if (decision) {
    lines.push(
      `- Décision RDC: une recommandation, le pourquoi en une phrase, le prochain geste (Mobile Money, WhatsApp, démarche simple). Pas dix options.`,
    );
  }
  if (expert && !calc) {
    lines.push(
      `- Question exigeante: va au fond (méthode, limites, prochain geste utile). Pas de résumé creux.`,
    );
  }
  if (deep && !calc) {
    lines.push(
      `- Développe seulement ce qui change la décision. Pas d’introduction.`,
    );
  }
  return `${lines.join("\n")}${computeSystemBlock(computed)}`;
}
