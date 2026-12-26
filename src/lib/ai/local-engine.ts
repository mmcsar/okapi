import {
  correctDictation,
  generateDictation,
  isDictationCorrection,
  parseDictationCorrection,
  wantsDictation,
} from "@/lib/ai/dictation";
import { generateQuiz, wantsQuiz } from "@/lib/ai/quiz";
import { DIALOGUE_FOLLOW_UPS, holdDialogueReply } from "@/lib/ai/tutor-dialogue";
import {
  holdTutorExtras,
  type AiAction,
  type AiAttachment,
  type AiCorrection,
  type AiModule,
  type AiProfile,
  type AiReply,
  type RagHit,
  type TeacherPack,
} from "@/lib/ai/types";
import {
  computeFromMessage,
  formatFrNumber,
  solveLinearEquation,
  solveOhm,
} from "@/lib/okapi-compute";

function firstName(name: string) {
  const parts = name.split(" ").filter(Boolean);
  if (!parts.length) return "toi";
  const title = parts[0].toLowerCase().replace(".", "");
  if ((title === "mme" || title === "m" || title === "mr") && parts[1]) return parts[1];
  return parts[0];
}

function wantsEquation(message: string) {
  const text = message.toLowerCase();
  return text.includes("équation") || text.includes("equation") || text.includes("premier degré") || text.includes("premier degre");
}

function wantsDissertation(message: string, subject?: string) {
  const text = `${message} ${subject ?? ""}`.toLowerCase();
  return subject === "Dissertation" || text.includes("dissertation") || text.includes("dissert");
}

function wantsCulture(message: string, subject?: string) {
  const text = `${message} ${subject ?? ""}`.toLowerCase();
  return (
    subject === "Culture générale" ||
    text.includes("culture générale") ||
    text.includes("culture generale") ||
    text.startsWith("culture")
  );
}

function dissertationReply(message: string, profile: AiProfile, action: AiAction, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const simpler = action === "simpler";
  const text = message.toLowerCase();
  const source = sources[0];

  if (text.includes("introduction") || source?.id === "diss-intro") {
    return {
      module: "tutor",
      reply: `${name}, l'introduction de dissertation a quatre temps : une amorce courte, la reprise du sujet, la problématique, puis l'annonce du plan.`,
      formula: "amorce → sujet → problématique → plan",
      steps: [
        "Ouvrir par une phrase qui situe le thème.",
        "Reprendre les mots importants du sujet.",
        "Transformer le sujet en question : c'est la problématique.",
        "Annoncer les deux ou trois parties, sans donner tous les arguments.",
      ],
      example:
        "Sujet : L'éducation change-t-elle une vie ? Problématique : l'école suffit-elle, ou faut-il aussi le travail personnel et le milieu ?",
      exercise: {
        prompt: "À toi : pour le sujet « La jeunesse a-t-elle un rôle dans le développement du pays ? », écris seulement la problématique et l'annonce du plan.",
        hint: "Une question, puis deux ou trois parties.",
        answer:
          "Problématique : la jeunesse peut-elle vraiment peser sur le développement, ou reste-t-elle seulement spectatrice ? Plan : I. le rôle possible des jeunes ; II. les obstacles ; III. les conditions pour agir.",
      },
      sources,
      provider: "funza-local",
      followUps: ["Montre un plan complet", "Explique la problématique", "Corrige mon introduction"],
    };
  }

  if (text.includes("conclusion") || source?.id === "diss-concl") {
    return {
      module: "tutor",
      reply: `${name}, la conclusion fait le bilan. Elle rappelle la problématique, résume le chemin, puis ouvre vers une question proche. Elle n'ajoute pas un nouvel argument principal.`,
      steps: [
        "Rappeler la question du devoir.",
        "Résumer ce que chaque partie a montré.",
        "Donner une réponse nuancée.",
        "Ouvrir brièvement, sans commencer un nouveau développement.",
      ],
      example: "Ainsi, l'éducation peut changer une vie si elle est accompagnée d'effort, de moyens et d'un milieu qui permet d'utiliser ce que l'on a appris.",
      sources,
      provider: "funza-local",
      followUps: ["Montre une conclusion modèle", "Quelle différence avec l'introduction ?", "Corrige ma conclusion"],
    };
  }

  if (text.includes("plan") || text.includes("problématique") || text.includes("problematique") || source?.id === "diss-plan") {
    return {
      module: "tutor",
      reply: `${name}, la problématique est la question à laquelle tout le devoir répond. Le plan organise cette réponse en parties qui restent dans le sujet.`,
      formula: "sujet → problématique → partie I / II / III",
      steps: [
        "Définir les mots du sujet.",
        "Écrire la problématique sous forme de question.",
        "Choisir un plan : idée, limite, puis position nuancée.",
        "Vérifier que chaque partie répond encore à la question.",
      ],
      example:
        "Sujet : Le numérique aide-t-il vraiment à apprendre ? I. le numérique donne accès au savoir ; II. il peut aussi distraire ; III. il aide si l'élève a une méthode.",
      sources,
      provider: "funza-local",
      followUps: ["Aide-moi à analyser un sujet", "Montre l'introduction", "Fais-moi un questionnaire"],
    };
  }

  return {
    module: "tutor",
    reply: simpler
      ? `${name}, une dissertation, c'est répondre à un sujet avec un plan. D'abord tu comprends la question, ensuite tu ranges tes idées, puis tu rédiges.`
      : `${name}, en année terminale, la dissertation suit une méthode stable : analyser le sujet, poser la problématique, construire le plan, puis rédiger introduction, développement et conclusion. ${source ? `Fiche utile : « ${source.title} ». ${source.excerpt}` : ""}`,
    formula: "sujet → problématique → plan → rédaction",
    steps: [
      "Lire le sujet et définir les mots importants.",
      "Poser la problématique.",
      "Choisir un plan en deux ou trois parties.",
      "Rédiger : introduction, paragraphes argumentés, conclusion.",
    ],
    example:
      "Sujet type : L'éducation change-t-elle une vie ? On ne raconte pas toute sa vie : on répond avec des arguments et des exemples.",
    exercise: {
      prompt: "À toi : analyse le sujet « Le travail est-il seulement un moyen de gagner de l'argent ? ». Donne la problématique et un plan.",
      hint: "Définis travail, puis pose une question, puis deux ou trois parties.",
      answer:
        "Problématique : le travail sert-il seulement à gagner de l'argent, ou aussi à se construire et à servir la société ? Plan : I. le travail comme revenu ; II. le travail comme dignité et savoir-faire ; III. les conditions d'un travail juste.",
    },
    sources,
    provider: "funza-local",
    followUps: ["Explique l'introduction", "Aide-moi à faire un plan", "Corrige ma dissertation"],
  };
}

