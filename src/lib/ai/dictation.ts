import type { AiCorrection, AiCorrectionItem, AiDictation, AiProfile } from "@/lib/ai/types";

const TEXTS = {
  "5e": {
    title: "Dictée · 5e Secondaire",
    text: "Les élèves de Lubumbashi préparent leur leçon de français. Ils écoutent la dictée, puis ils écrivent chaque phrase avec attention. Une bonne copie respecte les accords, les accents et la ponctuation.",
  },
  "6e": {
    title: "Dictée · année terminale",
    text: "À l'approche des examens, les élèves relisent leurs cours et s'entraînent à la dictée. Ils savent qu'une phrase claire demande des accords justes, des accents placés et une ponctuation soignée. Le travail régulier construit la confiance.",
  },
} as const;

const HOMOPHONES: Record<string, string> = {
  a: "à",
  à: "a",
  et: "est",
  est: "et",
  ou: "où",
  où: "ou",
  son: "sont",
  sont: "son",
  ce: "se",
  se: "ce",
  ces: "ses",
  ses: "ces",
  on: "ont",
  ont: "on",
  la: "là",
  là: "la",
  du: "dû",
  dû: "du",
};

export function wantsDictation(message: string, action?: string) {
  if (action === "dictate") return true;
  return /dictée|dictee|dictation/.test(message.toLowerCase());
}

export function isDictationCorrection(message: string) {
  const text = message.toLowerCase();
  return text.includes("corrige ma dictée") || text.includes("texte attendu de la dictée") || text.includes("ma dictée :");
}

