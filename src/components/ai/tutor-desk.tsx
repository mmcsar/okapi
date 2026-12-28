"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import { CameraCapture } from "@/components/ai/camera-capture";
import { ConversationList } from "@/components/ai/conversation-list";
import { DictationPanel } from "@/components/ai/dictation-panel";
import { QuizPanel } from "@/components/ai/quiz-panel";
import { AccountAvatar } from "@/components/ai/account-avatar";
import { accountProfile, firstNameOf, useFunzaAccount } from "@/lib/ai/account";
import { askFunzaAi, importFunzaFile } from "@/lib/ai/client";
import type { FunzaChatItem, FunzaConversationSummary } from "@/lib/ai/conversation-types";
import {
  createConversation,
  deleteConversation,
  fetchConversation,
  fetchConversations,
  saveConversation,
} from "@/lib/ai/conversations-client";
import { dictationCorrectionMessage } from "@/lib/ai/dictation";
import { fetchProgress, recordProgressEvent, type FunzaProgressView } from "@/lib/ai/progress-client";
import { quizCorrectionMessage } from "@/lib/ai/quiz";
import { getSpeechRecognitionCtor, prepareExplanationAudio, preloadFrenchVoices, speakExplanation, stopExplanationAudio, type FunzaSpeechRecognition } from "@/lib/ai/speech";
import type { AiAction, AiAttachment, AiDictation, AiQuiz, AiReply } from "@/lib/ai/types";

const SUBJECTS = [
  { id: "Maths", icon: "🔢" },
  { id: "Physique", icon: "⚛️" },
  { id: "Chimie", icon: "🧪" },
  { id: "Français", icon: "📘" },
  { id: "Histoire", icon: "🌍" },
];

type DiagnosisView = {
  summary: string;
  nextSubject: string | null;
  nextTopic: string | null;
  weakSubjects: string[];
};

const COURSE_SUBJECTS = [
  { id: "Maths", label: "Maths" },
  { id: "Physique", label: "Physique" },
  { id: "Chimie", label: "Chimie" },
  { id: "Français", label: "Français" },
  { id: "Histoire", label: "Histoire" },
  { id: "Géographie", label: "Géographie" },
  { id: "Biologie", label: "Biologie" },
  { id: "Anglais", label: "Anglais" },
  { id: "Culture générale", label: "Culture générale" },
  { id: "Dissertation", label: "Dissertation" },
];

type ChatItem = FunzaChatItem;

function welcomeFor(firstName: string): ChatItem {
  return {
    id: "welcome",
    mine: false,
    text: `Bonjour ${firstName} ! Dis-moi ce que tu veux comprendre. On en parle d'abord, ensuite je t'explique.`,
    time: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
  };
}

function historyFromThread(items: ChatItem[]) {
  const useful = items.filter((item) => item.id !== "welcome");
  const previous = useful.at(-1)?.mine ? useful.slice(0, -1) : useful;
  return previous.slice(-16).map((item) => ({
    role: (item.mine ? "user" : "assistant") as "user" | "assistant",
    content: item.mine
      ? item.text
      : [item.text, item.reply?.formula, item.reply?.example, ...(item.reply?.steps ?? [])]
          .filter(Boolean)
          .join("\n"),
  }));
}

function inferTutorAction(message: string, fallback: AiAction): AiAction {
  if (fallback !== "ask") return fallback;
  const text = message.toLowerCase().replace(/\bpar exemples?\b/g, " ");
  if (/\bexemples?\b/.test(text) || /\bexamples?\b/.test(text)) return "example";
  if (/\bexercices?\b/.test(text)) return "exercise";
  if (/\b(quiz|questionnaire)\b/.test(text)) return "quiz";
  if (/plus simplement|pas assez clair/.test(text)) return "simpler";
  return fallback;
}

