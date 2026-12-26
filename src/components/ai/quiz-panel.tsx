"use client";

import { useState } from "react";

import type { AiQuiz } from "@/lib/ai/types";

const KIND_LABEL: Record<AiQuiz["questions"][number]["kind"], string> = {
  pourquoi: "Pourquoi",
  erreur: "Trouve l'erreur",
  si: "Que se passe-t-il si",
  expliquer: "Explique",
};

export function QuizPanel({
  quiz,
  busy,
  onCorrect,
}: {
  quiz: AiQuiz;
  busy?: boolean;
  onCorrect: (answers: Record<string, string>) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hints, setHints] = useState<Record<string, boolean>>({});

  return (
    <div className="mt-3 rounded-2xl bg-[#f7f9fd] p-3">
      <p className="font-bold text-[#1d6bff]">{quiz.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#6d82a6]">{quiz.goal}</p>
      <ol className="mt-3 space-y-3">
        {quiz.questions.map((question, index) => (
          <li key={question.id} className="rounded-xl bg-white px-3 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#1d6bff]">
              Question {index + 1} · {KIND_LABEL[question.kind]}
            </p>
            <p className="mt-1 text-sm font-semibold leading-relaxed">{question.prompt}</p>
            <button
              type="button"
              onClick={() => setHints((prev) => ({ ...prev, [question.id]: !prev[question.id] }))}
              className="mt-2 text-xs font-semibold text-[#1d6bff]"
            >
              {hints[question.id] ? "Masquer l'indice" : "Voir un indice"}
            </button>
            {hints[question.id] ? <p className="mt-1 text-xs text-[#6d82a6]">{question.hint}</p> : null}
            <textarea
              value={answers[question.id] ?? ""}
              onChange={(event) => setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))}
              rows={3}
              placeholder="Écris ton raisonnement, pas seulement le résultat..."
              className="mt-2 w-full rounded-xl border border-[#d7e3f4] px-3 py-2 text-sm outline-none focus:border-[#1d6bff]"
            />
          </li>
        ))}
      </ol>
      <button
        type="button"
        disabled={busy}
        onClick={() => onCorrect(answers)}
        className="mt-3 w-full rounded-2xl bg-[#1d6bff] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
      >
        Corriger mon raisonnement
      </button>
    </div>
  );
}