function phrasesOf(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function generateDictation(profile: AiProfile): AiDictation {
  const terminal = /6e|terminale/i.test(profile.grade);
  const chosen = terminal ? TEXTS["6e"] : TEXTS["5e"];
  return {
    title: chosen.title,
    text: chosen.text,
    phrases: phrasesOf(chosen.text),
    hint: "Écoute d'abord toute la dictée, puis phrase par phrase. Écris ensuite ce que tu as entendu.",
  };
}

function stripAccents(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

function tokens(text: string) {
  return text.replace(/[’']/g, "'").match(/[\p{L}\p{N}']+|[.,;:!?]/gu) ?? [];
}

function whyFor(student: string, expected: string) {
  if (!student) return "Ce mot manque dans ta copie. Relis la phrase et écris-le en entier.";
  if (student.toLowerCase() === expected.toLowerCase() && student !== expected) {
    return "La majuscule compte en début de phrase ou pour un nom propre.";
  }
  if (stripAccents(student.toLowerCase()) === stripAccents(expected.toLowerCase())) {
    return "Les lettres sont justes, mais l'accent manque ou n'est pas le bon. En dictée, l'accent fait partie du mot.";
  }
  if (HOMOPHONES[expected.toLowerCase()] === student.toLowerCase() || HOMOPHONES[student.toLowerCase()] === expected.toLowerCase()) {
    return `Attention à l'homophone : on entend presque pareil, mais on écrit « ${expected} » et non « ${student} ».`;
  }
  if (/[.,;:!?]/.test(expected) || /[.,;:!?]/.test(student)) {
    return "La ponctuation organise la phrase. Un point, une virgule ou un point d'interrogation change la lecture.";
  }
  if (expected.endsWith("s") !== student.endsWith("s") || expected.endsWith("e") !== student.endsWith("e")) {
    return "Vérifie l'accord : le mot doit suivre le genre et le nombre du nom ou du sujet.";
  }
  return `Le mot attendu est « ${expected} ». Relis le son, puis vérifie les lettres une à une.`;
}

export function parseDictationCorrection(message: string, fallbackText: string) {
  const expectedMatch = message.match(/Texte attendu de la dictée\s*:\s*([\s\S]*?)\nMa dictée\s*:/i);
  const studentMatch = message.match(/Ma dictée\s*:\s*([\s\S]*)$/i);
  return {
    expected: (expectedMatch?.[1] ?? fallbackText).trim(),
    student: (studentMatch?.[1] ?? "").trim(),
  };
}

export function correctDictation(studentText: string, expectedText: string): AiCorrection {
  const expected = tokens(expectedText);
  const student = tokens(studentText);
  const items: AiCorrectionItem[] = [];
  let i = 0;
  let j = 0;
  let errors = 0;

  while (i < expected.length || j < student.length) {
    const want = expected[i];
    const got = student[j];
    if (want && got && want.toLowerCase() === got.toLowerCase() && want === got) {
      i += 1;
      j += 1;
      continue;
    }
    if (want && got && want.toLowerCase() === got.toLowerCase()) {
      errors += 1;
      items.push({
        label: `Mot ${items.length + 1}`,
        status: "fix",
        student: got,
        expected: want,
        why: whyFor(got, want),
      });
      i += 1;
      j += 1;
      continue;
    }
    if (want && got && stripAccents(want.toLowerCase()) === stripAccents(got.toLowerCase())) {
      errors += 1;
      items.push({
        label: `Accent · ${want}`,
        status: "fix",
        student: got,
        expected: want,
        why: whyFor(got, want),
      });
      i += 1;
      j += 1;
      continue;
    }
    if (want && student[j + 1] && want.toLowerCase() === student[j + 1].toLowerCase()) {
      errors += 1;
      items.push({
        label: "Mot en trop",
        status: "fix",
        student: got ?? "",
        expected: "Aucun mot en trop.",
        why: "Un mot a été ajouté. Relis la phrase entendue et garde seulement les mots de la dictée.",
      });
      j += 1;
      continue;
    }
    if (want) {
      errors += 1;
      items.push({
        label: got ? `Mot · ${want}` : `Mot manquant · ${want}`,
        status: got ? "fix" : "missing",
        student: got || "Mot absent.",
        expected: want,
        why: whyFor(got ?? "", want),
      });
      i += 1;
      if (got) j += 1;
      continue;
    }
    if (got) {
      errors += 1;
      items.push({
        label: "Mot en trop",
        status: "fix",
        student: got,
        expected: "Fin de la dictée.",
        why: "La dictée est déjà terminée. Relis ta copie et retire les mots ajoutés.",
      });
      j += 1;
    }
  }

  if (!studentText.trim()) {
    return {
      verdict: "À revoir",
      score: "0 / 20",
      items: [
        {
          label: "Copie vide",
          status: "missing",
          student: "Aucun texte écrit.",
          expected: expectedText,
          why: "Écoute la dictée, puis écris les phrases avant de demander la correction.",
        },
      ],
      method: ["Écouter toute la dictée.", "Réécouter phrase par phrase.", "Écrire, puis relire à voix basse."],
    };
  }

  const score = Math.max(0, 20 - errors);
  const verdict = errors === 0 ? "Juste" : errors <= 3 ? "Partiellement juste" : "À revoir";
  return {
    verdict,
    score: `${score} / 20`,
    items: items.length
      ? items.slice(0, 12)
      : [
          {
            label: "Dictée complète",
            status: "ok",
            student: studentText.trim(),
            expected: expectedText,
            why: "Les mots, les accords, les accents et la ponctuation correspondent au texte lu.",
          },
        ],
    method: [
      "Réécouter la phrase où se trouve l'erreur.",
      "Vérifier les accords avec le sujet ou le nom.",
      "Contrôler les accents et les homophones : a/à, et/est, ou/où.",
      "Relire la ponctuation : virgules et points.",
    ],
  };
}

export function dictationCorrectionMessage(dictation: AiDictation, studentText: string) {
  return `Corrige ma dictée en détail.\nTexte attendu de la dictée :\n${dictation.text}\nMa dictée :\n${studentText.trim() || "Aucune réponse."}`;
}