function cultureReply(message: string, profile: AiProfile, action: AiAction, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const simpler = action === "simpler";
  const text = message.toLowerCase();
  const source = sources[0];

  if (text.includes("institution") || text.includes("parlement") || text.includes("constitution") || source?.id === "cg-institutions") {
    return {
      module: "tutor",
      reply: `${name}, en culture générale de terminale, il faut distinguer les institutions de la RDC et dire le rôle de chacune. Le président est le chef de l'État. Le gouvernement conduit la politique. Le Parlement vote les lois : Assemblée nationale et Sénat. La Constitution est la loi fondamentale.`,
      steps: [
        "Nommer l'institution.",
        "Dire son rôle en une phrase.",
        "La distinguer d'une autre institution.",
        "Conclure avec l'idée de séparation des fonctions.",
      ],
      example: "Le Parlement vote les lois. Le gouvernement ne remplace pas le Parlement : il exécute la politique de la nation.",
      exercise: {
        prompt: "À toi : explique en 4 phrases le rôle du Parlement et celui du gouvernement.",
        hint: "L'un vote les lois, l'autre conduit la politique.",
        answer: "Le Parlement vote les lois. Il comprend l'Assemblée nationale et le Sénat. Le gouvernement conduit la politique de la nation. La Constitution reste la loi fondamentale.",
      },
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Parle de la citoyenneté", "Fais-moi un questionnaire"],
    };
  }

  if (text.includes("citoyen") || text.includes("droit") || text.includes("devoir") || source?.id === "cg-citoyen") {
    return {
      module: "tutor",
      reply: `${name}, un citoyen a des droits et des devoirs. Les droits protègent la personne, par exemple l'éducation. Les devoirs demandent de respecter les lois, les autres, et de participer à la vie de la communauté.`,
      steps: [
        "Définir le citoyen.",
        "Donner deux droits.",
        "Donner deux devoirs.",
        "Montrer un exemple à l'école ou dans le quartier.",
      ],
      example: "Aller à l'école relève du droit à l'éducation. Respecter le règlement de l'école relève du devoir.",
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Parle des institutions", "Propose un exercice"],
    };
  }

  return {
    module: "tutor",
    reply: simpler
      ? `${name}, en culture générale, tu réponds avec un fait précis, pas avec une phrase vague. Tu dis de quoi tu parles, puis tu donnes un exemple.`
      : `${name}, pour l'année terminale, une réponse de culture générale suit cette méthode : définir, situer, donner deux faits précis, puis conclure. ${source ? `Voici « ${source.title} ». ${source.excerpt}` : "Tu peux me demander les institutions, la citoyenneté, l'économie de la RDC ou le rôle de la RDC dans le monde."}`,
    steps: [
      "Lire tous les mots de la question.",
      "Définir les termes importants.",
      "Situer le pays, l'institution ou l'enjeu.",
      "Donner deux idées précises, puis une phrase de conclusion.",
    ],
    example: "Question : Quel est le rôle du Parlement ? Réponse : Le Parlement vote les lois. En RDC, il comprend l'Assemblée nationale et le Sénat.",
    exercise: {
      prompt: "À toi : réponds en 5 lignes à la question « Pourquoi le cuivre et le cobalt comptent-ils dans l'économie de la RDC ? »",
      hint: "Nomme la ressource, le lieu, puis le lien avec le travail et le développement.",
      answer:
        "Le cuivre et le cobalt sont des ressources minières importantes, surtout au Haut-Katanga. Ils comptent dans l'économie parce qu'ils créent du travail et des échanges. Pour profiter vraiment au pays, il faut aussi transformer ces richesses et former la population.",
    },
    sources,
    provider: "funza-local",
    followUps: ["Parle des institutions de la RDC", "Explique la citoyenneté", "Fais-moi un questionnaire"],
  };
}

function wantsEnglish(message: string, subject?: string) {
  const text = `${message} ${subject ?? ""}`.toLowerCase();
  return (
    subject === "Anglais" ||
    text.includes("anglais") ||
    text.includes("english") ||
    text.includes("to be") ||
    text.includes("present simple") ||
    text.includes("présent simple") ||
    text.includes("past simple") ||
    text.includes("present continuous")
  );
}

