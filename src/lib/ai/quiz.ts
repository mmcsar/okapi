import type { AiProfile, AiQuiz, AiQuizQuestion, RagHit } from "@/lib/ai/types";

type QuizBank = {
  match: (text: string, subject?: string) => boolean;
  title: string;
  goal: string;
  questions: Array<Omit<AiQuizQuestion, "id">>;
};

const BANKS: QuizBank[] = [
  {
    match: (text) => /equation|équation|premier degre|premier degré/.test(text),
    title: "Questionnaire de raisonnement · équations",
    goal: "Justifier chaque transformation, trouver l'erreur, puis inventer un cas.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi isole-t-on le terme en x au lieu de deviner la valeur de x ?",
        hint: "Pense à une balance : ce que tu fais d'un côté, tu le fais de l'autre.",
        expected: "On isole x pour garder l'égalité vraie. Deviner ne prouve pas que les deux membres restent égaux.",
      },
      {
        kind: "erreur",
        prompt: "Un camarade écrit : 2x + 4 = 0, donc x = 2. Où est l'erreur, et pourquoi ?",
        hint: "Regarde le signe après avoir fait passer 4 de l'autre côté.",
        expected: "Il a oublié le signe. 2x = -4, donc x = -2. Le +4 devient -4 en changeant de membre.",
      },
      {
        kind: "si",
        prompt: "Si l'équation devient 3x - 6 = 0, que se passe-t-il pour x si on ajoute 6 des deux côtés ? Justifie.",
        hint: "Écris la nouvelle égalité avant de diviser.",
        expected: "On obtient 3x = 6, donc x = 2. Ajouter 6 des deux côtés conserve l'égalité.",
      },
      {
        kind: "expliquer",
        prompt: "Invente une équation du premier degré dont la solution est x = -3, puis explique ta construction.",
        hint: "Pars de x = -3 et remonte les opérations inverses.",
        expected: "Exemple : x + 3 = 0, ou 2x + 6 = 0. On construit l'équation à partir de la solution, puis on vérifie.",
      },
    ],
  },
  {
    match: (text) => /pythagore|hypotenuse|hypoténuse|triangle rectangle/.test(text),
    title: "Questionnaire de raisonnement · Pythagore",
    goal: "Relier l'angle droit, l'hypoténuse et la vérification.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi l'hypoténuse est-elle toujours le plus long côté d'un triangle rectangle ?",
        hint: "Elle est opposée à l'angle droit, donc elle « ouvre » le triangle.",
        expected: "L'hypoténuse est opposée à l'angle droit. Les deux autres côtés forment cet angle, donc ils sont plus courts.",
      },
      {
        kind: "erreur",
        prompt: "Les côtés de l'angle droit mesurent 5 cm et 12 cm. Un élève dit que l'hypoténuse vaut 17 cm. Pourquoi est-ce faux ?",
        hint: "Pythagore additionne les carrés, pas les longueurs.",
        expected: "5 + 12 = 17 additionne les côtés. Il faut 5² + 12² = 25 + 144 = 169, donc l'hypoténuse vaut 13 cm.",
      },
      {
        kind: "si",
        prompt: "Que se passe-t-il si le triangle n'a pas d'angle droit ? Peut-on encore appliquer a² + b² = c² ?",
        hint: "Le théorème a une condition.",
        expected: "Non. Pythagore s'applique seulement dans un triangle rectangle. Sans angle droit, la formule n'est plus vraie.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec tes mots pourquoi 3² + 4² = 5², sans seulement réciter la formule.",
        hint: "Calcule les carrés, puis dis ce que représente 5.",
        expected: "9 + 16 = 25, et 25 = 5². Donc le côté opposé à l'angle droit mesure 5 cm.",
      },
    ],
  },
  {
    match: (text) => /pourcent|remise|proportion/.test(text),
    title: "Questionnaire de raisonnement · pourcentages",
    goal: "Comprendre le pourcentage comme une part de 100, puis l'appliquer.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi écrit-on 15 % sous la forme 15/100 avant de calculer 15 % de 200 ?",
        hint: "Pour cent veut dire pour 100.",
        expected: "15 % signifie 15 parts sur 100. On multiplie donc 15/100 par 200 pour trouver la part correspondante.",
      },
      {
        kind: "erreur",
        prompt: "Un cahier coûte 4 000 FC avec 10 % de remise. Un élève paie 400 FC. Où est l'erreur ?",
        hint: "400 FC est la remise, pas le prix final.",
        expected: "10 % de 4 000 = 400. C'est le montant retiré. Le prix à payer est 4 000 - 400 = 3 600 FC.",
      },
      {
        kind: "si",
        prompt: "Si la remise passe de 10 % à 20 %, le prix final est-il deux fois plus petit ? Justifie avec 4 000 FC.",
        hint: "Calcule les deux prix finaux.",
        expected: "Non. À 10 %, on paie 3 600 FC. À 20 %, la remise est 800 FC et on paie 3 200 FC. Le prix final ne diminue pas de moitié.",
      },
      {
        kind: "expliquer",
        prompt: "Explique à un camarade comment trouver 15 % de 200, étape par étape.",
        hint: "Fraction, multiplication, résultat.",
        expected: "15 % = 15/100. 15/100 × 200 = 30. Donc 15 % de 200 font 30.",
      },
    ],
  },
  {
    match: (text) => /ohm|tension|resistance|résistance|intensite|intensité/.test(text),
    title: "Questionnaire de raisonnement · loi d'Ohm",
    goal: "Relier U, R et I, puis prévoir ce qui change.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi écrit-on d'abord U = R × I avant de remplacer les nombres ?",
        hint: "La formule fixe le lien et les unités.",
        expected: "La formule montre quelle grandeur dépend des autres. On remplace ensuite R et I, puis on donne U en volts.",
      },
      {
        kind: "erreur",
        prompt: "R = 10 Ω et I = 0,5 A. Un élève calcule U = 10 + 0,5 = 10,5. Quelle confusion a-t-il faite ?",
        hint: "La loi d'Ohm multiplie, elle n'additionne pas.",
        expected: "Il a additionné au lieu de multiplier. U = 10 × 0,5 = 5 V.",
      },
      {
        kind: "si",
        prompt: "Si la résistance double et que l'intensité reste la même, que devient la tension ? Pourquoi ?",
        hint: "U est proportionnelle à R quand I ne change pas.",
        expected: "La tension double aussi, car U = R × I. Si R double et I reste constant, U double.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec un exemple de la vie quotidienne ce que représente une grande résistance.",
        hint: "Pense à un passage étroit pour le courant.",
        expected: "Une grande résistance freine le courant. Pour une même tension, l'intensité devient plus petite.",
      },
    ],
  },
  {
    match: (text) => /vitesse|km\/h|distance|taxi/.test(text),
    title: "Questionnaire de raisonnement · vitesse",
    goal: "Convertir le temps, puis justifier v = d / t.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi convertit-on 1 h 30 min en 1,5 h avant de calculer la vitesse ?",
        hint: "L'unité de temps doit correspondre à km/h.",
        expected: "La vitesse en km/h demande un temps en heures. 1 h 30 min = 1,5 h, sinon le calcul mélange les unités.",
      },
      {
        kind: "erreur",
        prompt: "Un taxi parcourt 60 km en 1 h 30 min. Un élève dit 60 km/h. Où est l'erreur ?",
        hint: "Il a oublié que le trajet dure plus d'une heure.",
        expected: "60 km/h serait vrai en 1 heure. En 1,5 h, v = 60 / 1,5 = 40 km/h.",
      },
      {
        kind: "si",
        prompt: "Si le même taxi met deux fois plus de temps pour 60 km, que devient sa vitesse moyenne ?",
        hint: "La distance reste la même, le temps augmente.",
        expected: "La vitesse moyenne est divisée par deux, car v = d / t. Plus de temps pour la même distance donne une vitesse plus petite.",
      },
      {
        kind: "expliquer",
        prompt: "Explique la différence entre distance parcourue et vitesse moyenne.",
        hint: "L'une se mesure en km, l'autre en km/h.",
        expected: "La distance dit combien de kilomètres on a faits. La vitesse moyenne dit combien de kilomètres on fait en une heure.",
      },
    ],
  },
  {
    match: (text) => /participe|accord|auxiliaire/.test(text),
    title: "Questionnaire de raisonnement · participe passé",
    goal: "Choisir l'accord selon l'auxiliaire, puis justifier.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi le participe passé s'accorde-t-il avec le sujet quand l'auxiliaire est être ?",
        hint: "Avec être, le participe se comporte comme un adjectif du sujet.",
        expected: "Avec être, le participe passé s'accorde en genre et en nombre avec le sujet : elle est partie, ils sont partis.",
      },
      {
        kind: "erreur",
        prompt: "Un élève écrit : « j'ai écrites des lettres ». Où est l'erreur, et pourquoi ?",
        hint: "Cherche si le COD est placé avant le verbe.",
        expected: "Avec avoir, on n'accorde pas si le COD est après le verbe. On écrit : j'ai écrit des lettres.",
      },
      {
        kind: "si",
        prompt: "Si la phrase devient « les lettres que j'ai écrites », pourquoi l'accord apparaît-il ?",
        hint: "Le COD « que » reprend « les lettres » et se place avant.",
        expected: "Le COD est avant le verbe, donc le participe s'accorde avec « lettres », féminin pluriel : écrites.",
      },
      {
        kind: "expliquer",
        prompt: "Explique la règle avec tes mots, puis donne un exemple avec être et un exemple avec avoir.",
        hint: "Une phrase pour chaque auxiliaire.",
        expected: "Avec être : elles sont parties. Avec avoir sans COD avant : j'ai écrit des lettres. Avec avoir et COD avant : les lettres que j'ai écrites.",
      },
    ],
  },
  {
    match: (text, subject) => subject === "Dissertation" || /dissertation|problematique|problématique/.test(text),
    title: "Questionnaire de raisonnement · dissertation",
    goal: "Analyser un sujet, poser la problématique, puis justifier le plan.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi faut-il poser une problématique avant de rédiger la dissertation ?",
        hint: "Le devoir doit répondre à une question, pas seulement parler du thème.",
        expected: "La problématique transforme le sujet en question. Sans elle, on accumule des idées sans répondre vraiment au sujet.",
      },
      {
        kind: "erreur",
        prompt: "Un élève commence directement par tous ses arguments, sans introduction. Pourquoi est-ce une erreur ?",
        hint: "Le correcteur doit voir le sujet, la question et le plan.",
        expected: "Sans introduction, on ne voit ni la problématique ni le plan. Le développement arrive trop tôt et le devoir paraît désordonné.",
      },
      {
        kind: "si",
        prompt: "Si le sujet est « Le numérique aide-t-il vraiment à apprendre ? », que se passe-t-il si l'élève parle seulement des réseaux sociaux ?",
        hint: "Regarde si la réponse reste dans le sujet.",
        expected: "Le devoir sort du sujet. Il faut parler de l'apprentissage : accès au savoir, distraction possible, et méthode de travail.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec tes mots la différence entre le sujet et la problématique, puis donne un exemple.",
        hint: "Le sujet est donné. La problématique est la question que tu construis.",
        expected: "Le sujet est la phrase de départ, par exemple « L'éducation change-t-elle une vie ? ». La problématique est la question précise du devoir : l'école suffit-elle, ou faut-il aussi l'effort et le milieu ?",
      },
    ],
  },
  {
    match: (text, subject) =>
      subject === "Culture générale" || /culture generale|culture générale|citoyennete|citoyenneté|institutions de la rdc/.test(text),
    title: "Questionnaire de raisonnement · culture générale",
    goal: "Définir, situer, puis justifier avec un fait précis.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi une réponse de culture générale doit-elle distinguer le Parlement et le gouvernement ?",
        hint: "Les deux institutions n'ont pas le même rôle.",
        expected: "Le Parlement vote les lois. Le gouvernement conduit la politique de la nation. Les confondre rend la réponse fausse.",
      },
      {
        kind: "erreur",
        prompt: "Un élève écrit : « La RDC est riche, donc tout le monde vit bien. » Où est l'erreur de raisonnement ?",
        hint: "Une ressource n'est pas encore un bénéfice pour la population.",
        expected: "La richesse en ressources ne suffit pas. Il faut aussi le travail, la transformation, la formation et une répartition utile à la population.",
      },
      {
        kind: "si",
        prompt: "Si l'on parle de citoyenneté, pourquoi ne suffit-il pas de citer seulement les droits ?",
        hint: "Un citoyen a aussi des devoirs.",
        expected: "La citoyenneté relie droits et devoirs. Sans devoirs, comme respecter les lois et les autres, la vie commune devient difficile.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec tes mots ce qu'est une bonne réponse de culture générale en année terminale.",
        hint: "Définir, situer, donner un fait, conclure.",
        expected: "Une bonne réponse définit les mots, situe le sujet, donne des faits précis, puis conclut. Elle évite les phrases vagues.",
      },
    ],
  },
  {
    match: (text, subject) =>
      subject === "Anglais" || /anglais|english|to be|present simple|past simple|present continuous/.test(text),
    title: "Questionnaire de raisonnement · anglais",
    goal: "Choisir la bonne forme anglaise, puis justifier la règle en français.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi dit-on she studies et non she study au present simple ?",
        hint: "Regarde le sujet : he, she, it.",
        expected: "Avec he, she, it, le verbe prend s au present simple. She est à la 3e personne, donc she studies.",
      },
      {
        kind: "erreur",
        prompt: "Un élève écrit : She are a student. Où est l'erreur, et pourquoi ?",
        hint: "Le verbe to be change selon le sujet.",
        expected: "Avec she, on utilise is. La phrase juste est : She is a student.",
      },
      {
        kind: "si",
        prompt: "Si l'action se passe maintenant, pourquoi I read every day ne convient plus ?",
        hint: "every day indique une habitude. Now indique une action en cours.",
        expected: "I read every day est une habitude au present simple. Pour maintenant, on dit I am reading now, au present continuous.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec tes mots la différence entre present simple et past simple, puis donne un exemple anglais pour chaque temps.",
        hint: "Habitude ou fait vrai, puis action terminée.",
        expected: "Le present simple dit une habitude : I go to school every day. Le past simple dit une action finie : Yesterday I went to school.",
      },
    ],
  },
  {
    match: (text) => /independance|indépendance|1960|katanga|rdc|congo/.test(text),
    title: "Questionnaire de raisonnement · histoire",
    goal: "Situer un fait, puis expliquer une conséquence.",
    questions: [
      {
        kind: "pourquoi",
        prompt: "Pourquoi le 30 juin 1960 est-il une date centrale dans l'histoire de la RDC ?",
        hint: "Relie la date à la fin de la colonisation.",
        expected: "Le 30 juin 1960 marque l'indépendance de la RDC et la fin de la colonisation belge.",
      },
      {
        kind: "erreur",
        prompt: "Un élève dit que l'indépendance a eu lieu en 1997. Pourquoi cette date ne convient-elle pas ?",
        hint: "1997 correspond à un autre changement politique.",
        expected: "1997 n'est pas l'indépendance. L'indépendance est le 30 juin 1960.",
      },
      {
        kind: "si",
        prompt: "Si l'on étudie le Haut-Katanga, pourquoi ne suffit-il pas de citer seulement le cuivre ?",
        hint: "Relie ressources, villes et travail.",
        expected: "Le cuivre et le cobalt expliquent une partie de l'histoire, mais il faut aussi parler des villes comme Lubumbashi, du travail et des échanges.",
      },
      {
        kind: "expliquer",
        prompt: "Explique avec tes mots ce que change l'indépendance pour un pays.",
        hint: "Souveraineté, décisions, institutions.",
        expected: "L'indépendance signifie qu'un pays devient souverain : il se gouverne lui-même au lieu d'être administré par une puissance coloniale.",
      },
    ],
  },
];

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function wantsQuiz(message: string, action?: string) {
  if (action === "quiz") return true;
  const text = normalize(message);
  return /quiz|questionnaire|raisonn|fais[- ]moi reflechir|pousse[- ]moi a reflechir/.test(text);
}

