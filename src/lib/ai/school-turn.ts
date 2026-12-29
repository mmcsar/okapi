import type { AiAction, AiModule, AiRole } from "@/lib/ai/types";
import { isSimpleGreeting } from "@/lib/super-intelligence";

export const FUNZA_CHAT_MARK = "FUNZA";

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