function englishReply(message: string, profile: AiProfile, action: AiAction, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const simpler = action === "simpler";
  const text = message.toLowerCase();
  const source = sources[0];

  if (text.includes("to be") || text.includes("verbe être") || text.includes("verbe etre") || source?.id === "en-tobe") {
    return {
      module: "tutor",
      reply: simpler
        ? `${name}, to be veut dire être. Avec I on dit am, avec he / she / it on dit is, avec you / we / they on dit are.`
        : `${name}, en anglais le verbe to be veut dire être. Au présent, il change selon le sujet : I am, you are, he is, she is, it is, we are, they are.`,
      formula: "I am · he / she / it is · you / we / they are",
      steps: [
        "Repérer le sujet : I, you, he, she, it, we ou they.",
        "Choisir am, is ou are.",
        "Ajouter le reste de la phrase : a student, ready, in Lubumbashi.",
        "Pour nier, ajouter not : she is not ready.",
      ],
      example: "She is a student. → Elle est élève. They are in class. → Ils sont en classe.",
      exercise:
        action === "exercise"
          ? {
              prompt: "À toi : complète avec am, is ou are. 1) I ___ ready. 2) She ___ my friend. 3) They ___ at school.",
              hint: "I prend am, she prend is, they prend are.",
              answer: "I am ready. She is my friend. They are at school.",
            }
          : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un autre exemple", "Propose un exercice"],
    };
  }

  if (text.includes("continuous") || text.includes("en cours") || source?.id === "en-continuous") {
    return {
      module: "tutor",
      reply: `${name}, le present continuous décrit une action en train de se faire. On forme : am / is / are + verbe en -ing.`,
      formula: "sujet + am / is / are + verbe-ing",
      steps: [
        "Choisir am, is ou are selon le sujet.",
        "Ajouter -ing au verbe : read → reading.",
        "Utiliser now ou at the moment si l'action se passe maintenant.",
        "Comparer avec le present simple pour une habitude.",
      ],
      example: "I am reading now. → Je suis en train de lire. She is writing. → Elle écrit en ce moment.",
      exercise:
        action === "exercise"
          ? {
              prompt: "À toi : mets au present continuous. 1) I / read / now. 2) They / listen.",
              hint: "am reading, are listening.",
              answer: "I am reading now. They are listening.",
            }
          : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Quelle différence avec le present simple ?", "Propose un exercice"],
    };
  }

  if (text.includes("past simple") || text.includes("passé simple") || text.includes("passe simple") || source?.id === "en-past") {
    return {
      module: "tutor",
      reply: `${name}, le past simple raconte une action terminée. Les verbes réguliers prennent -ed. Certains verbes sont irréguliers : go → went, see → saw.`,
      formula: "verbe régulier + -ed · did not + base verbale",
      steps: [
        "Repérer que l'action est finie : yesterday, last week.",
        "Si le verbe est régulier, ajouter -ed : play → played.",
        "S'il est irrégulier, apprendre la forme : go → went.",
        "Pour nier ou questionner, utiliser did : Did you play ? I did not play.",
      ],
      example: "Yesterday I visited my aunt. → Hier j'ai rendu visite à ma tante.",
      exercise:
        action === "exercise"
          ? {
              prompt: "À toi : mets au past simple. 1) I play football. 2) She goes to school.",
              hint: "played, went.",
              answer: "I played football. She went to school.",
            }
          : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un verbe irrégulier", "Propose un exercice"],
    };
  }

  if (text.includes("present simple") || text.includes("présent simple") || text.includes("present") || source?.id === "en-present") {
    return {
      module: "tutor",
      reply: simpler
        ? `${name}, le present simple sert pour une habitude. Avec he, she, it, le verbe prend un s.`
        : `${name}, le present simple décrit une habitude ou un fait vrai. On garde la base du verbe, sauf avec he, she, it : on ajoute alors s.`,
      formula: "I / you / we / they + verbe · he / she / it + verbe-s",
      steps: [
        "Repérer le sujet.",
        "Si le sujet est he, she ou it, ajouter s : she studies.",
        "Pour nier : do not, ou does not avec he / she / it.",
        "Pour questionner : Do you study ? Does she study ?",
      ],
      example: "I go to school every day. She lives in Lubumbashi.",
      exercise:
        action === "exercise"
          ? {
              prompt: "À toi : complète. 1) She ___ (study) English. 2) They ___ (play) football.",
              hint: "studies, play.",
              answer: "She studies English. They play football.",
            }
          : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Montre la négation", "Propose un exercice"],
    };
  }

  return {
    module: "tutor",
    reply: source
      ? `${name}, en anglais on explique la règle en français, puis on s'entraîne avec des phrases anglaises. Voici « ${source.title} ». ${source.excerpt}`
      : `${name}, je peux t'apprendre l'anglais de 5e : to be, present simple, present continuous, past simple, questions et vocabulaire de classe. Dis-moi le chapitre.`,
    formula: source?.id === "en-questions" ? "What / Where / Why + auxiliaire + sujet" : undefined,
    steps: [
      "Lire la règle en français.",
      "Répéter l'exemple anglais à voix haute.",
      "Traduire l'exemple pour vérifier le sens.",
      "Écrire une phrase à toi.",
    ],
    example: "Hello, my name is Amina. I am a student in Lubumbashi.",
    exercise: {
      prompt: "À toi : présente-toi en anglais en 3 phrases : ton nom, ta classe, ta ville.",
      hint: "My name is... I am in... I live in...",
      answer: "My name is Amina. I am in 5e secondaire. I live in Lubumbashi.",
    },
    sources,
    provider: "funza-local",
    followUps: ["Explique le verbe to be", "Explique le present simple", "Fais-moi un questionnaire d'anglais"],
  };
}