function fallbackQuestions(source: RagHit | undefined, grade: string): Array<Omit<AiQuizQuestion, "id">> {
  const title = source?.title ?? "la notion du cours";
  const excerpt = source?.excerpt ?? "Reprends la règle du cours, puis donne un exemple.";
  return [
    {
      kind: "pourquoi",
      prompt: `Pourquoi la notion « ${title} » est-elle importante en ${grade} ?`,
      hint: "Dis à quoi elle sert dans un exercice ou dans la vie réelle.",
      expected: excerpt,
    },
    {
      kind: "erreur",
      prompt: `Quelle erreur fréquente un élève peut-il faire sur « ${title} » ? Explique pourquoi c'est faux.`,
      hint: "Pense à une confusion de règle, d'unité ou de vocabulaire.",
      expected: `Une erreur fréquente est d'appliquer « ${title} » sans vérifier la condition ou les unités. ${excerpt}`,
    },
    {
      kind: "si",
      prompt: `Que se passe-t-il si une donnée de « ${title} » change ? Choisis un exemple et justifie.`,
      hint: "Change une seule donnée, puis observe la conséquence.",
      expected: excerpt,
    },
    {
      kind: "expliquer",
      prompt: `Explique « ${title} » avec tes mots, puis donne un exemple.`,
      hint: "Une phrase pour la règle, une phrase pour l'exemple.",
      expected: excerpt,
    },
  ];
}

export function generateQuiz(message: string, profile: AiProfile, sources: RagHit[]): AiQuiz {
  const text = normalize(`${message} ${profile.subject ?? ""} ${sources[0]?.title ?? ""} ${sources[0]?.subject ?? ""}`);
  const bank = BANKS.find((item) => item.match(text, profile.subject));
  const questions = (bank?.questions ?? fallbackQuestions(sources[0], profile.grade)).map((question, index) => ({
    ...question,
    id: `q${index + 1}`,
  }));
  return {
    title: bank?.title ?? `Questionnaire de raisonnement · ${sources[0]?.title ?? profile.subject ?? "cours"}`,
    goal: bank?.goal ?? "Répondre en justifiant, pas seulement en donnant un résultat.",
    questions,
  };
}

export function quizCorrectionMessage(quiz: AiQuiz, answers: Record<string, string>) {
  const blocks = quiz.questions.map((question, index) => {
    const answer = answers[question.id]?.trim() || "Aucune réponse.";
    return `Q${index + 1}. ${question.prompt}\nAttendu : ${question.expected}\nMa réponse : ${answer}`;
  });
  return `Corrige ce questionnaire de raisonnement en détail.\n${quiz.title}\n\n${blocks.join("\n\n")}`;
}
