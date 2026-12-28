import { timingSafeEqual } from "crypto";

import { ACCOUNT_SCHOOLS } from "@/lib/ai/school-catalog";
import { runFunzaAi } from "@/lib/ai/orchestrator";
import { activeAccountFromRequest, canUseModule, type FunzaAccount } from "@/lib/ai/session";
import type { AiAction, AiAttachment, AiModule, AiProfile, AiReply, AiRequest, AiRole } from "@/lib/ai/types";
import { isSimpleGreeting } from "@/lib/super-intelligence";

export const FUNZA_CHAT_MARK = "FUNZA";
export const BRIDGE_HEADER = "x-funza-bridge";

const MODULES: AiModule[] = ["tutor", "teacher", "exam", "analytics"];
const ACTIONS: AiAction[] = [
  "ask",
  "simpler",
  "exercise",
  "example",
  "lesson",
  "quiz",
  "exam",
  "correct",
  "dictate",
  "revise",
  "insight",
];
const ROLES: AiRole[] = ["student", "teacher", "director", "parent"];

export type SchoolTurn = {
  module: AiModule;
  action: AiAction;
  role: AiRole;
};

function normalizeAsk(message: string) {
  return message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function bridgeSecret() {
  const value = process.env.FUNZA_BRIDGE_SECRET?.trim() || "";
  if (value) return value;
  if (process.env.NODE_ENV === "production") return "";
  return "funza-dev-bridge";
}

export function bridgeConfigured() {
  return Boolean(bridgeSecret());
}

function secretsMatch(given: string, expected: string) {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  if (!expected || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function bridgeAuthorized(request: Request) {
  const expected = bridgeSecret();
  if (!expected) return false;
  const header = request.headers.get(BRIDGE_HEADER)?.trim() || "";
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  return secretsMatch(header, expected) || secretsMatch(bearer, expected);
}

export function schoolTurn(
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = [],
): SchoolTurn | null {
  if (isSimpleGreeting(message)) return null;
  const n = normalizeAsk(message);
  if (!n) return null;
  if (
    /\b(cree une (app|application|image|video|site)|cree un (site|logo)|genere une (app|image)|mode createur)\b/.test(
      n,
    )
  ) {
    return null;
  }
  if (
    /\b(pib|gouverneur|ministre|maire|calendrier)\b/.test(n) &&
    !/\b(funza|dictee|exetat|devoir|lecon)\b/.test(n)
  ) {
    return null;
  }

  const lastAssistant = [...history].reverse().find((item) => item.role === "assistant" && item.content.trim());
  const followUp = Boolean(lastAssistant?.content.trim().startsWith(FUNZA_CHAT_MARK) && n.length < 500);

  const dictation = /\b(dictee|dictation)\b/.test(n);
  const exetat = /\b(exetat|examen d etat|epreuve nationale|examen national)\b/.test(n);
  const teacherPrep = /\b(fiche de lecon|preparation de cours|prep enseignant|fiche enseignant)\b/.test(n);
  const analytics = /\b(pilotage scolaire|analytics ecole|tableau de bord ecole)\b/.test(n);
  const homework =
    /\b(funza|devoir|exercice scolaire|mon cours|ma lecon|en classe|humanites|eleve|professeur|enseignant|interro|interrogation)\b/.test(
      n,
    );
  const helpSchool =
    /\b(aide[- ]moi|je ne comprends|explique[- ]moi|corrige|resous|resoudre)\b/.test(n) &&
    /\b(math|equation|fraction|physique|chimie|francais|grammaire|ohm|photosynthese|dissertation|histoire|anglais|svt|biologie|geographie)\b/.test(
      n,
    );
  const schoolTopic =
    /\b(loi d ohm|theoreme|conjugaison|accord du participe|photosynthese|pythagore)\b/.test(n);

  if (!followUp && !dictation && !exetat && !teacherPrep && !analytics && !homework && !helpSchool && !schoolTopic) {
    return null;
  }

  if (analytics) return { module: "analytics", action: "insight", role: "director" };
  if (teacherPrep) return { module: "teacher", action: "lesson", role: "teacher" };
  if (exetat) return { module: "exam", action: "exam", role: "student" };
  if (dictation) return { module: "tutor", action: "dictate", role: "student" };
  if (/\b(corrige|correction|verifie mon)\b/.test(n)) return { module: "tutor", action: "correct", role: "student" };
  if (/\b(quiz|questionnaire)\b/.test(n)) return { module: "tutor", action: "quiz", role: "student" };
  if (/\b(plus simple|simplifie)\b/.test(n)) return { module: "tutor", action: "simpler", role: "student" };
  if (/\b(un exemple|donne[- ]moi un exemple)\b/.test(n)) return { module: "tutor", action: "example", role: "student" };
  if (/\b(un exercice)\b/.test(n)) return { module: "tutor", action: "exercise", role: "student" };
  return { module: "tutor", action: "ask", role: "student" };
}

function defaultSchool() {
  return ACCOUNT_SCHOOLS[0] ?? { id: "sj-lushi", name: "École Saint Joseph", city: "Lubumbashi" };
}

export function guestProfile(role: AiRole): AiProfile {
  const school = defaultSchool();
  return {
    role,
    name: "toi",
    schoolId: school.id,
    schoolName: school.name,
    grade: role === "student" ? "8e" : "6e",
  };
}

export function profileFromAccount(account: FunzaAccount, subject?: string): AiProfile {
  return {
    role: account.role,
    name: account.fullName,
    schoolId: account.schoolId,
    schoolName: account.schoolName,
    grade: account.grade,
    subject,
  };
}

export function sanitizeBridgeProfile(input: Partial<AiProfile> | undefined, fallbackRole: AiRole): AiProfile {
  const school = defaultSchool();
  const role = input?.role && ROLES.includes(input.role) ? input.role : fallbackRole;
  return {
    role,
    name: (input?.name || "toi").trim().slice(0, 80) || "toi",
    schoolId: (input?.schoolId || school.id).trim().slice(0, 80) || school.id,
    schoolName: (input?.schoolName || school.name).trim().slice(0, 120) || school.name,
    grade: (input?.grade || (role === "student" ? "8e" : "6e")).trim().slice(0, 20),
    subject: input?.subject?.trim().slice(0, 80) || undefined,
  };
}

export function sanitizeModule(value: unknown, fallback: AiModule): AiModule {
  return typeof value === "string" && MODULES.includes(value as AiModule) ? (value as AiModule) : fallback;
}

export function sanitizeAction(value: unknown, fallback: AiAction): AiAction {
  return typeof value === "string" && ACTIONS.includes(value as AiAction) ? (value as AiAction) : fallback;
}

export function formatFunzaChatReply(reply: AiReply, guest: boolean) {
  const lines = [`${FUNZA_CHAT_MARK} · ${moduleLabel(reply.module)}`, "", reply.reply.trim()];
  if (reply.phase !== "dialogue") {
    if (reply.formula) lines.push("", `Formule : ${reply.formula}`);
    if (reply.steps?.length) {
      lines.push("", "Étapes :");
      reply.steps.forEach((step, index) => lines.push(`${index + 1}. ${step}`));
    }
    if (reply.example) lines.push("", `Exemple : ${reply.example}`);
    if (reply.exercise) {
      lines.push("", `Exercice : ${reply.exercise.prompt}`);
      if (reply.exercise.hint) lines.push(`Indice : ${reply.exercise.hint}`);
    }
    if (reply.dictation) {
      lines.push("", reply.dictation.title, reply.dictation.text);
      if (reply.dictation.hint) lines.push(reply.dictation.hint);
    }
    if (reply.quiz?.questions?.length) {
      lines.push("", reply.quiz.title);
      reply.quiz.questions.forEach((question, index) => lines.push(`${index + 1}. ${question.prompt}`));
    }
    if (reply.correction) {
      lines.push("", `Correction : ${reply.correction.verdict} (${reply.correction.score})`);
    }
    if (reply.sources?.length) {
      lines.push("", "Fiches :");
      reply.sources.slice(0, 3).forEach((source) => {
        lines.push(`- ${source.title} · ${source.subject} · ${source.grade}`);
      });
    }
    if (reply.illustration) {
      lines.push("", "Une illustration de la leçon est prête dans FUNZA.");
    }
  }
  if (reply.followUps?.length && !/tu peux r[ée]pondre/i.test(reply.reply)) {
    lines.push("", "Tu peux répondre :");
    reply.followUps.slice(0, 3).forEach((item) => lines.push(`- ${item}`));
  }
  if (guest) {
    lines.push("", "Pour le suivi de tes progrès, ouvre FUNZA dans le menu Éducation.");
  }
  if (reply.disclaimer) lines.push("", reply.disclaimer);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function moduleLabel(module: AiModule) {
  if (module === "exam") return "Examen";
  if (module === "teacher") return "Enseignant";
  if (module === "analytics") return "Pilotage";
  return "Tuteur";
}

export async function runBridgedFunza(request: AiRequest) {
  return runFunzaAi(request);
}

export async function answerOkapiSchoolChat(
  httpRequest: Request,
  input: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    turn: SchoolTurn;
    image?: { mimeType: string; base64: string; name?: string };
    document?: { name: string; text: string };
  },
) {
  const account = await activeAccountFromRequest(httpRequest);
  const role = account?.role ?? input.turn.role;
  const aiModule = account && !canUseModule(account.role, input.turn.module) ? "tutor" : input.turn.module;
  const profile = account ? profileFromAccount(account) : guestProfile(role);
  const attachment = attachmentFromChat(input.image, input.document);
  const reply = await runFunzaAi({
    module: aiModule,
    action: input.turn.action,
    message: input.message,
    profile,
    history: input.history.slice(-16),
    accountId: account?.id,
    attachment,
  });
  return formatFunzaChatReply(reply, !account);
}

function attachmentFromChat(
  image?: { mimeType: string; base64: string; name?: string },
  document?: { name: string; text: string },
): AiAttachment | undefined {
  if (document?.text) {
    return {
      name: document.name || "document",
      kind: "pdf",
      text: document.text.slice(0, 12000),
    };
  }
  if (image?.base64) {
    return {
      name: image.name || "image",
      kind: "image",
      text: "Photo jointe depuis le chat Okapi.",
      imageDataUrl: `data:${image.mimeType};base64,${image.base64}`.slice(0, 2_000_000),
    };
  }
  return undefined;
}