function importedReply(profile: AiProfile, attachment: AiAttachment, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const kindLabel = attachment.kind === "image" ? "photo" : attachment.kind === "pdf" ? "PDF" : "document Word";
  const cleaned = attachment.text.replace(/\s+/g, " ").trim();
  const excerpt = cleaned.slice(0, 700);
  const source = sources[0];
  const linear = linearFrom(attachment.text);

  if (linear) {
    const x = formatNumber(linear.x);
    return {
      module: "tutor",
      reply: `${name}, j'ai lu ta ${kindLabel}. L'exercice demande de résoudre ${linear.equation}. Voici la résolution, étape par étape.`,
      formula: `${linear.equation} ⇒ x = ${x}`,
      steps: linear.steps,
      example: `${linear.equation} donne x = ${x}.`,
      exercise: {
        prompt: "À toi : résous 3x - 6 = 0 avec la même méthode.",
        hint: "Ajoute 6 des deux côtés, puis divise par 3.",
        answer: "3x = 6, donc x = 2.",
      },
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un exercice semblable", "Montre la vérification"],
    };
  }

  const ohm = attachment.text.toLowerCase().replace(/,/g, ".");
  const resistance = ohm.match(/r\s*=\s*(\d+(?:\.\d+)?)/);
  const intensity = ohm.match(/i\s*=\s*(\d+(?:\.\d+)?)/);
  if ((ohm.includes("ohm") || ohm.includes("u = r")) && resistance && intensity) {
    const r = Number(resistance[1]);
    const i = Number(intensity[1]);
    const u = r * i;
    return {
      module: "tutor",
      reply: `${name}, j'ai lu ta ${kindLabel}. On applique la loi d'Ohm pour trouver la tension.`,
      formula: "U = R × I",
      steps: [
        "Écrire U = R × I.",
        `Remplacer R = ${formatNumber(r)} et I = ${formatNumber(i)}.`,
        `Calculer U = ${formatNumber(u)} V.`,
      ],
      example: `R = ${formatNumber(r)} Ω et I = ${formatNumber(i)} A ⇒ U = ${formatNumber(u)} V`,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un autre exemple", "Propose un exercice"],
    };
  }

  return {
    module: "tutor",
    reply: `${name}, j'ai lu ta ${kindLabel} « ${attachment.name} ». Je résous ce qui est demandé, puis j'explique chaque étape pour ta classe de ${profile.grade}. Consigne lue : ${excerpt || "je m'appuie sur le contenu visuel de la photo."} ${source ? `Je m'appuie aussi sur « ${source.title} ». ${source.excerpt}` : "Si une ligne reste floue, reprends la photo plus nette."}`,
    steps: [
      "Lire la consigne et repérer ce qu'il faut trouver.",
      "Écrire les données utiles.",
      source ? `Appliquer la règle de « ${source.title} ».` : "Appliquer la règle du cours.",
      "Calculer ou rédiger, puis vérifier le résultat.",
    ],
    example: excerpt
      ? `À partir de la photo : ${excerpt.slice(0, 180)}.`
      : "Reprends la consigne de la photo, puis résous une étape après l'autre.",
    exercise: {
      prompt: "À toi : résous le même type d'exercice, puis explique une étape avec tes mots.",
      hint: "Une phrase pour la consigne, une pour la règle, une pour le résultat.",
      answer: excerpt || source?.excerpt || "La résolution doit reprendre la consigne, la règle, puis le résultat vérifié.",
    },
    sources,
    provider: "funza-local",
    followUps: ["Explique plus simplement", "Montre seulement la première étape", "Donne-moi un exercice semblable"],
  };
}

function parseNumber(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function linearFrom(text: string) {
  const solved = solveLinearEquation(text);
  if (!solved) return null;
  return { equation: solved.equation, x: solved.x, steps: solved.steps };
}

function studentX(text: string) {
  const match = text.toLowerCase().replace(/−/g, "-").match(/x\s*=\s*(-?\d+(?:[.,]\d+)?)/);
  return match ? parseNumber(match[1]) : null;
}

function formatNumber(value: number) {
  return formatFrNumber(value);
}

function quizReply(message: string, profile: AiProfile, module: AiModule, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const quiz = generateQuiz(message, profile, sources);
  return {
    module,
    reply:
      module === "teacher"
        ? `Proposition de questionnaire pour ${profile.grade}. Relisez, adaptez, puis validez avant de le donner à la classe. Chaque question demande une justification.`
        : `${name}, voici un questionnaire pour te faire raisonner. Pour chaque question, écris ta démarche : pourquoi, où est l'erreur, ou que se passe-t-il si...`,
    quiz,
    sources,
    provider: "funza-local",
    followUps: ["Corrige mon raisonnement", "Donne-moi un autre questionnaire", "Explique la notion d'abord"],
    disclaimer: module === "teacher" ? "FUNZA Enseignant propose. L'enseignant valide toujours le contenu." : undefined,
  };
}

function quizCorrection(message: string, profile: AiProfile, sources: RagHit[]): AiReply | null {
  if (!/questionnaire de raisonnement/i.test(message)) return null;
  const name = firstName(profile.name);
  const blocks = message.split(/\n(?=Q\d+\.)/).slice(1);
  const items = blocks.map((block, index) => {
    const prompt = block.match(/Q\d+\.\s*([^\n]+)/)?.[1]?.trim() || `Question ${index + 1}`;
    const expected = block.match(/Attendu\s*:\s*([^\n]+)/i)?.[1]?.trim() || "Justifier avec la règle du cours.";
    const student = block.match(/Ma réponse\s*:\s*([\s\S]+)/i)?.[1]?.trim() || "Aucune réponse.";
    const empty = !student || /^aucune réponse\.?$/i.test(student);
    const short = student.replace(/\s+/g, " ").length < 24;
    const expectedTokens = expected
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 3);
    const studentNorm = student
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const hits = expectedTokens.filter((token) => studentNorm.includes(token)).length;
    const good = !empty && !short && hits >= Math.min(2, expectedTokens.length);
    return {
      label: prompt,
      status: empty ? ("missing" as const) : good ? ("ok" as const) : ("fix" as const),
      student: student.slice(0, 280),
      expected,
      why: empty
        ? "Il faut écrire un raisonnement, pas laisser la question vide."
        : good
          ? "Ta réponse reprend l'idée juste et commence à justifier."
          : short
            ? "La réponse est trop courte. Ajoute la règle, puis pourquoi elle s'applique."
            : "Reprends la règle, montre l'erreur ou la conséquence, puis conclus.",
    };
  });
  if (!items.length) return null;
  const okCount = items.filter((item) => item.status === "ok").length;
  const score = `${Math.round((okCount / items.length) * 20)} / 20`;
  const correction: AiCorrection = {
    verdict: okCount === items.length ? "Juste" : okCount === 0 ? "À revoir" : "Partiellement juste",
    score,
    items,
    method: [
      "Relire la question et souligner ce qu'elle demande : pourquoi, erreur, ou conséquence.",
      "Écrire la règle du cours.",
      "Justifier avec un calcul, un exemple ou une phrase claire.",
      "Vérifier que la réponse explique le raisonnement, pas seulement le résultat.",
    ],
  };
  return {
    module: "tutor",
    reply: `${name}, voici la correction de ton questionnaire. ${okCount} réponse${okCount > 1 ? "s" : ""} montre${okCount > 1 ? "nt" : ""} déjà un raisonnement solide. Pour les autres, reprends la règle puis justifie.`,
    correction,
    sources,
    provider: "funza-local",
    followUps: ["Explique l'erreur plus simplement", "Donne-moi un autre questionnaire", "Propose un exercice"],
  };
}