function FunzaTypingDots({ className = "bg-current" }: { className?: string }) {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${className} [animation-delay:-0.32s]`} />
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${className} [animation-delay:-0.16s]`} />
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${className}`} />
    </span>
  );
}

export function TutorDesk() {
  const { account } = useFunzaAccount();
  const firstName = account ? firstNameOf(account.fullName) : "";
  const [subject, setSubject] = useState("Maths");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [items, setItems] = useState<ChatItem[]>([]);
  const [attachment, setAttachment] = useState<AiAttachment | null>(null);
  const [importing, setImporting] = useState(false);
  const [speakingId, setSpeakingId] = useState("");
  const [mode, setMode] = useState<"ask" | "correct">("ask");
  const [progress, setProgress] = useState<FunzaProgressView | null>(null);
  const [diagnosis, setDiagnosis] = useState<DiagnosisView | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<FunzaSpeechRecognition | null>(null);
  const sendRef = useRef<(message: string, action?: AiAction) => Promise<void>>(async () => undefined);
  const [listening, setListening] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [view, setView] = useState<"list" | "chat">("list");
  const [conversations, setConversations] = useState<FunzaConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const alreadyTalking = items.some((item) => !item.mine && item.id !== "welcome");

  async function refreshConversations() {
    const next = await fetchConversations();
    setConversations(next);
    setLoadingConversations(false);
    return next;
  }

  useEffect(() => {
    preloadFrenchVoices();
    void fetchProgress().then(setProgress);
    void fetch("/api/ai/diagnosis", { credentials: "include" })
      .then(async (response) => {
        const data = (await response.json()) as { diagnosis?: DiagnosisView };
        if (response.ok && data.diagnosis) setDiagnosis(data.diagnosis);
      })
      .catch(() => undefined);
    const conversationsTimer = window.setTimeout(() => {
      void (async () => {
      await refreshConversations();
    })();
    }, 0);
    return () => {
      window.clearTimeout(conversationsTimer);
      stopExplanationAudio();
      recognitionRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, busy]);

  async function persistConversation(nextItems: ChatItem[], nextSubject = subject) {
    const useful = nextItems.filter((item) => item.id !== "welcome");
    if (!useful.length) return;
    try {
      const saved = conversationId
        ? await saveConversation(conversationId, { subject: nextSubject, messages: useful })
        : await createConversation({ subject: nextSubject, messages: useful });
      setConversationId(saved.id);
      await refreshConversations();
    } catch {
      setError("La conversation n'a pas pu être enregistrée.");
    }
  }

  async function openConversation(id: string) {
    setError("");
    const conversation = await fetchConversation(id);
    if (!conversation) {
      setError("Cette conversation n'est plus disponible.");
      await refreshConversations();
      return;
    }
    setConversationId(conversation.id);
    setSubject(conversation.subject || "Maths");
    setItems(conversation.messages);
    conversation.messages.forEach((item) => {
      if (item.reply) void prepareExplanationAudio(item.reply).catch(() => undefined);
    });
    setView("chat");
    setMode("ask");
    setText("");
    setAttachment(null);
  }

  async function removeConversation(id: string) {
    setError("");
    try {
      await deleteConversation(id);
      if (conversationId === id) {
        setView("list");
        setConversationId("");
        setItems([]);
      }
      await refreshConversations();
    } catch {
      setError("La conversation n'a pas pu être supprimée.");
    }
  }

  function startNewConversation() {
    stopExplanationAudio();
    setSpeakingId("");
    setConversationId("");
    setItems(firstName ? [welcomeFor(firstName)] : []);
    setView("chat");
    setMode("ask");
    setText("");
    setAttachment(null);
    setError("");
    setFeedback("");
  }

  async function backToConversations() {
    stopExplanationAudio();
    setSpeakingId("");
    setView("list");
    setConversationId("");
    setItems([]);
    setAttachment(null);
    setText("");
    setError("");
    await refreshConversations();
  }

  async function send(message: string, action: AiAction = "ask", file?: AiAttachment | null, visibleOverride?: string) {
    const trimmed = message.trim();
    const currentFile = file ?? attachment;
    if ((!trimmed && !currentFile) || busy || !account) return;
    const time = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const visible = visibleOverride
      ? visibleOverride
      : currentFile
        ? `${trimmed || "Voici un document. Aide-moi à comprendre la consigne."} · ${currentFile.name}`
        : trimmed;
    const resolvedAction = inferTutorAction(trimmed, action);
    const currentSubject = resolvedAction === "dictate" ? "Français" : subject;
    setBusy(true);
    setError("");
    const userItem: ChatItem = { id: `${Date.now()}-u`, mine: true, text: visible, time };
    const withUser = [...items.filter((item) => item.id !== "welcome"), userItem];
    setItems(withUser);
    setText("");
    setAttachment(null);
    try {
      const reply = await askFunzaAi({
        module: "tutor",
        action: resolvedAction,
        message: `${currentSubject} · ${trimmed || "Voici un document. Aide-moi à comprendre la consigne."}`,
        profile: accountProfile(account, currentSubject),
        history: historyFromThread(withUser),
        attachment: currentFile ?? undefined,
      });
      const replyId = `${Date.now()}-a`;
      const withReply: ChatItem[] = [
        ...withUser,
        {
          id: replyId,
          mine: false,
          text: reply.reply,
          time: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
          reply,
        },
      ];
      setItems(withReply);
      await persistConversation(withReply, currentSubject);
      void prepareExplanationAudio(reply).catch(() => undefined);
      if (reply.phase !== "dialogue") {
        const nextProgress = await recordProgressEvent(
          resolvedAction === "correct"
            ? { kind: "correction", subject: currentSubject, scoreLabel: reply.correction?.score }
            : resolvedAction === "exercise"
              ? { kind: "exercise", subject: currentSubject }
              : { kind: "lesson", subject: currentSubject },
        );
        if (nextProgress) setProgress(nextProgress);
      }
      void fetch("/api/ai/diagnosis", { credentials: "include" })
        .then(async (response) => {
          const data = (await response.json()) as { diagnosis?: DiagnosisView };
          if (response.ok && data.diagnosis) setDiagnosis(data.diagnosis);
        })
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Réponse impossible.");
      await persistConversation(withUser, currentSubject);
    } finally {
      setBusy(false);
    }
  }

  async function onPickFile(file: File | undefined) {
    if (!file || importing || busy) return;
    setImporting(true);
    setError("");
    try {
      const document = await importFunzaFile(file);
      setAttachment(document);
      setImporting(false);
      const action: AiAction = mode === "correct" ? "correct" : "ask";
      await send(
        text || (action === "correct" ? "Corrige ce travail en détail." : "Voici un document. Aide-moi à comprendre la consigne."),
        action,
        document,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible.");
      setImporting(false);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  useEffect(() => {
    sendRef.current = send;
  });

  function stopListening() {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }

  function toggleListening() {
    if (busy) return;
    if (listening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError("La dictée vocale marche dans Chrome ou Edge. Tu peux aussi écrire ta question.");
      return;
    }
    stopExplanationAudio();
    setSpeakingId("");
    setError("");
    const recognition = new Ctor();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let finalText = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript ?? "";
        if (event.results[i]?.isFinal) finalText += piece;
        else interim += piece;
      }
      const shown = `${finalText} ${interim}`.trim();
      if (shown) setText(shown);
      if (finalText.trim()) {
        const spoken = finalText.trim();
        const action: AiAction = mode === "correct" ? "correct" : "ask";
        const message = mode === "correct" ? `Corrige cette réponse en détail. ${spoken}` : spoken;
        void sendRef.current(message, action);
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Autorise le micro pour parler à FUNZA.");
        return;
      }
      if (event.error === "no-speech") {
        setError("Je n'ai pas entendu. Appuie sur le micro et reparle.");
        return;
      }
      if (event.error === "audio-capture") {
        setError("Aucun micro n'est disponible. Branche un micro, puis réessaie.");
        return;
      }
      setError("Le micro n'a pas pu démarrer. Réessaie.");
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError("Le micro n'a pas pu démarrer. Réessaie.");
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    stopListening();
    const action: AiAction = mode === "correct" ? "correct" : "ask";
    const message = mode === "correct" && text.trim() ? `Corrige cette réponse en détail. ${text}` : text;
    void send(message, action);
  }

  if (!account) return null;

  return (
    <div className="grid h-full min-h-0 gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="funza-hero bg-[#d7e6f8]">
          <img src="/ai/hero-bg.png" alt="" className="funza-hero-img" />
          <div className="funza-hero-bubble absolute left-[30%] right-[3%] top-[9%] min-h-[42%] overflow-hidden rounded-[28px] px-5 py-3 text-white sm:px-6 sm:py-4">
            <span className="absolute -left-2 top-8 h-4 w-4 rotate-45 bg-[#1d6bff]" />
            <p className="relative text-[22px] font-bold leading-tight sm:text-[28px]">Bonjour {firstName} ! 👋</p>
            <p className="relative mt-1 text-base leading-snug text-white/95 sm:text-lg">Je suis ton professeur virtuel FUNZA AI.</p>
            <p className="relative text-base leading-snug text-white/95 sm:text-lg">Que veux-tu apprendre aujourd&apos;hui ?</p>
          </div>
          <div className="absolute inset-x-[28%] bottom-[6%] grid grid-cols-5 gap-2 px-2">
            {SUBJECTS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={item.id}
                onClick={() => setSubject(item.id)}
                className={`funza-subject-hit h-14 ${subject === item.id ? "funza-subject-hit--on" : ""}`}
              />
            ))}
          </div>
        </div>

        {view === "list" ? (
          <>
            <ConversationList
              conversations={conversations}
              loading={loadingConversations}
              activeId={conversationId}
              onOpen={(id) => void openConversation(id)}
              onNew={startNewConversation}
              onDelete={(id) => void removeConversation(id)}
            />
            {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
          </>
        ) : (
          <>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void backToConversations()}
            className="funza-btn rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#1d6bff] shadow-sm"
          >
            ← Mes conversations
          </button>
          <button
            type="button"
            onClick={startNewConversation}
            className="funza-btn funza-btn-primary rounded-full px-3 py-1.5 text-xs font-semibold text-white"
          >
            Nouvelle conversation
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {COURSE_SUBJECTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubject(item.id)}
              className={`funza-chip rounded-full px-3 py-1.5 text-xs font-semibold ${
                subject === item.id ? "funza-chip--on bg-[#1d6bff] text-white" : "bg-white text-[#16325c] shadow-sm"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-3">
          {items.map((item) =>
            item.mine ? (
              <div key={item.id} className="funza-msg flex items-end justify-end gap-2">
                <div className="funza-msg-mine max-w-[min(100%,22rem)] break-words rounded-[22px] rounded-br-md px-4 py-3 text-base leading-7 text-[#16325c] shadow-sm">
                  <p>{item.text}</p>
                  <p className="mt-1 text-right text-[11px] text-[#7b8eae]">{item.time} ✓</p>
                </div>
                <AccountAvatar account={account} className="h-9 w-9 rounded-full object-cover" />
              </div>
            ) : (
              <div key={item.id} className="funza-msg flex items-start gap-2">
                <img src="/ai/robot.png" alt="" className="funza-robot h-11 w-11 rounded-full object-cover object-[center_18%]" />
                <div className="funza-msg-bot max-w-[min(100%,24rem)] break-words rounded-[22px] rounded-tl-md bg-white px-4 py-3 text-base leading-7 text-[#16325c]">
                  <p>{item.text}</p>
                  {item.reply?.formula ? (
                    <p className="mx-auto mt-3 w-fit rounded-xl bg-[#eef3fb] px-6 py-2 text-center text-lg font-semibold tracking-wide">
                      {item.reply.formula}
                    </p>
                  ) : null}
                  {item.reply?.illustration ? (
                    <figure className="mt-3 overflow-hidden rounded-2xl bg-[#f4f7fd]">
                      <img src={item.reply.illustration.src} alt={item.reply.illustration.alt} className="block h-auto w-full" />
                      <figcaption className="px-3 py-2 text-xs text-[#6d82a6]">{item.reply.illustration.caption}</figcaption>
                    </figure>
                  ) : null}
                  {item.reply?.steps?.length ? (
                    <div className="mt-3">
                      <p className="font-bold">{item.reply.formula === "ax + b = 0" ? "Étapes pour la résoudre :" : "Étapes :"}</p>
                      <ol className="mt-2 space-y-1">
                        {item.reply.steps.map((step, index) => (
                          <li key={step} className="flex items-start gap-2">
                            <span className="funza-step-num mt-0.5 grid place-items-center rounded-full bg-[#1d6bff] font-bold text-white">
                              {index + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  {item.reply?.example ? (
                    <p className="mt-3 font-semibold text-[#178a4c]">✓ Exemple : {item.reply.example}</p>
                  ) : null}
                  {item.reply?.exercise ? <p className="mt-3 font-semibold">{item.reply.exercise.prompt}</p> : null}
                  {item.reply?.quiz ? (
                    <QuizPanel
                      quiz={item.reply.quiz}
                      busy={busy}
                      onCorrect={(answers) => {
                        setMode("correct");
                        void send(quizCorrectionMessage(item.reply!.quiz as AiQuiz, answers), "correct");
                      }}
                    />
                  ) : null}
                  {item.reply?.dictation ? (
                    <DictationPanel
                      dictation={item.reply.dictation}
                      busy={busy}
                      onCorrect={(copy) => {
                        setMode("correct");
                        setSubject("Français");
                        void send(
                          dictationCorrectionMessage(item.reply!.dictation as AiDictation, copy),
                          "correct",
                          null,
                          `Voici ma dictée : ${copy.trim() || "copie vide"}`,
                        );
                      }}
                    />
                  ) : null}
                  {item.reply?.correction ? (
                    <div className="mt-3 rounded-2xl bg-[#f7f9fd] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[#1d6bff]">Correction détaillée</p>
                        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-[#16325c]">{item.reply.correction.score}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold">{item.reply.correction.verdict}</p>
                      <ul className="mt-3 space-y-2">
                        {item.reply.correction.items.map((point) => (
                          <li key={`${point.label}-${point.expected}`} className="rounded-xl bg-white px-3 py-2">
                            <p className="text-xs font-bold">
                              {point.status === "ok" ? "✓" : point.status === "missing" ? "•" : "!"} {point.label}
                            </p>
                            <p className="mt-1 text-xs text-[#6d82a6]">Toi : {point.student}</p>
                            <p className="text-xs">Attendu : {point.expected}</p>
                            <p className="mt-1 text-xs leading-relaxed">{point.why}</p>
                          </li>
                        ))}
                      </ul>
                      {item.reply.correction.method.length ? (
                        <ol className="mt-3 space-y-1">
                          {item.reply.correction.method.map((step, index) => (
                            <li key={step} className="text-xs">
                              {index + 1}. {step}
                            </li>
                          ))}
                        </ol>
                      ) : null}
                    </div>
                  ) : null}
                  {item.reply?.sources?.length ? (
                    <div className="mt-3 rounded-2xl bg-[#f4f7fd] px-3 py-2">
                      <p className="text-xs font-bold text-[#16325c]">Fiches utilisées</p>
                      <ul className="mt-1 space-y-1">
                        {item.reply.sources.slice(0, 3).map((source) => (
                          <li key={source.id} className="text-xs text-[#3d5278]">
                            {source.title} · {source.subject} · {source.grade}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {item.reply?.disclaimer ? <p className="mt-3 text-xs text-[#6d82a6]">{item.reply.disclaimer}</p> : null}
                  {item.reply ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (speakingId === item.id) {
                            stopExplanationAudio();
                            setSpeakingId("");
                            return;
                          }
                          void speakExplanation(item.reply!, () => setSpeakingId("")).then((started) => {
                            if (started) setSpeakingId(item.id);
                            else setError("La voix FUNZA n'a pas pu démarrer. Réessaie.");
                          });
                        }}
                        className="mt-3 rounded-full bg-[#eef3fb] px-3 py-1 text-xs font-semibold text-[#1d6bff]"
                      >
                        {speakingId === item.id
                          ? "⏹ Arrêter l'audio"
                          : item.reply.correction
                            ? "🔊 Écouter la correction"
                            : item.reply.phase === "dialogue"
                              ? "🔊 Écouter la question"
                              : "🔊 Écouter l'explication"}
                      </button>
                      {item.reply.phase === "dialogue" ? null : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setFeedback("Merci, on continue.")} className="rounded-full bg-[#f4f7fd] px-3 py-1 text-xs font-semibold">
                          👍 Très clair
                        </button>
                        <button type="button" onClick={() => void send("Explique plus simplement", "simpler")} className="rounded-full bg-[#f4f7fd] px-3 py-1 text-xs font-semibold">
                          👎 Pas assez clair
                        </button>
                        <button type="button" onClick={() => void send("Donne-moi un exemple", "example")} className="rounded-full bg-[#f4f7fd] px-3 py-1 text-xs font-semibold text-[#1d6bff]">
                          {item.reply?.example ? "↻ Autre exemple" : "↻ Un exemple"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMode("correct");
                            setText(item.reply?.exercise?.prompt ? "" : text);
                          }}
                          className="rounded-full bg-[#eef3fb] px-3 py-1 text-xs font-semibold text-[#1d6bff]"
                        >
                          📝 Corriger ma réponse
                        </button>
                      </div>
                      )}
                      {item.reply.followUps?.length ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {item.reply.followUps.map((followUp) => (
                            <button
                              key={followUp}
                              type="button"
                              disabled={busy}
                              onClick={() => void send(followUp)}
                              className="rounded-full border border-[#1d6bff]/20 bg-white px-3 py-1 text-xs font-semibold text-[#1d6bff] disabled:opacity-60"
                            >
                              {followUp}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  <p className="mt-2 text-right text-[11px] text-[#7b8eae]">{item.time}</p>
                </div>
              </div>
            ),
          )}
          {busy ? (
            <div className="flex items-start gap-2" role="status" aria-live="polite">
              <img src="/ai/robot.png" alt="" className="h-11 w-11 rounded-full object-cover object-[center_18%] ring-2 ring-[#1d6bff]/30" />
              <div className="funza-msg-bot rounded-[22px] rounded-tl-md bg-white px-4 py-3 text-base text-[#16325c]">
                <p className="flex items-center gap-2 font-semibold">
                  FUNZA est en train de répondre
                  <FunzaTypingDots className="bg-[#1d6bff]" />
                </p>
                <p className="mt-1 text-xs text-[#6d82a6]">{alreadyTalking ? "Il prépare l'explication…" : "Il cherche à comprendre ta question…"}</p>
              </div>
            </div>
          ) : null}
          <div ref={threadEndRef} />
        </div>

        {busy ? (
          <div
            role="status"
            aria-live="polite"
            className="sticky bottom-[4.5rem] z-10 mt-3 flex items-center gap-3 rounded-2xl bg-[#1d6bff] px-4 py-3 text-white shadow-[0_12px_28px_rgba(29,107,255,0.32)]"
          >
            <img
              src="/ai/robot.png"
              alt=""
              className="h-9 w-9 animate-pulse rounded-full object-cover object-[center_18%] ring-2 ring-white/50"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">FUNZA est en train de répondre</p>
              <p className="text-xs text-white/80">{alreadyTalking ? "Patiente un instant, l'explication arrive." : "Patiente un instant, FUNZA réfléchit à ta question."}</p>
            </div>
            <FunzaTypingDots className="bg-white" />
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          {[
            ["✅ Exercices adaptés", "Propose un exercice", "exercise"],
            ["📘 Résumé de cours", "Fais-moi un résumé de cours", "ask"],
            ["🏆 Quiz de raisonnement", "Génère un questionnaire pour me faire raisonner", "quiz"],
            ["⭐ Aide personnalisée", "Aide-moi selon mon niveau", "simpler"],
            ["📝 Corriger mon travail", "Corrige mon travail en détail.", "correct"],
            ["✍️ Dictée", "Fais-moi une dictée", "dictate"],
          ].map(([label, message, action]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (action === "correct") {
                  setMode("correct");
                  return;
                }
                setMode("ask");
                if (action === "dictate") setSubject("Français");
                void send(message, action as AiAction);
              }}
              className="funza-btn funza-chip rounded-full bg-white px-3 py-2 text-xs font-semibold text-[#16325c] shadow-sm"
            >
              {label}
            </button>
          ))}
        </div>
          </>
        )}
        </div>

        {view !== "list" && attachment ? (
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-white px-4 py-2 text-sm shadow-sm">
            <p>
              Fichier prêt : <span className="font-semibold">{attachment.name}</span>
            </p>
            <button type="button" onClick={() => setAttachment(null)} className="text-xs font-semibold text-[#1d6bff]">
              Retirer
            </button>
          </div>
        ) : null}
        {view !== "list" && mode === "correct" ? (
          <p className="mt-2 text-sm font-semibold text-[#1d6bff]">Mode correction : FUNZA reprend chaque erreur, la méthode, puis lit la correction.</p>
        ) : null}
        {view !== "list" && importing ? (
          <p className="mt-2 text-sm text-[#1d6bff]">
            {mode === "correct" ? "FUNZA lit ta copie, puis prépare la correction détaillée..." : "FUNZA lit ta photo, puis cherche à comprendre la consigne..."}
          </p>
        ) : null}
        {view !== "list" && error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
        {view !== "list" && feedback ? <p className="mt-2 text-sm text-[#178a4c]">{feedback}</p> : null}
        {view !== "list" ? (
        <form onSubmit={onSubmit} className="funza-composer mt-3 flex shrink-0 items-center gap-2 rounded-full px-3 py-2">
          <button
            type="button"
            onClick={toggleListening}
            disabled={busy}
            aria-label={listening ? "Arrêter le micro" : "Parler à FUNZA"}
            aria-pressed={listening}
            className={`grid h-9 w-9 place-items-center rounded-full disabled:opacity-60 ${
              listening ? "bg-[#1d6bff] text-white" : "bg-[#eef3fb] text-[#1d6bff]"
            }`}
          >
            {listening ? "⏹" : "🎤"}
          </button>
          <textarea
            value={text}
            rows={1}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={
              busy
                ? "FUNZA est en train de répondre…"
                : listening
                  ? "Je t'écoute…"
                  : mode === "correct"
                    ? "Écris ta réponse, importe ou photographie ta copie..."
                    : "Dis-moi ce que tu veux comprendre..."
            }
            disabled={busy}
            className="max-h-32 min-h-[28px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base outline-none disabled:text-[#6d82a6]"
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => void onPickFile(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            disabled={busy || importing}
            className="grid h-9 w-9 place-items-center rounded-full text-[#8aa0c2] disabled:opacity-60"
            aria-label="Prendre une photo de ta question"
          >
            📷
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy || importing}
            className="grid h-9 w-9 place-items-center rounded-full text-[#8aa0c2] disabled:opacity-60"
            aria-label="Importer une image, un PDF ou un Word"
          >
            {importing ? "…" : "📎"}
          </button>
          <button
            type="submit"
            disabled={busy || importing}
            className="funza-send grid h-10 w-10 place-items-center rounded-full text-white disabled:opacity-80"
            aria-label={busy ? "FUNZA est en train de répondre" : "Envoyer"}
          >
            {busy ? <FunzaTypingDots className="bg-white" /> : "➤"}
          </button>
        </form>
        ) : null}
        <CameraCapture
          open={cameraOpen}
          facing="environment"
          title={mode === "correct" ? "Photographier ta copie" : "Prendre une photo de ta question"}
          captureLabel={mode === "correct" ? "Photographier la copie" : "Photographier ta question"}
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => void onPickFile(file)}
        />
      </section>

      <aside className="funza-stagger hidden min-h-0 space-y-3 overflow-y-auto lg:block lg:min-w-[300px]">
        <article className="funza-card rounded-[24px] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[#1d6bff]">Mes conversations</p>
            <button type="button" onClick={() => void backToConversations()} className="text-xs text-[#7b8eae]">
              Voir tout →
            </button>
          </div>
          {conversations.length ? (
            <ul className="mt-3 space-y-2">
              {conversations.slice(0, 4).map((conversation) => (
                <li key={conversation.id} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    onClick={() => void openConversation(conversation.id)}
                    className={`min-w-0 flex-1 rounded-2xl px-3 py-2 text-left ${
                      conversation.id === conversationId ? "bg-[#eaf1ff] ring-1 ring-[#1d6bff]/30" : "bg-[#f4f7fd]"
                    }`}
                  >
                    <p className="truncate text-sm font-semibold text-[#16325c]">{conversation.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#7b8eae]">{conversation.subject}</p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer ${conversation.title}`}
                    onClick={() => void removeConversation(conversation.id)}
                    className="shrink-0 rounded-2xl px-2 text-xs text-[#7b8eae] hover:bg-[#fdecec] hover:text-[#c24141]"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-[#7b8eae]">Aucune ancienne conversation pour le moment.</p>
          )}
          <button
            type="button"
            onClick={startNewConversation}
            className="funza-btn funza-btn-primary mt-3 flex w-full items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white"
          >
            Nouvelle conversation
          </button>
        </article>

        <article className="funza-card rounded-[24px] p-4">
          <p className="text-sm font-bold text-[#1d6bff]">Mon Progression</p>
          <div className="mt-3 flex items-center gap-4">
            <div className="relative grid h-[92px] w-[92px] place-items-center">
              <svg viewBox="0 0 36 36" className="h-[92px] w-[92px] -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e6eefc" strokeWidth="3.2" />
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  className="funza-ring"
                  stroke="#22c55e"
                  strokeWidth="3.2"
                  strokeDasharray={`${progress?.percent ?? 0} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute text-xl font-black">{progress?.percent ?? 0}%</span>
            </div>
            <div>
              <p className="text-xs text-[#7b8eae]">Niveau actuel</p>
              <p className="font-bold">{account?.grade ?? "5e Secondaire"}</p>
              <p className="mt-2 inline-flex rounded-full bg-[#e9f9ef] px-2 py-1 text-xs font-semibold text-[#178a4c]">
                {(progress?.percent ?? 0) >= 70 ? "⭐ Excellent !" : (progress?.percent ?? 0) >= 35 ? "En progrès" : "On commence"}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#f4f7fd] px-3 py-2">
              <p className="text-sm font-bold text-[#178a4c]">✓ {progress?.lessons ?? 0}</p>
              <p className="text-[11px] text-[#7b8eae]">Leçons vues</p>
            </div>
            <div className="rounded-2xl bg-[#f4f7fd] px-3 py-2">
              <p className="text-sm font-bold text-[#7c3aed]">🏆 {progress?.exercises ?? 0}</p>
              <p className="text-[11px] text-[#7b8eae]">Exercices réussis</p>
            </div>
          </div>
        </article>

        <article className="funza-card rounded-[24px] p-4">
          <p className="text-sm font-bold text-[#1d6bff]">Diagnostic</p>
          <p className="mt-2 text-sm leading-relaxed text-[#16325c]">
            {diagnosis?.nextTopic
              ? `Prochaine notion : ${diagnosis.nextTopic}${diagnosis.nextSubject ? ` · ${diagnosis.nextSubject}` : ""}.`
              : "Le diagnostic se construit dès les premières leçons."}
          </p>
          {diagnosis?.weakSubjects.length ? (
            <p className="mt-2 text-xs text-[#7b8eae]">À renforcer : {diagnosis.weakSubjects.join(", ")}.</p>
          ) : diagnosis?.summary ? (
            <p className="mt-2 text-xs text-[#7b8eae]">{diagnosis.summary}</p>
          ) : null}
        </article>

        <article className="funza-card rounded-[24px] p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#1d6bff]">Mes Matières</p>
            <span className="text-xs text-[#7b8eae]">Voir tout →</span>
          </div>
          <ul className="mt-3 space-y-3">
            {[
              ["Mathématiques", progress?.subjects.Mathématiques?.percent ?? 0, "#3b82f6", "🔢"],
              ["Physique", progress?.subjects.Physique?.percent ?? 0, "#8b5cf6", "⚛️"],
              ["Chimie", progress?.subjects.Chimie?.percent ?? 0, "#22c55e", "🧪"],
              ["Français", progress?.subjects.Français?.percent ?? 0, "#f59e0b", "📘"],
              ["Histoire", progress?.subjects.Histoire?.percent ?? 0, "#0ea5e9", "🌍"],
              ["Géographie", progress?.subjects.Géographie?.percent ?? 0, "#0369a1", "🗺️"],
              ["Biologie", progress?.subjects.Biologie?.percent ?? 0, "#15803d", "🧬"],
              ["Anglais", progress?.subjects.Anglais?.percent ?? 0, "#ef4444", "🗣️"],
              ["Culture générale", progress?.subjects["Culture générale"]?.percent ?? 0, "#14b8a6", "🧠"],
              ["Dissertation", progress?.subjects.Dissertation?.percent ?? 0, "#a855f7", "✍️"],
            ].map(([label, value, color, icon]) => (
              <li key={String(label)}>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span>{icon}</span>
                    {label}
                  </span>
                  <span className="font-bold">{value}%</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-[#eef3fb]">
                  <div className="funza-bar h-full rounded-full" style={{ width: `${value}%`, background: String(color) }} />
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="funza-card rounded-[24px] p-4">
          <p className="text-sm font-bold">🏆 Examens d&apos;État</p>
          <p className="mt-1 text-xs text-[#7b8eae]">
            {progress?.examBest === null || progress?.examBest === undefined
              ? "Prépare-toi pour le TENAFEP"
              : `Meilleur examen blanc : ${progress.examBest}%`}
          </p>
          <Link href="/ai/exam" className="funza-btn funza-btn-primary mt-3 flex items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white">
            🚀 Commencer la révision
          </Link>
        </article>

        <article className="funza-card overflow-hidden rounded-[24px] bg-[#1d6bff]">
          <img src="/ai/promo.png" alt="FUNZA AI, ensemble vers la réussite scolaire" className="block w-full" />
        </article>
      </aside>
    </div>
  );
}
