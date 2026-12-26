export type AiModule = "tutor" | "teacher" | "exam" | "analytics";

export type AiRole = "student" | "teacher" | "director" | "parent";

export type AiAction =
  | "ask"
  | "simpler"
  | "exercise"
  | "example"
  | "lesson"
  | "quiz"
  | "exam"
  | "correct"
  | "dictate"
  | "revise"
  | "insight";

export type AiProfile = {
  role: AiRole;
  name: string;
  schoolId: string;
  schoolName: string;
  grade: string;
  subject?: string;
};

export type RagHit = {
  id: string;
  title: string;
  subject: string;
  grade: string;
  excerpt: string;
  score: number;
};

export type AiExercise = {
  prompt: string;
  hint: string;
  answer: string;
};

export type AiQuizQuestion = {
  id: string;
  prompt: string;
  kind: "pourquoi" | "erreur" | "si" | "expliquer";
  hint: string;
  expected: string;
};

export type AiQuiz = {
  title: string;
  goal: string;
  questions: AiQuizQuestion[];
};

export type AiCorrectionItem = {
  label: string;
  status: "ok" | "fix" | "missing";
  student: string;
  expected: string;
  why: string;
};

export type AiCorrection = {
  verdict: string;
  score: string;
  items: AiCorrectionItem[];
  method: string[];
};

export type TeacherPack = {
  title: string;
  questions: string[];
  exercises: string[];
  rubric: string[];
  answers: string[];
  pedagogy: string[];
};

export type AiAttachment = {
  name: string;
  kind: "image" | "pdf" | "word";
  text: string;
  imageDataUrl?: string;
};

export type AiIllustration = {
  src: string;
  alt: string;
  caption: string;
  provider: "funza-local" | "google" | "openai" | "funza-image";
};

export type AiDictation = {
  title: string;
  text: string;
  phrases: string[];
  hint: string;
};

export type AiReply = {
  module: AiModule;
  reply: string;
  steps?: string[];
  formula?: string;
  example?: string;
  exercise?: AiExercise;
  quiz?: AiQuiz;
  correction?: AiCorrection;
  dictation?: AiDictation;
  pack?: TeacherPack;
  illustration?: AiIllustration;
  sources: RagHit[];
  provider: "funza-model" | "funza-local";
  followUps: string[];
  disclaimer?: string;
  audioText?: string;
  phase?: "dialogue" | "teach";
};

export type AiRequest = {
  module: AiModule;
  action?: AiAction;
  message: string;
  profile: AiProfile;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  attachment?: AiAttachment;
  accountId?: string;
  diagnosisBlock?: string;
  dialoguePhase?: boolean;
};

export function studentAskedForExample(action: AiAction | undefined, message: string) {
  if (action === "example") return true;
  const text = message.toLowerCase().replace(/\bpar exemples?\b/g, " ");
  return /\bexemples?\b/.test(text) || /\bexamples?\b/.test(text);
}

export function studentAskedForExercise(action: AiAction | undefined, message: string) {
  if (action === "exercise") return true;
  return /\bexercices?\b/i.test(message);
}

export function holdTutorExtras(reply: AiReply, action: AiAction | undefined, message: string): AiReply {
  if (reply.module !== "tutor") return reply;
  if (reply.phase === "dialogue") {
    return {
      ...reply,
      formula: undefined,
      steps: undefined,
      example: undefined,
      exercise: undefined,
      quiz: undefined,
      illustration: undefined,
    };
  }
  const keepExample = studentAskedForExample(action, message);
  const keepExercise = studentAskedForExercise(action, message);
  const keepQuiz = action === "quiz" || /\b(quiz|questionnaire)\b/i.test(message);
  let followUps = reply.followUps ?? [];
  if (!keepExample) {
    followUps = followUps.map((item) => (/autre exemple/i.test(item) ? "Donne-moi un exemple" : item));
    if (!followUps.some((item) => /exemple/i.test(item))) {
      followUps = ["Donne-moi un exemple", ...followUps];
    }
  }
  return {
    ...reply,
    reply: keepExample ? reply.reply : stripInlineExample(reply.reply),
    example: keepExample ? reply.example : undefined,
    exercise: keepExercise ? reply.exercise : undefined,
    quiz: keepQuiz ? reply.quiz : undefined,
    followUps,
  };
}

function stripInlineExample(text: string) {
  return text
    .replace(/^(?:✓\s*)?(?:exemple|example)\s*[:：].+$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