function detailedCorrection(message: string, profile: AiProfile, sources: RagHit[], attachment?: AiAttachment): AiReply {
  const quizReplyCorrection = quizCorrection(message, profile, sources);
  if (quizReplyCorrection) return quizReplyCorrection;

  const name = firstName(profile.name);
  const work = [message, attachment?.text ?? ""].filter(Boolean).join("\n");
  const linear = linearFrom(work);
  const given = studentX(work);
  const source = sources[0];

  let correction: AiCorrection;
  let formula: string | undefined;
  let reply: string;

  if (linear) {
    const expected = formatNumber(linear.x);
    const correct = given !== null && Math.abs(given - linear.x) < 0.001;
    const signError = given !== null && Math.abs(given + linear.x) < 0.001;
    formula = `${linear.equation} ⇒ x = ${expected}`;
    correction = {
      verdict: given === null ? "Méthode à compléter" : correct ? "Juste" : "À revoir",
      score: given === null ? "8 / 20" : correct ? "20 / 20" : signError ? "10 / 20" : "6 / 20",
      items: [
        {
          label: "Mise en équation",
          status: "ok",
          student: linear.equation,
          expected: linear.equation,
          why: "L'équation est bien écrite : un seul x, au premier degré.",
        },
        {
          label: "Résultat",
          status: given === null ? "missing" : correct ? "ok" : "fix",
          student: given === null ? "Aucun résultat indiqué." : `x = ${formatNumber(given)}`,
          expected: `x = ${expected}`,
          why: correct
            ? "Le résultat correspond à la méthode. La vérification consiste à remettre x dans l'équation."
            : signError
              ? "Le nombre est bon, le signe est inversé. Après avoir isolé le terme en x, le nombre qui change de côté change aussi de signe."
              : "Isole le terme en x, puis divise par son coefficient. Écris chaque ligne avant le résultat.",
        },
      ],
      method: linear.steps,
    };
    reply = `${name}, voici la correction détaillée. ${correction.verdict}. ${correct ? "Ta réponse est exacte, je te montre quand même la vérification." : `La valeur attendue est x = ${expected}.`}`;
  } else if (work.toLowerCase().includes("ohm") || work.includes("U =") || work.toLowerCase().includes("tension")) {
    const ohm = solveOhm(work);
    formula = "U = R × I";
    correction = {
      verdict: "Correction de la loi d'Ohm",
      score: ohm ? "16 / 20" : "À vérifier sur 20",
      items: [
        {
          label: "Formule",
          status: "ok",
          student: work.replace(/\s+/g, " ").trim().slice(0, 180) || "Copie importée",
          expected: "U = R × I, avec U en volts, R en ohms et I en ampères.",
          why: "On écrit d'abord la formule, puis on remplace les valeurs, puis on donne l'unité.",
        },
        {
          label: "Calcul",
          status: ohm ? "ok" : "fix",
          student: ohm ? ohm.expression : "Le calcul doit montrer la substitution.",
          expected: ohm ? ohm.result : "Exemple : R = 10 Ω et I = 0,5 A donnent U = 5 V.",
          why: ohm
            ? "Le moteur a recalculé la grandeur manquante à partir des valeurs données."
            : "Une réponse sans substitution ne permet pas de voir où le calcul a dérapé.",
        },
      ],
      method: ohm?.steps ?? ["Écrire U = R × I.", "Remplacer R et I.", "Calculer le produit.", "Ajouter l'unité volt."],
    };
    reply = ohm
      ? `${name}, voici la correction de la loi d'Ohm. ${ohm.result}.`
      : `${name}, voici la correction détaillée de ton travail sur la loi d'Ohm. Je reprends la formule, le calcul et l'unité.`;
  } else {
    const excerpt = work.replace(/\s+/g, " ").trim().slice(0, 420);
    const lines = work
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 8)
      .slice(0, 4);
    correction = {
      verdict: "Correction détaillée",
      score: "À confirmer par l'enseignant",
      items: (lines.length ? lines : [excerpt || "Travail reçu"]).map((line, index) => ({
        label: `Point ${index + 1}`,
        status: "fix" as const,
        student: line.slice(0, 220),
        expected: source
          ? `Reprendre l'idée avec les mots de « ${source.title} ».`
          : "Réécrire la réponse avec la règle, puis un exemple.",
        why: "Une bonne copie nomme la règle, montre la démarche, puis vérifie le résultat.",
      })),
      method: [
        "Relire la question et souligner ce qui est demandé.",
        "Écrire la règle ou la formule avant le calcul.",
        "Montrer chaque étape, pas seulement le résultat.",
        source ? `Comparer avec la fiche « ${source.title} ».` : "Vérifier les unités, les signes et l'orthographe.",
      ],
    };
    reply = `${name}, j'ai corrigé ton travail en détail${attachment ? ` à partir de « ${attachment.name} »` : ""}. Voici ce qui est clair, ce qu'il faut reprendre, et la méthode attendue pour ta classe de ${profile.grade}.`;
  }

  return {
    module: "tutor",
    reply,
    formula,
    steps: correction.method,
    example: correction.items.map((item) => `${item.label} : attendu ${item.expected}`).join(" "),
    correction,
    sources,
    provider: "funza-local",
    followUps: ["Explique l'erreur plus simplement", "Donne-moi un exercice semblable", "Montre la vérification"],
  };
}

function dictationReply(profile: AiProfile, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const dictation = generateDictation(profile);
  return {
    module: "tutor",
    reply: `${name}, voici ta dictée. Écoute d'abord le texte entier, puis phrase par phrase. Le texte reste caché : écris ce que tu entends, ensuite je corrigerai chaque faute.`,
    steps: [
      "Écouter toute la dictée une première fois.",
      "Réécouter phrase par phrase et écrire.",
      "Relire lentement les passages difficiles.",
      "Relire ta copie avant la correction.",
    ],
    dictation,
    sources,
    provider: "funza-local",
    followUps: ["Relis la dictée plus lentement", "Corrige ma dictée", "Donne-moi une autre dictée"],
  };
}

