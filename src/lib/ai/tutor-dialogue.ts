import type { AiAction, AiReply, AiRequest } from "@/lib/ai/types";

const TEACH_NOW_ACTIONS = new Set<AiAction>(["correct", "quiz", "dictate"]);

export function tutorNeedsDialogue(request: Pick<AiRequest, "module" | "action" | "history">) {
  if (request.module !== "tutor") return false;
  if (request.action && TEACH_NOW_ACTIONS.has(request.action)) return false;
  const assistantTurns = (request.history ?? []).filter((item) => item.role === "assistant" && item.content.trim()).length;
  return assistantTurns === 0;
}

export function dialogueSystemBlock() {
  return `

TOUR DE CONVERSATION (obligatoire avant toute explication) :
Pense d'abord. Ne donne encore ni résolution, ni formule, ni étapes, ni résultat, ni leçon complète.
1. Reformule en une phrase ce que tu as compris de l'idée de l'élève.
2. Dis ce qui manque encore pour bien l'aider.
3. Pose 1 ou 2 questions précises : ce qu'il veut (comprendre, résoudre, vérifier), ce qu'il a déjà essayé, où il bloque.
4. Laisse "formula" vide, "steps" vide, "example" vide. Pas d'exercice, pas de quiz.
5. followUps : "Je veux comprendre la notion", "J'ai un exercice à résoudre", "Vérifie mon raisonnement".
L'explication vient seulement au tour suivant, quand l'idée est claire.`;
}

export const DIALOGUE_FOLLOW_UPS = [
  "Je veux comprendre la notion",
  "J'ai un exercice à résoudre",
  "Vérifie mon raisonnement",
];

export function dialogueReplyLooksLikeLesson(text: string) {
  const n = text.toLowerCase();
  return (
    text.length > 420 ||
    /\bx\s*=\s*-?\d/.test(n) ||
    /\b(étape|etape|formule|résultat vérifié|resultat verifie|on isole|donc x|voici une explication)\b/.test(n)
  );
}

export function holdDialogueReply(reply: AiReply): AiReply {
  return {
    ...reply,
    phase: "dialogue",
    formula: undefined,
    steps: undefined,
    example: undefined,
    exercise: undefined,
    quiz: undefined,
    illustration: undefined,
    followUps: DIALOGUE_FOLLOW_UPS,
  };
}
