"use client";

import { useMemo, useState } from "react";

import { QuizPanel } from "@/components/ai/quiz-panel";
import { accountProfile, useFunzaAccount } from "@/lib/ai/account";
import { askFunzaAi } from "@/lib/ai/client";
import { recordProgressEvent } from "@/lib/ai/progress-client";
import { quizCorrectionMessage } from "@/lib/ai/quiz";
import { speakExplanation, stopExplanationAudio } from "@/lib/ai/speech";
import type { AiQuiz, AiReply } from "@/lib/ai/types";

const QUESTIONS = [
  {
    id: "q1",
    prompt: "Résous 2x + 4 = 0.",
    choices: ["x = 2", "x = -2", "x = 4", "x = -4"],
    answer: "x = -2",
    explain: "On isole 2x en soustrayant 4 des deux côtés : 2x = -4. On divise ensuite par 2 : x = -2. Vérification : 2 × (-2) + 4 = 0.",
    method: ["Écrire 2x + 4 = 0.", "Soustraire 4 : 2x = -4.", "Diviser par 2 : x = -2.", "Vérifier : 2 × (-2) + 4 = 0."],
  },
  {
    id: "q2",
    prompt: "Dans U = R × I, si R = 10 Ω et I = 0,5 A, que vaut U ?",
    choices: ["5 V", "10 V", "0,5 V", "20 V"],
    answer: "5 V",
    explain: "On remplace dans la formule : U = 10 × 0,5 = 5. L'unité de la tension est le volt, donc U = 5 V.",
    method: ["Écrire U = R × I.", "Remplacer R = 10 et I = 0,5.", "Calculer 10 × 0,5 = 5.", "Ajouter l'unité : 5 V."],
  },
  {
    id: "q3",
    prompt: "Quelle est la formule chimique de l'eau ?",
    choices: ["CO2", "H2O", "O2", "NaCl"],
    answer: "H2O",
    explain: "Une molécule d'eau contient deux atomes d'hydrogène et un atome d'oxygène. On écrit H2O.",
    method: ["Compter les atomes d'hydrogène : 2.", "Compter les atomes d'oxygène : 1.", "Écrire H2O."],
  },
  {
    id: "q4",
    prompt: "Quand le participe passé s'accorde-t-il avec être ?",
    choices: ["Jamais", "Avec le sujet", "Avec le COD seulement", "Avec le verbe"],
    answer: "Avec le sujet",
    explain: "Avec l'auxiliaire être, le participe passé s'accorde en genre et en nombre avec le sujet. Exemple : elle est partie.",
    method: ["Repérer l'auxiliaire être.", "Trouver le sujet.", "Accorder le participe passé avec le sujet."],
  },
  {
    id: "q5",
    prompt: "15 % de 200, cela fait combien ?",
    choices: ["15", "20", "30", "50"],
    answer: "30",
    explain: "15 % = 15/100. On calcule 15/100 × 200 = 30.",
    method: ["Écrire 15/100.", "Multiplier par 200.", "Obtenir 30."],
  },
  {
    id: "q6",
    prompt: "Un triangle rectangle a des côtés 3 cm et 4 cm. Quelle est l'hypoténuse ?",
    choices: ["5 cm", "6 cm", "7 cm", "12 cm"],
    answer: "5 cm",
    explain: "Pythagore : 3² + 4² = 9 + 16 = 25, donc l'hypoténuse vaut 5 cm.",
    method: ["Repérer l'angle droit.", "Calculer 3² + 4².", "Prendre la racine de 25."],
  },
  {
    id: "q7",
    prompt: "Un taxi parcourt 60 km en 1 h 30 min. Quelle est sa vitesse moyenne ?",
    choices: ["30 km/h", "40 km/h", "60 km/h", "90 km/h"],
    answer: "40 km/h",
    explain: "1 h 30 min = 1,5 h. v = 60 / 1,5 = 40 km/h.",
    method: ["Convertir 1 h 30 min en 1,5 h.", "Appliquer v = d / t.", "Obtenir 40 km/h."],
  },
  {
    id: "q8",
    prompt: "Quelle date marque l'indépendance de la RDC ?",
    choices: ["30 juin 1960", "1 juillet 1962", "17 mai 1997", "24 novembre 1965"],
    answer: "30 juin 1960",
    explain: "La République démocratique du Congo accède à l'indépendance le 30 juin 1960.",
    method: ["Situer la fin de la colonisation belge.", "Retenir la date du 30 juin 1960."],
  },
  {
    id: "q9",
    prompt: "Complète : She ___ a student.",
    choices: ["am", "is", "are", "be"],
    answer: "is",
    explain: "Avec she, le verbe to be au présent est is. On dit : She is a student.",
    method: ["Repérer le sujet she.", "Choisir is pour he / she / it.", "Écrire She is a student."],
  },
  {
    id: "q10",
    prompt: "En RDC, quelle institution vote les lois ?",
    choices: ["Le Parlement", "Une entreprise minière", "Un marché", "Une école"],
    answer: "Le Parlement",
    explain: "Le Parlement vote les lois. Il comprend l'Assemblée nationale et le Sénat.",
    method: ["Distinguer les institutions.", "Retenir que le Parlement vote les lois."],
  },
  {
    id: "q11",
    prompt: "Dans une dissertation, que doit poser l'introduction après avoir présenté le sujet ?",
    choices: ["La problématique", "La conclusion", "La bibliographie", "Le brouillon"],
    answer: "La problématique",
    explain: "Après l'amorce et le sujet, l'introduction pose la problématique, puis annonce le plan.",
    method: ["Présenter le sujet.", "Poser la problématique.", "Annoncer le plan."],
  },
];