function dictationCorrectionReply(message: string, profile: AiProfile, sources: RagHit[]): AiReply {
  const name = firstName(profile.name);
  const dictation = generateDictation(profile);
  const parsed = parseDictationCorrection(message, dictation.text);
  const correction = correctDictation(parsed.student, parsed.expected);
  return {
    module: "tutor",
    reply: `${name}, voici la correction détaillée de ta dictée. ${correction.verdict}. Note : ${correction.score}. Je reprends chaque faute, le mot attendu et la règle.`,
    steps: correction.method,
    example: parsed.expected,
    correction,
    sources,
    provider: "funza-local",
    followUps: ["Explique l'erreur plus simplement", "Donne-moi une autre dictée", "Fais-moi réviser les accords"],
  };
}

function tutorDialogueReply(message: string, profile: AiProfile, sources: RagHit[], attachment?: AiAttachment): AiReply {
  const name = firstName(profile.name);
  const asked = message.replace(/^[^·]+·\s*/, "").trim().slice(0, 140);
  const heard = attachment
    ? `j'ai bien reçu ton document « ${attachment.name} ».`
    : asked
      ? `tu me dis : « ${asked} ».`
      : "j'ai lu ta question.";
  const opening = name.toLowerCase() === "toi" ? `D'accord, ${heard}` : `${name}, ${heard}`;
  return {
    module: "tutor",
    reply: `${opening} Avant d'expliquer, je veux bien comprendre ton idée. Tu veux surtout comprendre la notion, résoudre un exercice, ou faire vérifier ton raisonnement ? Dis-moi aussi ce que tu as déjà essayé, et où ça bloque.`,
    sources,
    provider: "funza-local",
    followUps: DIALOGUE_FOLLOW_UPS,
    phase: "dialogue",
  };
}

function tutorReply(message: string, profile: AiProfile, action: AiAction, sources: RagHit[], attachment?: AiAttachment): AiReply {
  const name = firstName(profile.name);
  const simpler = action === "simpler";

  if (isDictationCorrection(message)) {
    return dictationCorrectionReply(message, profile, sources);
  }

  if (action === "correct" || /\bcorrig/.test(message.toLowerCase())) {
    return detailedCorrection(message, profile, sources, attachment);
  }

  if (wantsDictation(message, action)) {
    return dictationReply(profile, sources);
  }

  if (wantsQuiz(message, action)) {
    return quizReply(message, profile, "tutor", sources);
  }

  if (attachment) return importedReply(profile, attachment, sources);

  if (wantsDissertation(message, profile.subject) && !wantsEquation(message)) {
    return dissertationReply(message, profile, action, sources);
  }

  if (wantsCulture(message, profile.subject) && !wantsEquation(message)) {
    return cultureReply(message, profile, action, sources);
  }

  if (wantsEnglish(message, profile.subject) && !wantsEquation(message)) {
    return englishReply(message, profile, action, sources);
  }

  const solvedEquation = solveLinearEquation(message);
  if (solvedEquation) {
    return {
      module: "tutor",
      reply: `${name}, pour ${solvedEquation.equation}, on isole x. Le résultat vérifié est x = ${formatNumber(solvedEquation.x)}.`,
      formula: `${solvedEquation.equation} ⇒ x = ${formatNumber(solvedEquation.x)}`,
      steps: solvedEquation.steps,
      example: action === "example" ? `Même méthode : 2x + 4 = 10 donne x = 3.` : undefined,
      exercise:
        action === "exercise"
          ? {
              prompt: "À toi : résous 3x - 6 = 0. Écris chaque étape.",
              hint: "Ajoute 6 des deux côtés, puis divise par 3.",
              answer: "3x = 6, donc x = 2.",
            }
          : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Montre la vérification", "Propose un exercice"],
    };
  }

  if (wantsEquation(message) || sources[0]?.id.startsWith("math-eq")) {
    return {
      module: "tutor",
      reply: simpler
        ? `${name}, une équation du premier degré, c'est une balance. Ce qui est à gauche doit rester égal à ce qui est à droite. On enlève la même chose des deux côtés jusqu'à laisser x tout seul.`
        : `${name}, une équation du premier degré contient une seule inconnue. On isole le terme en x, puis on divise par son coefficient.`,
      formula: "ax + b = c",
      steps: simpler
        ? [
            "Regarde ce qui accompagne x, par exemple + 4.",
            "Fais l'opération inverse des deux côtés.",
            "Divise ensuite par le nombre collé à x.",
            "Vérifie en remettant le résultat dans l'équation.",
          ]
        : [
            "Isoler le terme contenant l'inconnue.",
            "Diviser par le coefficient a.",
            "Vérifier en remplaçant x dans l'équation.",
          ],
      example: action === "example" ? "2x + 4 = 0 ⇒ x = −2" : undefined,
      exercise: action === "exercise"
        ? {
            prompt: "À toi : résous 3x - 6 = 0. Écris chaque étape.",
            hint: "Ajoute 6 des deux côtés, puis divise par 3.",
            answer: "3x = 6, donc x = 2.",
          }
        : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un autre exemple", "Propose un exercice"],
    };
  }

  const computed = computeFromMessage(message).find((hit) => hit.kind === "percent" || hit.kind === "arith");
  if (computed) {
    return {
      module: "tutor",
      reply: `${name}, le calcul ${computed.expression} donne ${computed.result}.`,
      formula: `${computed.expression} = ${computed.result}`,
      steps: computed.steps,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Montre une autre méthode", "Propose un exercice"],
    };
  }

  const text = message.toLowerCase();
  const ohm = solveOhm(message);
  if (ohm) {
    return {
      module: "tutor",
      reply: `${name}, avec la loi d'Ohm, ${ohm.result}.`,
      formula: "U = R × I",
      steps: ohm.steps,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un autre exemple", "Propose un exercice"],
    };
  }
  if (text.includes("ohm")) {
    return {
      module: "tutor",
      reply: `${name}, la loi d'Ohm relie la tension U, la résistance R et l'intensité I. La formule est :`,
      formula: "U = R × I",
      steps: ["Écrire la formule.", "Remplacer R et I par leurs valeurs.", "Calculer U et garder l'unité volt."],
      example: action === "example" ? "R = 10 Ω et I = 0,5 A ⇒ U = 5 V" : undefined,
      sources,
      provider: "funza-local",
      followUps: ["Explique plus simplement", "Donne-moi un autre exemple", "Propose un exercice"],
    };
  }

  const source = sources[0];
  return {
    module: "tutor",
    reply: source
      ? `${name}, voici une explication adaptée à ta classe de ${profile.grade}, à partir de « ${source.title} ». ${source.excerpt}`
      : `${name}, je n'ai pas encore de fiche précise pour cette question. Reformule avec la matière et le chapitre, par exemple « équation du premier degré en mathématiques ».`,
    steps: source
      ? ["Lire la notion.", "Repérer la formule ou la règle.", "Suivre un exemple.", "S'entraîner avec un exercice court."]
      : undefined,
    exercise: source
      ? {
          prompt: `Explique avec tes mots ce que tu as retenu de « ${source.title} ».`,
          hint: "Une phrase pour la règle, une phrase pour un exemple.",
          answer: source.excerpt,
        }
      : undefined,
    sources,
    provider: "funza-local",
    followUps: ["Explique plus simplement", "Propose un exercice", "Fais-moi réviser cette matière"],
  };
}

