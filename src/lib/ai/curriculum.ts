export type CurriculumChunk = {
  id: string;
  title: string;
  subject: string;
  grade: string;
  cycle: "primaire" | "secondaire" | "examen";
  tags: string[];
  content: string;
  schoolId?: string | null;
};

/** Bibliothèque pédagogique de démonstration — programmes du secondaire congolais. */
export const CURRICULUM: CurriculumChunk[] = [
  {
    id: "math-eq-1",
    title: "Équation du premier degré",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["equation", "premier", "degre", "inconnue", "algebre", "resoudre"],
    content:
      "Une équation du premier degré à une inconnue s'écrit ax + b = 0, avec a différent de 0. Pour la résoudre : isoler le terme en x, puis diviser par le coefficient a. Exemple : 2x + 4 = 0 donne 2x = -4, donc x = -2. On vérifie en remplaçant x dans l'équation de départ.",
  },
  {
    id: "math-eq-2",
    title: "Méthode de résolution pas à pas",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["equation", "etapes", "isoler", "coefficient", "verifier"],
    content:
      "Étapes recommandées en 5e secondaire : 1) ramener tous les termes en x d'un côté et les constantes de l'autre ; 2) réduire ; 3) diviser par le coefficient de x ; 4) vérifier. Si l'équation est 3x - 5 = 10, alors 3x = 15 et x = 5. L'objectif est de comprendre chaque transformation, pas seulement d'écrire le résultat.",
  },
  {
    id: "math-frac",
    title: "Fractions et opérations",
    subject: "Mathématiques",
    grade: "4e Primaire",
    cycle: "primaire",
    tags: ["fraction", "numerateur", "denominateur", "addition"],
    content:
      "Une fraction a/b représente a parts d'un tout partagé en b parts égales. Pour additionner deux fractions de même dénominateur, on additionne les numérateurs. Pour des dénominateurs différents, on cherche d'abord un dénominateur commun.",
  },
  {
    id: "phy-ohm",
    title: "Loi d'Ohm",
    subject: "Physique",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["ohm", "tension", "intensite", "resistance", "electricite"],
    content:
      "La loi d'Ohm relie tension U, résistance R et intensité I : U = R × I. U s'exprime en volts, R en ohms, I en ampères. Si R = 10 ohms et I = 0,5 A, alors U = 5 V. Toujours écrire la formule, les unités, puis la substitution numérique.",
  },
  {
    id: "chi-eau",
    title: "L'eau et les changements d'état",
    subject: "Chimie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["eau", "etat", "fusion", "vaporisation", "molecule"],
    content:
      "L'eau a pour formule H2O. Elle peut être solide, liquide ou gazeuse. La fusion est le passage du solide au liquide. La vaporisation est le passage du liquide au gaz. Ces changements sont physiques : la molécule d'eau reste H2O.",
  },
  {
    id: "fr-accord",
    title: "Accord du participe passé",
    subject: "Français",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["participe", "passe", "accord", "avoir", "etre", "grammaire"],
    content:
      "Avec l'auxiliaire être, le participe passé s'accorde avec le sujet : elles sont parties. Avec l'auxiliaire avoir, il s'accorde avec le COD si celui-ci est placé avant le verbe : les lettres que j'ai écrites. S'il n'y a pas de COD avant, pas d'accord : j'ai écrit des lettres.",
  },
  {
    id: "hist-ind",
    title: "Indépendance de la RDC",
    subject: "Histoire",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["independance", "congo", "1960", "histoire", "rdc"],
    content:
      "La République démocratique du Congo accède à l'indépendance le 30 juin 1960. Cette date marque la fin de la colonisation belge et le début d'un État souverain. En classe, on situe les acteurs, le contexte et les conséquences politiques de cette période.",
  },
  {
    id: "exam-tenaso",
    title: "Préparation TENASOSP et EXETAT",
    subject: "Examens d'État",
    grade: "Secondaire",
    cycle: "examen",
    tags: ["tenasosp", "exetat", "examen", "etat", "revision", "blanc"],
    content:
      "Les examens d'État demandent une révision régulière : relire le cours, refaire des exercices types, puis passer un examen blanc chronométré. Après la correction, l'élève note les matières faibles et reprend uniquement ces notions. FUNZA Examens suit ce cycle : s'entraîner, corriger, renforcer.",
  },
  {
    id: "exam-math-blanc",
    title: "Examen blanc de mathématiques",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "examen",
    tags: ["examen", "blanc", "equation", "probleme", "bareme"],
    content:
      "Un examen blanc de mathématiques en 5e secondaire peut porter sur les équations, les fractions et un problème contextualisé. Chaque question a un barème. La correction explique la démarche, pas seulement le résultat. L'élève doit montrer les étapes.",
  },
  {
    id: "teach-interro",
    title: "Préparer une interrogation",
    subject: "Pédagogie",
    grade: "Secondaire",
    cycle: "secondaire",
    tags: ["interrogation", "bareme", "enseignant", "evaluation", "lecon"],
    content:
      "Une interrogation utile contient un objectif clair, des questions progressives, un barème et les réponses attendues. L'enseignant valide toujours le contenu avant de le donner à la classe. Les exercices doivent correspondre au niveau réel des élèves.",
  },
  {
    id: "teach-lecon",
    title: "Fiche de préparation de leçon",
    subject: "Pédagogie",
    grade: "Secondaire",
    cycle: "secondaire",
    tags: ["lecon", "fiche", "objectif", "deroulement", "evaluation"],
    content:
      "Une fiche de leçon précise : la classe, la matière, l'objectif, le matériel, le déroulement (rappel, découverte, exercices, synthèse) et une courte évaluation. L'enseignant adapte les exemples au contexte des élèves, par exemple Lubumbashi ou le Haut-Katanga.",
  },
  {
    id: "analytics-math",
    title: "Lire une difficulté de classe",
    subject: "Pilotage",
    grade: "Direction",
    cycle: "secondaire",
    tags: ["analytics", "difficulte", "mathematiques", "classe", "indicateur"],
    content:
      "Si une part importante d'une classe est en difficulté dans une matière, la direction examine les notes, les absences et les évaluations récentes. L'IA peut signaler la tendance et suggérer un soutien, un tutorat ou une reprise de notion. Elle ne décide jamais qu'un élève échoue ni qu'un enseignant est mauvais.",
  },
  {
    id: "mwanga-projet",
    schoolId: "mk-kamp",
    title: "Projet interne Collège Mwanga",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["mwanga", "projet", "interne", "equation"],
    content:
      "Fiche interne du Collège Mwanga : les élèves de 5e secondaire reprennent les équations du premier degré chaque vendredi, avec un exemple tiré du marché Kenya.",
  },
  {
    id: "saint-joseph-projet",
    schoolId: "sj-lushi",
    title: "Projet interne École Saint Joseph",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["joseph", "projet", "interne", "equation"],
    content:
      "Fiche interne de l'École Saint Joseph : les élèves de 5e secondaire travaillent les équations à partir des mesures du laboratoire de Lubumbashi.",
  },
  {
    id: "math-pourcent",
    title: "Pourcentages et proportionnalité",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["pourcentage", "proportion", "prix", "remise", "calcul"],
    content:
      "Un pourcentage est une fraction de dénominateur 100. 15 % de 200 = 15/100 × 200 = 30. Pour une remise, on calcule d'abord le montant retiré, puis le prix final. Exemple à Lubumbashi : un cahier à 4 000 FC avec 10 % de remise coûte 3 600 FC.",
  },
  {
    id: "math-pythagore",
    title: "Théorème de Pythagore",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["pythagore", "triangle", "hypotenuse", "rectangle", "geometrie"],
    content:
      "Dans un triangle rectangle, le carré de l'hypoténuse est égal à la somme des carrés des deux autres côtés : a² + b² = c². L'hypoténuse est le côté opposé à l'angle droit. Si les côtés de l'angle droit mesurent 3 cm et 4 cm, alors c² = 9 + 16 = 25, donc c = 5 cm.",
  },
  {
    id: "math-systeme",
    title: "Systèmes de deux équations",
    subject: "Mathématiques",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["systeme", "deux", "equations", "substitution", "elimination"],
    content:
      "Un système de deux équations cherche deux inconnues, souvent x et y. Par substitution, on isole une inconnue dans une équation, puis on la remplace dans l'autre. Exemple : x + y = 10 et x - y = 2. On trouve x = 6 et y = 4. On vérifie dans les deux équations.",
  },
  {
    id: "phy-vitesse",
    title: "Vitesse, distance et temps",
    subject: "Physique",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["vitesse", "distance", "temps", "mouvement", "km"],
    content:
      "La vitesse moyenne est v = d / t. La distance d s'exprime souvent en kilomètres, le temps t en heures, la vitesse en km/h. Un taxi qui parcourt 60 km en 1 h 30 min a une vitesse de 40 km/h. Toujours convertir les minutes en heures avant le calcul.",
  },
  {
    id: "phy-circuit",
    title: "Circuits en série",
    subject: "Physique",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["circuit", "serie", "resistance", "intensite", "tension"],
    content:
      "Dans un circuit en série, l'intensité est la même partout. Les tensions s'additionnent. La résistance totale est la somme des résistances : R = R1 + R2. Si R1 = 4 Ω et R2 = 6 Ω, alors R = 10 Ω. On applique ensuite la loi d'Ohm.",
  },
  {
    id: "chi-atome",
    title: "Atome et classification",
    subject: "Chimie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["atome", "proton", "electron", "neutron", "classification"],
    content:
      "L'atome contient un noyau, avec des protons et des neutrons, et des électrons autour. Le numéro atomique Z est le nombre de protons. Un atome neutre a autant d'électrons que de protons. L'oxygène a Z = 8.",
  },
  {
    id: "chi-melange",
    title: "Mélanges et séparation",
    subject: "Chimie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["melange", "filtration", "decantation", "distillation", "corps"],
    content:
      "Un mélange contient plusieurs corps. On peut séparer un solide non dissous par filtration. La décantation sépare deux liquides ou un solide qui se dépose. La distillation sépare des liquides grâce à leurs températures d'ébullition différentes.",
  },
  {
    id: "bio-photo",
    title: "Photosynthèse",
    subject: "Chimie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["photosynthese", "plante", "lumiere", "oxygene", "feuille"],
    content:
      "La photosynthèse permet à la plante de fabriquer sa matière grâce à la lumière. Les feuilles captent le dioxyde de carbone et l'eau, puis rejettent de l'oxygène. Sans lumière, cette transformation ne se fait pas. C'est une réaction essentielle pour la vie sur Terre.",
  },
  {
    id: "fr-conjugaison",
    title: "Présent et passé composé",
    subject: "Français",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["conjugaison", "present", "passe", "compose", "verbe"],
    content:
      "Le présent décrit une action actuelle ou habituelle : je résous l'équation. Le passé composé décrit une action terminée : j'ai résolu l'équation. Il se forme avec être ou avoir au présent, plus le participe passé. On vérifie ensuite l'accord.",
  },
  {
    id: "fr-dictee",
    title: "Réussir une dictée",
    subject: "Français",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["dictee", "dictée", "orthographe", "accord", "accent", "ponctuation"],
    content:
      "Une dictée se prépare en trois écoutes : le texte entier, puis phrase par phrase, puis une dernière lecture. On écrit ce que l'on entend, puis on relit. Les fautes fréquentes portent sur les accords, les accents et les homophones comme a/à, et/est, ou/où. La ponctuation fait aussi partie de la dictée.",
  },
  {
    id: "fr-redaction",
    title: "Rédiger un paragraphe clair",
    subject: "Français",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["redaction", "paragraphe", "idee", "exemple", "conclusion"],
    content:
      "Un paragraphe clair commence par l'idée principale, donne un exemple, puis une courte conclusion. Les phrases restent simples. On évite de répéter le même mot. En 5e secondaire, on demande souvent d'expliquer une notion avec ses propres mots.",
  },
  {
    id: "hist-katanga",
    title: "Le Haut-Katanga dans l'histoire du Congo",
    subject: "Histoire",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["katanga", "lubumbashi", "cuivre", "histoire", "region"],
    content:
      "Le Haut-Katanga est une région minière majeure, connue pour le cuivre et le cobalt. Lubumbashi s'est développée autour de cette activité. En histoire, on relie les ressources, le travail, les villes et les enjeux économiques de la région.",
  },
  {
    id: "geo-relief",
    title: "Relief et ressources de la RDC",
    subject: "Géographie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["geographie", "rdc", "fleuve", "foret", "minerai"],
    content:
      "La RDC a un grand fleuve, le Congo, une vaste forêt équatoriale et d'importantes ressources minières. Le climat, le relief et les ressources expliquent l'agriculture, les villes et les échanges. Une bonne réponse de géographie situe le lieu, puis explique la conséquence.",
  },
  {
    id: "exam-methode",
    title: "Méthode pour un examen blanc",
    subject: "Examens d'État",
    grade: "5e Secondaire",
    cycle: "examen",
    tags: ["examen", "methode", "temps", "relecture", "bareme"],
    content:
      "Pendant un examen blanc, l'élève lit toute la question, note les données, écrit la formule, calcule, puis vérifie. Il garde du temps pour relire les signes, les unités et l'orthographe. Après la correction, il reprend seulement les notions ratées.",
  },
  {
    id: "en-tobe",
    title: "Le verbe to be",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "tobe", "verb", "am", "is", "are"],
    content:
      "En anglais, le verbe to be veut dire être. Au présent : I am, you are, he is, she is, it is, we are, they are. Exemple : I am a student. She is in Lubumbashi. They are ready. La négation ajoute not : I am not, she is not, they are not. Pour poser une question, on inverse : Are you ready ? Is she a teacher ?",
  },
  {
    id: "en-present",
    title: "Present simple",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "present", "simple", "habit", "does", "do"],
    content:
      "Le present simple décrit une habitude ou un fait vrai. On utilise la base du verbe : I study, you study, we study, they study. Avec he, she, it, on ajoute s : she studies, he plays. Négation : I do not study, she does not study. Question : Do you study ? Does she study ? Exemple : I go to school every day. She lives in Lubumbashi.",
  },
  {
    id: "en-continuous",
    title: "Present continuous",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "present", "continuous", "ing", "now"],
    content:
      "Le present continuous décrit une action en cours. On forme : am / is / are + verbe en -ing. I am reading. She is writing. They are listening. On l'utilise avec now, at the moment, look. Différence : I read every day (habitude, present simple). I am reading now (action en cours).",
  },
  {
    id: "en-past",
    title: "Past simple",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "past", "simple", "yesterday", "did", "ed"],
    content:
      "Le past simple décrit une action terminée. Pour les verbes réguliers, on ajoute -ed : play → played, study → studied. Verbes irréguliers à retenir : go → went, see → saw, have → had, be → was / were. Négation : I did not play. Question : Did you play ? Exemple : Yesterday I visited my aunt in Lubumbashi.",
  },
  {
    id: "en-questions",
    title: "Poser une question en anglais",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "question", "what", "where", "who", "why", "how"],
    content:
      "Une question en anglais commence souvent par un mot interrogatif : What, Where, Who, Why, When, How. Ensuite vient l'auxiliaire, puis le sujet. What is your name ? Where do you live ? Why are you late ? How old are you ? On répond avec une phrase complète : My name is Grâce. I live in Lubumbashi.",
  },
  {
    id: "en-vocab",
    title: "Vocabulaire de classe et de la vie quotidienne",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "vocabulary", "school", "classroom", "greetings"],
    content:
      "Salutations : Hello, Good morning, Good afternoon, Goodbye. En classe : book, notebook, pen, teacher, student, homework. Consignes : Listen, Repeat, Open your book, Write the answer. Vie quotidienne : family, market, school, home, friend. On apprend un mot avec une phrase : This is my notebook. I do my homework after school.",
  },
  {
    id: "en-reading",
    title: "Lire un court texte en anglais",
    subject: "Anglais",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["anglais", "english", "reading", "text", "comprehension", "paragraph"],
    content:
      "Pour lire un court texte : 1) lire le titre ; 2) repérer les personnages et le lieu ; 3) souligner les verbes ; 4) répondre avec une phrase complète. Exemple : Amina is a student in Lubumbashi. She goes to school every morning. Yesterday she visited the market with her mother. Questions : Where does Amina live ? What did she do yesterday ?",
  },
  {
    id: "cg-methode",
    title: "Répondre à une question de culture générale",
    subject: "Culture générale",
    grade: "6e Secondaire",
    cycle: "examen",
    tags: ["culture", "generale", "terminale", "exetat", "methode", "6e"],
    content:
      "En année terminale, une question de culture générale demande une réponse claire, située et justifiée. Méthode : 1) lire tous les mots du sujet ; 2) définir les termes importants ; 3) situer le lieu, la date ou l'institution ; 4) donner deux idées précises ; 5) conclure en une phrase. On évite la réponse vague. Exemple : pour parler de la RDC, on nomme le pays, puis on donne un fait vérifiable.",
  },
  {
    id: "cg-institutions",
    title: "Institutions de la RDC",
    subject: "Culture générale",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["culture", "institutions", "rdc", "constitution", "parlement", "gouvernement", "terminale"],
    content:
      "La RDC est une république. Le président de la République est le chef de l'État. Le gouvernement conduit la politique de la nation. Le Parlement vote les lois : il comprend l'Assemblée nationale et le Sénat. La Constitution est la loi fondamentale. En culture générale, on distingue le rôle de chaque institution au lieu de seulement citer son nom.",
  },
  {
    id: "cg-citoyen",
    title: "Citoyenneté, droits et devoirs",
    subject: "Culture générale",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["culture", "citoyennete", "droits", "devoirs", "vote", "terminale"],
    content:
      "Un citoyen a des droits et des devoirs. Parmi les droits : l'éducation, la liberté d'expression dans le respect de la loi, la protection de la personne. Parmi les devoirs : respecter les lois, respecter les autres, participer à la vie de la communauté, et voter quand on en a le droit. La citoyenneté se voit aussi dans l'école, le quartier et le travail.",
  },
  {
    id: "cg-eco",
    title: "Économie et ressources de la RDC",
    subject: "Culture générale",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["culture", "economie", "cuivre", "cobalt", "agriculture", "rdc", "terminale"],
    content:
      "L'économie de la RDC repose notamment sur l'agriculture, les mines et les échanges. Le cuivre et le cobalt du Haut-Katanga ont un poids important. Une bonne réponse relie la ressource, le travail, la transformation et le bénéfice pour la population. Extraire une richesse ne suffit pas : il faut aussi former, transformer et créer des emplois.",
  },
  {
    id: "cg-monde",
    title: "La RDC dans le monde",
    subject: "Culture générale",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["culture", "onu", "union", "africaine", "monde", "diplomatie", "terminale"],
    content:
      "La RDC est membre de l'Organisation des Nations unies et de l'Union africaine. Ces organisations servent à coopérer sur la paix, le développement, la santé et l'éducation. En culture générale, on explique le rôle d'une organisation, puis on donne un exemple concret lié à l'Afrique ou à la RDC.",
  },
  {
    id: "diss-methode",
    title: "Méthode de la dissertation",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "examen",
    tags: ["dissertation", "methode", "terminale", "exetat", "plan", "sujet", "6e"],
    content:
      "La dissertation de terminale suit un ordre stable : 1) analyser le sujet et définir les mots ; 2) poser une problématique, c'est-à-dire la question à laquelle le devoir répond ; 3) choisir un plan en deux ou trois parties ; 4) rédiger l'introduction, le développement et la conclusion. Chaque paragraphe porte une idée, un argument et un exemple. On n'écrit pas tout ce que l'on sait : on répond au sujet.",
  },
  {
    id: "diss-intro",
    title: "Rédiger l'introduction",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["dissertation", "introduction", "amorce", "problematique", "plan", "terminale"],
    content:
      "L'introduction a quatre temps : une amorce qui situe le thème, la reprise du sujet, la problématique, puis l'annonce du plan. L'amorce reste courte. La problématique transforme le sujet en question. L'annonce du plan dit ce que chaque partie va montrer. On n'écrit pas encore tous les arguments dans l'introduction.",
  },
  {
    id: "diss-plan",
    title: "Problématique et plan",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["dissertation", "problematique", "plan", "these", "antithese", "terminale"],
    content:
      "La problématique est la question centrale du devoir. Le plan organise la réponse. Un plan possible : I. montrer une première idée ; II. montrer une limite ou un autre aspect ; III. proposer un dépassement ou une position nuancée. Chaque partie doit répondre à la problématique. Un plan hors sujet fait perdre des points, même si les phrases sont correctes.",
  },
  {
    id: "diss-dev",
    title: "Développement argumenté",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["dissertation", "argument", "exemple", "paragraphe", "transition", "terminale"],
    content:
      "Dans le développement, chaque partie contient des paragraphes. Un paragraphe utile suit : idée, argument, exemple, courte conclusion. L'exemple peut venir de l'école, de la société congolaise, de l'histoire ou de la vie quotidienne, à condition d'être relié au sujet. Une transition rappelle l'idée précédente et annonce la suivante.",
  },
  {
    id: "diss-concl",
    title: "Rédiger la conclusion",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "secondaire",
    tags: ["dissertation", "conclusion", "bilan", "ouverture", "terminale"],
    content:
      "La conclusion fait le bilan de la réponse, sans ajouter un nouvel argument principal. Elle rappelle la problématique, résume le chemin suivi, puis ouvre vers une question proche. Elle reste plus courte que le développement. On évite de répéter mot pour mot l'introduction.",
  },
  {
    id: "diss-sujets",
    title: "Sujets types de terminale",
    subject: "Dissertation",
    grade: "6e Secondaire",
    cycle: "examen",
    tags: ["dissertation", "sujet", "education", "jeunesse", "numerique", "travail", "terminale"],
    content:
      "Sujets fréquents en terminale : l'éducation change-t-elle une vie ? La jeunesse a-t-elle un rôle dans le développement du pays ? Le numérique aide-t-il vraiment à apprendre ? Le travail est-il seulement un moyen de gagner de l'argent ? Pour chaque sujet, on définit les mots, on pose la problématique, puis on cherche des arguments pour et des limites, avec des exemples de la RDC.",
  },
  {
    id: "geo-rdc",
    title: "La RDC : fleuve, provinces et climat",
    subject: "Géographie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["geographie", "rdc", "congo", "fleuve", "province", "climat", "kinshasa"],
    content:
      "La République démocratique du Congo est traversée par le fleuve Congo. Kinshasa est la capitale. Le pays a un climat chaud, avec une grande forêt au centre et des savanes au sud. En géographie, on situe d'abord le pays, puis un élément physique, puis une activité humaine liée à cet élément, par exemple la pêche ou le transport fluvial.",
  },
  {
    id: "geo-katanga",
    title: "Haut-Katanga et ressources",
    subject: "Géographie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["geographie", "katanga", "lubumbashi", "cuivre", "cobalt", "mine"],
    content:
      "Le Haut-Katanga est une province minière du sud-est de la RDC. Lubumbashi en est la grande ville. Le cuivre et le cobalt y occupent une place importante. Une bonne réponse de géographie nomme le lieu, la ressource, puis l'effet sur le travail et les transports.",
  },
  {
    id: "bio-cellule",
    title: "La cellule, unité du vivant",
    subject: "Biologie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["biologie", "cellule", "noyau", "membrane", "vivant"],
    content:
      "La cellule est l'unité de base du vivant. On y trouve au moins une membrane et un cytoplasme. Chez les animaux et les plantes, le noyau contient l'information génétique. En 5e secondaire, on nomme la structure, on dit son rôle, puis on donne un exemple de cellule.",
  },
  {
    id: "bio-photo",
    title: "Photosynthèse",
    subject: "Biologie",
    grade: "5e Secondaire",
    cycle: "secondaire",
    tags: ["biologie", "photosynthese", "plante", "chlorophylle", "oxygene"],
    content:
      "La photosynthèse permet aux plantes vertes de fabriquer de la matière organique grâce à la lumière. La chlorophylle capte cette lumière. La plante utilise l'eau et le dioxyde de carbone, puis rejette de l'oxygène. On écrit d'abord les éléments nécessaires, puis le rôle de la feuille.",
  },
  {
    id: "math-frac-diff",
    title: "Addition de fractions de dénominateurs différents",
    subject: "Mathématiques",
    grade: "4e Primaire",
    cycle: "primaire",
    tags: ["fraction", "denominateur", "commun", "addition", "primaire"],
    content:
      "Pour additionner 1/2 et 1/3, on cherche un dénominateur commun : 6. Alors 1/2 = 3/6 et 1/3 = 2/6, donc 3/6 + 2/6 = 5/6. On n'additionne jamais les dénominateurs entre eux.",
  },
];
