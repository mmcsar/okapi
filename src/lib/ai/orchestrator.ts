import { diagnoseStudent, diagnosisSystemBlock } from "@/lib/ai/diagnosis";
import { askFunzaModel, buildModelReply, funzaAiStatus } from "@/lib/ai/engine";
import { asksFunzaIdentity, funzaIdentityReply } from "@/lib/ai/identity";
import { withIllustration } from "@/lib/ai/image";
import { localEducate } from "@/lib/ai/local-engine";
import { searchCurriculum } from "@/lib/ai/rag";
import { buildSchoolAnalytics, formatSchoolAnalytics } from "@/lib/ai/school-analytics";
import { dialogueReplyLooksLikeLesson, holdDialogueReply, tutorNeedsDialogue } from "@/lib/ai/tutor-dialogue";
import type { AiAction, AiReply, AiRequest } from "@/lib/ai/types";

function detectSubject(message: string, fallback?: string) {
  const text = message.toLowerCase();
  if (
    text.includes("math") ||
    text.includes("equation") ||
    text.includes("équation") ||
    text.includes("fraction") ||
    text.includes("pourcent") ||
    text.includes("calcul") ||
    /\d\s*[x×*+\-/=]\s*\d/.test(text) ||
    /\d+\s*x\s*[+\-=]/.test(text)
  ) {
    return "Mathématiques";
  }
  if (
    text.includes("physique") ||
    text.includes("ohm") ||
    text.includes("tension") ||
    text.includes("resistance") ||
    text.includes("résistance") ||
    text.includes("intensité") ||
    text.includes("intensite") ||
    text.includes("volt")
  ) {
    return "Physique";
  }
  if (text.includes("chimie") || text.includes("molecule") || text.includes("molécule")) return "Chimie";
  if (text.includes("dissertation") || text.includes("dissert")) return "Dissertation";
  if (text.includes("culture générale") || text.includes("culture generale") || text.startsWith("culture")) return "Culture générale";
  if (text.includes("français") || text.includes("francais") || text.includes("dictée") || text.includes("dictee")) return "Français";
  if (text.includes("histoire")) return "Histoire";
  if (text.includes("geo") || text.includes("géographie") || text.includes("geographie") || text.includes("fleuve") || text.includes("province")) {
    return "Géographie";
  }
  if (text.includes("bio") || text.includes("cellule") || text.includes("photosynthese") || text.includes("photosynthèse")) {
    return "Biologie";
  }
  if (text.includes("exetat") || text.includes("examen d'etat") || text.includes("examen d'état")) return "Examens";
  if (
    text.includes("anglais") ||
    text.includes("english") ||
    text.includes("to be") ||
    text.includes("present simple") ||
    text.includes("présent simple") ||
    text.includes("past simple") ||
    text.includes("present continuous")
  ) {
    return "Anglais";
  }
  if (fallback?.toLowerCase().includes("math")) return "Mathématiques";
  if (fallback?.toLowerCase().includes("angl") || fallback?.toLowerCase().includes("english")) return "Anglais";
  if (fallback?.toLowerCase().includes("culture")) return "Culture générale";
  if (fallback?.toLowerCase().includes("dissert")) return "Dissertation";
  return fallback;
}

function withAudio(reply: AiReply): AiReply {
  const audioText = [
    reply.reply,
    reply.correction ? `Verdict : ${reply.correction.verdict}. Note : ${reply.correction.score}.` : "",
    ...(reply.correction?.items.map((item) => `${item.label}. Tu as écrit : ${item.student}. Attendu : ${item.expected}. ${item.why}`) ?? []),
    ...(reply.correction?.method ?? []),
    reply.formula,
    ...(reply.steps ?? []),
    reply.example ? `Exemple : ${reply.example}` : "",
    reply.illustration?.caption ?? "",
    reply.exercise?.prompt ?? "",
    reply.quiz?.title ?? "",
    reply.quiz?.goal ?? "",
    ...(reply.quiz?.questions.map((question, index) => `Question ${index + 1}. ${question.prompt}`) ?? []),
    reply.dictation ? `${reply.dictation.title}. ${reply.dictation.hint}` : "",
  ]
    .filter(Boolean)
    .join(". ");
  return { ...reply, audioText };
}

export async function runFunzaAi(request: AiRequest): Promise<AiReply> {
  if (!request.attachment && asksFunzaIdentity(request.message)) {
    return funzaIdentityReply(request.module);
  }
  const action: AiAction = request.action ?? "ask";
  const attachmentNote = request.attachment
    ? `\n\nDocument importé (${request.attachment.kind}) : ${request.attachment.name}\n${request.attachment.text}`
    : "";
  let message = `${request.message}${attachmentNote}`.trim();
  const subject = detectSubject(message, request.profile.subject);
  const profile = { ...request.profile, subject };

  let diagnosisBlock = "";
  if (request.module === "tutor" && request.accountId) {
    try {
      diagnosisBlock = diagnosisSystemBlock(await diagnoseStudent(request.accountId, profile.grade));
    } catch {
      diagnosisBlock = "";
    }
  }
  if (request.module === "analytics") {
    try {
      const stats = await buildSchoolAnalytics(profile.schoolId);
      message = `${message}\n\nIndicateurs réels de ${profile.schoolName} :\n${formatSchoolAnalytics(stats)}`;
      diagnosisBlock = `\n\nINDICATEURS RÉELS DE L'ÉCOLE :\n${formatSchoolAnalytics(stats)}\nN'invente aucun pourcentage absent de ce bloc.`;
    } catch {
      diagnosisBlock = "\n\nINDICATEURS RÉELS : indisponibles pour ce tour. N'invente aucun chiffre.";
    }
  }

  const sources = searchCurriculum(`${message} ${subject ?? ""} ${profile.grade}`, {
    subject,
    grade: profile.grade,
    schoolId: profile.schoolId,
  });

  const dialoguePhase = tutorNeedsDialogue({ module: request.module, action, history: request.history });
  const local = localEducate({
    module: request.module,
    action,
    message,
    profile,
    sources,
    attachment: request.attachment,
    history: request.history,
    dialoguePhase,
  });

  const enriched: AiRequest = { ...request, message, profile, action, diagnosisBlock, dialoguePhase };
  const model = await askFunzaModel(enriched, sources);
  const finish = async (reply: AiReply) => {
    if (dialoguePhase) {
      const held = holdDialogueReply(reply);
      const safe = dialogueReplyLooksLikeLesson(held.reply) ? holdDialogueReply({ ...held, reply: local.reply }) : held;
      return withAudio(safe);
    }
    return withAudio(await withIllustration(reply, enriched, sources));
  };
  if (model) return finish(buildModelReply(enriched, sources, model, local));

  if (funzaAiStatus().configured) {
    return finish({
      ...local,
      disclaimer: [local.disclaimer, "Le modèle distant n'a pas répondu. FUNZA local a pris le relais."]
        .filter(Boolean)
        .join(" "),
    });
  }

  return finish(local);
}