function topicFrom(message: string) {
  const text = message.toLowerCase();
  if (text.includes("équation") || text.includes("equation")) return "équations du premier degré";
  if (text.includes("ohm")) return "la loi d'Ohm";
  if (text.includes("participe")) return "l'accord du participe passé";
  if (text.includes("eau")) return "l'eau et les changements d'état";
  if (text.includes("anglais") || text.includes("english") || text.includes("present simple") || text.includes("to be")) {
    return "l'anglais de 5e secondaire";
  }
  if (text.includes("dissertation")) return "la dissertation de terminale";
  if (text.includes("culture générale") || text.includes("culture generale")) return "la culture générale de terminale";
  if (text.includes("dictée") || text.includes("dictee") || text.includes("français") || text.includes("francais")) return "le français";
  if (text.includes("histoire")) return "l'histoire";
  if (text.includes("physique")) return "la physique";
  if (text.includes("chimie")) return "la chimie";
  return "le chapitre demandé";
}

function wantsLesson(message: string, action: AiAction) {
  if (action === "lesson") return true;
  return /fiche de le[cç]on|pr[eé]pare(?:r)? (?:une |la )?le[cç]on/.test(message.toLowerCase());
}

function teacherLessonPack(message: string, profile: AiProfile, sources: RagHit[]): TeacherPack {
  const topic = topicFrom(message);
  const grade = profile.grade || "5e Secondaire";
  const subject = profile.subject ?? "Mathématiques";
  const source = sources[0];
  return {
    title: `Fiche de leçon · ${subject} · ${grade}`,
    questions: [
      `Objectif : à la fin de la leçon, l'élève explique ${topic} avec ses mots et réussit un exercice court.`,
      `Classe : ${grade}. Matière : ${subject}.`,
      source ? `Appui : fiche « ${source.title} ».` : "Appui : programme de la classe et exemples du milieu de l'élève.",
    ],
    exercises: [
      "Rappel de 5 minutes : une question simple sur la leçon précédente.",
      `Découverte : présenter ${topic} avec un exemple de Lubumbashi ou du Haut-Katanga.`,
      "Exercices guidés : deux applications, puis un défi pour les plus rapides.",
      "Synthèse : l'élève reformule la règle, puis fait une courte évaluation.",
    ],
    rubric: ["Participation et rappel : 4 points", "Exercices guidés : 8 points", "Synthèse et évaluation : 8 points", "Total : 20 points"],
    answers: [
      source?.excerpt || `Reprendre la règle de ${topic}, puis un exemple vérifié.`,
      "L'enseignant adapte les exemples avant d'entrer en classe.",
    ],
    pedagogy: [
      "L'enseignant valide la fiche avant le cours.",
      "Les élèves en difficulté reçoivent l'exemple guidé en premier.",
      "La synthèse se fait à l'oral, puis à l'écrit.",
    ],
  };
}

function teacherPack(message: string, profile: AiProfile, sources: RagHit[] = []): TeacherPack {
  const topic = topicFrom(message);
  const grade = profile.grade || "5e Secondaire";
  const quiz = generateQuiz(message, profile, sources);
  return {
    title: `Interrogation · ${profile.subject ?? "Mathématiques"} · ${grade}`,
    questions: quiz.questions.map((question) => question.prompt),
    exercises: [
      `Exercice 1 — application directe : ${topic}.`,
      `Exercice 2 — problème court contextualisé pour ${grade}.`,
      `Exercice 3 — défi pour les élèves plus rapides.`,
    ],
    rubric: ["Question 1 : 4 points", "Question 2 : 6 points", "Question 3 : 6 points", "Question 4 : 4 points", "Total : 20 points"],
    answers: quiz.questions.map((question) => question.expected),
    pedagogy: [
      "L'enseignant relit et adapte avant de distribuer.",
      "Les élèves en difficulté peuvent recevoir l'exercice 1 en premier.",
      "La correction se fait au tableau, étape par étape.",
    ],
  };
}