function correctionReply(question: (typeof QUESTIONS)[number], picked: string): AiReply {
  const good = picked === question.answer;
  return {
    module: "exam",
    reply: good
      ? `Bonne réponse. ${question.explain}`
      : `Ta réponse « ${picked} » n'est pas celle attendue. La bonne réponse est « ${question.answer} ». ${question.explain}`,
    correction: {
      verdict: good ? "Juste" : "À revoir",
      score: good ? "5 / 5" : "0 / 5",
      items: [
        {
          label: question.prompt,
          status: good ? "ok" : "fix",
          student: picked,
          expected: question.answer,
          why: question.explain,
        },
      ],
      method: question.method,
    },
    steps: question.method,
    sources: [],
    provider: "funza-local",
    followUps: [],
  };
}

export function ExamDesk() {
  const { account } = useFunzaAccount();
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [coach, setCoach] = useState("");
  const [reviews, setReviews] = useState<Array<{ prompt: string; picked: string; answer: string; explain: string }>>([]);
  const [speaking, setSpeaking] = useState(false);
  const [quizReply, setQuizReply] = useState<AiReply | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const question = QUESTIONS[index];
  const weak = useMemo(() => {
    const missed = reviews.filter((item) => item.picked !== item.answer).map((item) => item.prompt);
    if (!missed.length) return "Aucune matière critique";
    return missed.slice(0, 3).join(" · ");
  }, [reviews]);
  const currentCorrection = picked ? correctionReply(question, picked) : null;

  async function finish(finalScore: number, finalReviews: typeof reviews) {
    setDone(true);
    void recordProgressEvent({ kind: "exam", score: finalScore, maxScore: QUESTIONS.length, subject: "Mathématiques" });
    try {
      const reply = await askFunzaAi({
        module: "exam",
        action: "revise",
        message: `J'ai obtenu ${finalScore} / ${QUESTIONS.length} à l'examen blanc. Corrections : ${finalReviews
          .map((item) => `${item.prompt} Réponse : ${item.picked}. Attendu : ${item.answer}. ${item.explain}`)
          .join(" ")} Quelles matières renforcer ?`,
        profile: account
          ? accountProfile(account)
          : { role: "student", name: "Élève", schoolId: "", schoolName: "", grade: "5e Secondaire" },
      });
      setCoach(reply.reply);
    } catch {
      setCoach("Reprends les notions où tu as hésité, puis refais un examen blanc.");
    }
  }

  function choose(choice: string) {
    if (picked) return;
    setPicked(choice);
    const nextScore = choice === question.answer ? score + 1 : score;
    setScore(nextScore);
    setReviews((prev) => [...prev, { prompt: question.prompt, picked: choice, answer: question.answer, explain: question.explain }]);
  }

  function nextQuestion() {
    stopExplanationAudio();
    setSpeaking(false);
    if (index + 1 >= QUESTIONS.length) {
      void finish(score, reviews);
      return;
    }
    setIndex((value) => value + 1);
    setPicked(null);
  }

  function reset() {
    stopExplanationAudio();
    setStarted(false);
    setIndex(0);
    setPicked(null);
    setScore(0);
    setDone(false);
    setCoach("");
    setReviews([]);
    setSpeaking(false);
  }

  if (!started) {
    return (
      <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
        <h2 className="font-[family-name:var(--font-fraunces)] text-3xl">Examen blanc · {account?.grade ?? "5e Secondaire"}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          {QUESTIONS.length} questions, correction détaillée après chaque réponse, puis un parcours de révision. Ce n&apos;est pas un sujet officiel d&apos;État : c&apos;est un entraînement FUNZA.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => setStarted(true)} className="rounded-2xl bg-ai px-4 py-3 text-sm font-bold text-white">
            Commencer la révision
          </button>
          <button
            type="button"
            disabled={quizBusy}
            onClick={() => {
              if (!account) return;
              setQuizBusy(true);
              void askFunzaAi({
                module: "exam",
                action: "quiz",
                message: "Génère un questionnaire de mathématiques pour me faire raisonner : équations, Pythagore et pourcentages.",
                profile: accountProfile(account),
              })
                .then(setQuizReply)
                .finally(() => setQuizBusy(false));
            }}
            className="rounded-2xl bg-[#eef3fb] px-4 py-3 text-sm font-bold text-[#1d6bff] disabled:opacity-60"
          >
            {quizBusy ? "Préparation..." : "Questionnaire de raisonnement"}
          </button>
        </div>
        {quizReply?.quiz ? (
          <div className="mt-4">
            <p className="break-words text-base leading-7">{quizReply.reply}</p>
            <QuizPanel
              quiz={quizReply.quiz}
              busy={quizBusy}
              onCorrect={(answers) => {
                if (!account || !quizReply.quiz) return;
                setQuizBusy(true);
                void askFunzaAi({
                  module: "exam",
                  action: "correct",
                  message: quizCorrectionMessage(quizReply.quiz as AiQuiz, answers),
                  profile: accountProfile(account),
                })
                  .then((reply) => {
                    setQuizReply(reply);
                    void recordProgressEvent({ kind: "correction", subject: "Mathématiques", scoreLabel: reply.correction?.score });
                  })
                  .finally(() => setQuizBusy(false));
              }}
            />
          </div>
        ) : null}
        {quizReply?.correction ? (
          <div className="mt-4 rounded-2xl bg-[#f7f9fd] p-4 text-sm">
            <p className="font-bold text-[#1d6bff]">Correction détaillée · {quizReply.correction.score}</p>
            <p className="mt-1 font-semibold">{quizReply.correction.verdict}</p>
            <ul className="mt-3 space-y-2">
              {quizReply.correction.items.map((point) => (
                <li key={`${point.label}-${point.expected}`} className="rounded-xl bg-white px-3 py-2">
                  <p className="text-xs font-bold">{point.label}</p>
                  <p className="mt-1 text-xs text-[#6d82a6]">Toi : {point.student}</p>
                  <p className="text-xs">Attendu : {point.expected}</p>
                  <p className="mt-1 text-xs leading-relaxed">{point.why}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    );
  }

  if (done) {
    const sheet: AiReply = {
      module: "exam",
      reply: `Résultat ${score} sur ${QUESTIONS.length}. ${coach}`,
      correction: {
        verdict: score === QUESTIONS.length ? "Juste" : "À revoir",
        score: `${score} / ${QUESTIONS.length}`,
        items: reviews.map((item) => ({
          label: item.prompt,
          status: item.picked === item.answer ? "ok" : "fix",
          student: item.picked,
          expected: item.answer,
          why: item.explain,
        })),
        method: ["Relire chaque erreur.", "Refaire la méthode.", "Reprendre un examen blanc."],
      },
      sources: [],
      provider: "funza-local",
      followUps: [],
    };
    return (
      <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
        <p className="text-sm text-muted">Résultat</p>
        <h2 className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl">
          {score} / {QUESTIONS.length}
        </h2>
        <p className="mt-3 text-sm">Matières à renforcer : {weak}</p>
        <p className="mt-4 text-sm leading-relaxed">{coach}</p>
        <div className="mt-4 space-y-3">
          {reviews.map((item) => (
            <article key={item.prompt} className="rounded-2xl bg-[#f7f9fd] p-3 text-sm">
              <p className="font-bold">{item.prompt}</p>
              <p className="mt-1">Toi : {item.picked}</p>
              <p>Attendu : {item.answer}</p>
              <p className="mt-1 text-[#6d82a6]">{item.explain}</p>
            </article>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            if (speaking) {
              stopExplanationAudio();
              setSpeaking(false);
              return;
            }
            void speakExplanation(sheet, () => setSpeaking(false)).then((startedAudio) => setSpeaking(startedAudio));
          }}
          className="mt-4 rounded-full bg-[#eef3fb] px-3 py-1 text-xs font-semibold text-[#1d6bff]"
        >
          {speaking ? "⏹ Arrêter l'audio" : "🔊 Écouter la correction"}
        </button>
        <button type="button" onClick={reset} className="mt-5 block rounded-2xl bg-navy px-4 py-3 text-sm font-bold text-white">
          Recommencer
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <p className="text-sm text-muted">
        Question {index + 1} / {QUESTIONS.length}
      </p>
      <h2 className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl">{question.prompt}</h2>
      <div className="mt-5 grid gap-3">
        {question.choices.map((choice) => {
          const selected = picked === choice;
          const good = picked && choice === question.answer;
          const bad = selected && choice !== question.answer;
          return (
            <button
              key={choice}
              type="button"
              onClick={() => choose(choice)}
              className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold ring-1 ${
                good ? "bg-green-50 ring-green-300" : bad ? "bg-red-50 ring-red-300" : "bg-[#f4f7fb] ring-line"
              }`}
            >
              {choice}
            </button>
          );
        })}
      </div>
      {currentCorrection?.correction ? (
        <div className="mt-4 rounded-2xl bg-[#f7f9fd] p-4 text-sm">
          <p className="font-bold text-[#1d6bff]">Correction détaillée · {currentCorrection.correction.score}</p>
          <p className="mt-1 font-semibold">{currentCorrection.correction.verdict}</p>
          <p className="mt-2">Toi : {picked}</p>
          <p>Attendu : {question.answer}</p>
          <p className="mt-2 leading-relaxed">{question.explain}</p>
          <ol className="mt-3 space-y-1">
            {question.method.map((step, stepIndex) => (
              <li key={step}>
                {stepIndex + 1}. {step}
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => {
              if (speaking) {
                stopExplanationAudio();
                setSpeaking(false);
                return;
              }
              void speakExplanation(currentCorrection, () => setSpeaking(false)).then((startedAudio) => setSpeaking(startedAudio));
            }}
            className="mt-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#1d6bff]"
          >
            {speaking ? "⏹ Arrêter l'audio" : "🔊 Écouter la correction"}
          </button>
          <button type="button" onClick={nextQuestion} className="mt-4 block rounded-2xl bg-ai px-4 py-3 text-sm font-bold text-white">
            {index + 1 >= QUESTIONS.length ? "Voir le bilan" : "Question suivante"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