function teacherReply(message: string, profile: AiProfile, sources: RagHit[], action: AiAction): AiReply {
  if (wantsLesson(message, action)) {
    const pack = teacherLessonPack(message, profile, sources);
    return {
      module: "teacher",
      reply: `Fiche de leçon proposée pour ${profile.name}. Relisez, modifiez, puis validez avant le cours.`,
      pack,
      sources,
      provider: "funza-local",
      followUps: ["Ajouter une dictée", "Préparer l'interrogation", "Adapter pour les élèves en difficulté"],
      disclaimer: "FUNZA Enseignant propose. L'enseignant valide toujours le contenu.",
    };
  }
  if (wantsDictation(message, action)) {
    const dictation = generateDictation(profile);
    return {
      module: "teacher",
      reply: `Proposition de dictée pour ${profile.grade}. Relisez le texte, puis validez avant de le lire à la classe.`,
      dictation,
      pack: {
        title: dictation.title,
        questions: dictation.phrases,
        exercises: ["Lire le texte entier.", "Dicter phrase par phrase.", "Relire une dernière fois."],
        rubric: ["Accords : 8 points", "Orthographe et accents : 8 points", "Ponctuation : 4 points", "Total : 20 points"],
        answers: [dictation.text],
        pedagogy: [
          "L'enseignant relit le texte avant la dictée.",
          "Les élèves en difficulté peuvent réécouter une phrase.",
          "La correction se fait au tableau, faute par faute.",
        ],
      },
      sources,
      provider: "funza-local",
      followUps: ["Adapter pour les élèves en difficulté", "Préparer la correction", "Proposer une autre dictée"],
      disclaimer: "FUNZA Enseignant propose. L'enseignant valide toujours le contenu.",
    };
  }
  if (wantsQuiz(message, action)) {
    const quiz = generateQuiz(message, profile, sources);
    const pack = teacherPack(message, profile, sources);
    return {
      ...quizReply(message, profile, "teacher", sources),
      pack: { ...pack, title: quiz.title, questions: quiz.questions.map((question) => question.prompt) },
    };
  }
  const pack = teacherPack(message, profile, sources);
  return {
    module: "teacher",
    reply: `Proposition pour ${profile.name}. Relisez, modifiez, puis validez avant de distribuer à la classe.`,
    pack,
    quiz: generateQuiz(message, profile, sources),
    sources,
    provider: "funza-local",
    followUps: ["Adapter pour les élèves en difficulté", "Ajouter un barème plus détaillé", "Préparer la fiche de leçon"],
    disclaimer: "FUNZA Enseignant propose. L'enseignant valide toujours le contenu.",
  };
}

function examReply(message: string, profile: AiProfile, sources: RagHit[], action: AiAction): AiReply {
  if (wantsQuiz(message, action)) return quizReply(message, profile, "exam", sources);
  const name = firstName(profile.name);
  return {
    module: "exam",
    reply: `${name}, on prépare l'examen par cycles courts : une notion, un exercice, une correction. Ta demande : ${message}`,
    steps: [
      "Choisir la matière la plus fragile.",
      "Relire la fiche de cours.",
      "Faire 5 questions chronométrées.",
      "Corriger et noter ce qui reste flou.",
    ],
    exercise: {
      prompt: "Question type : résous 5x - 10 = 0, puis vérifie ton résultat.",
      hint: "Isoler 5x, puis diviser par 5.",
      answer: "5x = 10, donc x = 2.",
    },
    sources,
    provider: "funza-local",
    followUps: ["Lancer un examen blanc", "Voir mes matières à renforcer", "Corriger cette question"],
  };
}

function analyticsReply(message: string, profile: AiProfile, sources: RagHit[]): AiReply {
  const realBlock = message.includes("Indicateurs réels")
    ? message.slice(message.indexOf("Indicateurs réels"))
    : "";
  const lines = realBlock
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("Indicateurs réels"));
  return {
    module: "analytics",
    reply: lines.length
      ? `Pour ${profile.schoolName}, voici les indicateurs réels à examiner par la direction.`
      : `Pour ${profile.schoolName}, les indicateurs réels ne sont pas encore disponibles. La direction examine uniquement des chiffres constatés.`,
    steps: lines.length
      ? lines.slice(0, 8)
      : ["Aucun pourcentage de démonstration n'est utilisé.", "Relancer le pilotage quand les élèves auront travaillé dans FUNZA."],
    sources,
    provider: "funza-local",
    followUps: ["Voir les matières en difficulté", "Proposer un plan de soutien", "Comparer avec les présences"],
    disclaimer:
      "L'IA fournit des indicateurs à examiner. Elle ne décide pas qu'un élève échoue ni qu'un enseignant est mauvais.",
  };
}

type EducateOptions = {
  module: AiModule;
  action: AiAction;
  message: string;
  profile: AiProfile;
  sources: RagHit[];
  attachment?: AiAttachment;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  dialoguePhase?: boolean;
};

export function localEducate(opts: EducateOptions): AiReply {
  const result = educate(opts);
  if (!result.reply.startsWith("toi, ")) return result;
  const rest = result.reply.slice(5);
  return { ...result, reply: `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` };
}

function educate(opts: EducateOptions): AiReply {
  if (opts.module === "tutor" && opts.dialoguePhase) {
    return holdDialogueReply(tutorDialogueReply(opts.message, opts.profile, opts.sources, opts.attachment));
  }
  if (isDictationCorrection(opts.message)) {
    return { ...dictationCorrectionReply(opts.message, opts.profile, opts.sources), module: opts.module };
  }
  if (opts.action === "correct" || /\bcorrig/.test(opts.message.toLowerCase())) {
    const corrected = detailedCorrection(opts.message, opts.profile, opts.sources, opts.attachment);
    if (opts.module === "teacher") {
      return {
        ...corrected,
        module: "teacher",
        reply: `Correction proposée pour ${opts.profile.name}. Relisez chaque point, puis confirmez la note avant de la rendre.`,
        followUps: ["Adapter le barème", "Préparer la reprise", "Imprimer le corrigé"],
        disclaimer: "FUNZA propose. L'enseignant garde la note finale.",
      };
    }
    return { ...corrected, module: opts.module };
  }
  if (opts.module === "tutor" && wantsDictation(opts.message, opts.action)) {
    return dictationReply(opts.profile, opts.sources);
  }
  if (opts.module === "teacher") return teacherReply(opts.message, opts.profile, opts.sources, opts.action);
  if (opts.module === "exam") return examReply(opts.message, opts.profile, opts.sources, opts.action);
  if (opts.module === "analytics") return analyticsReply(opts.message, opts.profile, opts.sources);
  return holdTutorExtras(
    tutorReply(opts.message, opts.profile, opts.action, opts.sources, opts.attachment),
    opts.action,
    opts.message,
  );
}
