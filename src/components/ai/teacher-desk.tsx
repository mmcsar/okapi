"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import { CameraCapture } from "@/components/ai/camera-capture";
import { accountProfile, useFunzaAccount } from "@/lib/ai/account";
import { askFunzaAi, importFunzaFile } from "@/lib/ai/client";
import { speakFrenchText, stopExplanationAudio } from "@/lib/ai/speech";
import type { TeacherPrepKind, TeacherPrepSummary } from "@/lib/ai/teacher-prep-types";
import { createTeacherPrep, fetchTeacherPrep, fetchTeacherPreps, saveTeacherPrep } from "@/lib/ai/teacher-preps-client";
import type { AiAttachment, AiReply, TeacherPack } from "@/lib/ai/types";

const SUBJECTS = ["Mathématiques", "Physique", "Chimie", "Français", "Histoire", "Géographie", "Biologie", "Anglais", "Culture générale", "Dissertation"];
const GRADES = ["5e Primaire", "6e Primaire", "1e Secondaire", "2e Secondaire", "3e Secondaire", "4e Secondaire", "5e Secondaire", "6e Secondaire"];

const KINDS: Array<{ id: TeacherPrepKind; label: string; prompt: string }> = [
  {
    id: "interrogation",
    label: "Interrogation",
    prompt: "Prépare-moi une interrogation avec barème et réponses attendues.",
  },
  {
    id: "dictee",
    label: "Dictée",
    prompt: "Prépare une dictée de français pour la classe, avec le texte et le barème.",
  },
  {
    id: "lecon",
    label: "Fiche de leçon",
    prompt: "Prépare une fiche de leçon : objectif, déroulement, exercices et évaluation.",
  },
  {
    id: "quiz",
    label: "Questionnaire",
    prompt: "Génère un questionnaire pour pousser les élèves à raisonner.",
  },
  {
    id: "correction",
    label: "Corriger les copies",
    prompt: "Corrige ces copies en détail. Propose une note, l'enseignant garde la décision finale.",
  },
];

function emptyPack(title: string): TeacherPack {
  return { title, questions: [], exercises: [], rubric: [], answers: [], pedagogy: [] };
}

function linesOf(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sheetHtml(opts: {
  schoolName: string;
  teacherName: string;
  subject: string;
  grade: string;
  reply: AiReply;
  mode: "student" | "teacher";
}) {
  const pack = opts.reply.pack ?? emptyPack(opts.reply.quiz?.title || opts.reply.dictation?.title || "Préparation");
  const studentDictation = opts.mode === "student" && Boolean(opts.reply.dictation);
  const questions = studentDictation ? [] : pack.questions.length ? pack.questions : opts.reply.quiz?.questions.map((item) => item.prompt) ?? [];
  const answers = pack.answers.length ? pack.answers : opts.reply.quiz?.questions.map((item) => item.expected) ?? [];
  const list = (items: string[]) => items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const writingLines = Array.from({ length: 12 }, () => `<p style="border-bottom:1px solid #c5d2ea;height:28px;margin:0;"></p>`).join("");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(pack.title)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #16325c; padding: 28px; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p, li { font-size: 14px; line-height: 1.5; }
  h2 { font-size: 16px; margin-top: 22px; }
</style></head><body>
  <p>FUNZA AI · ${escapeHtml(opts.schoolName)}</p>
  <h1>${escapeHtml(pack.title)}</h1>
  <p>${escapeHtml(opts.subject)} · ${escapeHtml(opts.grade)} · ${opts.mode === "student" ? "Copie élève" : "Corrigé professeur"}</p>
  <p>Enseignant : ${escapeHtml(opts.teacherName)}</p>
  ${opts.mode === "teacher" && opts.reply.dictation ? `<h2>Texte de la dictée</h2><p>${escapeHtml(opts.reply.dictation.text)}</p>` : ""}
  ${studentDictation ? `<h2>Dictée</h2><p>Écoutez le professeur, puis écrivez le texte.</p>${writingLines}` : ""}
  ${questions.length ? `<h2>Questions</h2><ol>${list(questions)}</ol>` : ""}
  ${studentDictation ? "" : `<h2>Exercices</h2><ol>${list(pack.exercises)}</ol>`}
  ${opts.mode === "teacher" ? `<h2>Barème</h2><ul>${list(pack.rubric)}</ul><h2>Réponses attendues</h2><ol>${list(answers)}</ol><h2>Notes pédagogiques</h2><ul>${list(pack.pedagogy)}</ul>` : "<p>Nom : ______________________ &nbsp;&nbsp; Note : ______ / 20</p>"}
</body></html>`;
}

function sheetText(opts: { schoolName: string; subject: string; grade: string; reply: AiReply; mode: "student" | "teacher" }) {
  const pack = opts.reply.pack ?? emptyPack("Préparation");
  const studentDictation = opts.mode === "student" && Boolean(opts.reply.dictation);
  const questions = studentDictation ? [] : pack.questions.length ? pack.questions : opts.reply.quiz?.questions.map((item) => item.prompt) ?? [];
  const answers = pack.answers.length ? pack.answers : opts.reply.quiz?.questions.map((item) => item.expected) ?? [];
  const block = (title: string, items: string[]) => `${title}\n${items.map((item, index) => `${index + 1}. ${item}`).join("\n")}`;
  return [
    `FUNZA AI · ${opts.schoolName}`,
    pack.title,
    `${opts.subject} · ${opts.grade} · ${opts.mode === "student" ? "Copie élève" : "Corrigé professeur"}`,
    opts.mode === "teacher" && opts.reply.dictation ? `Texte de la dictée :\n${opts.reply.dictation.text}` : "",
    studentDictation ? "Écoutez le professeur, puis écrivez le texte." : "",
    questions.length ? block("Questions", questions) : "",
    studentDictation ? "" : block("Exercices", pack.exercises),
    opts.mode === "teacher" ? block("Barème", pack.rubric) : "Nom : ______________    Note : ____ / 20",
    opts.mode === "teacher" ? block("Réponses attendues", answers) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function TeacherDesk() {
  const { account } = useFunzaAccount();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preps, setPreps] = useState<TeacherPrepSummary[]>([]);
  const [prepId, setPrepId] = useState("");
  const [view, setView] = useState<"list" | "work">("list");
  const [subject, setSubject] = useState("Mathématiques");
  const [gradeOverride, setGradeOverride] = useState<string | null>(null);
  const grade = gradeOverride ?? (account?.grade || "5e Secondaire");
  const [kind, setKind] = useState<TeacherPrepKind>("interrogation");
  const [text, setText] = useState(KINDS[0].prompt);
  const [busy, setBusy] = useState(false);
  const [validated, setValidated] = useState(false);
  const [reply, setReply] = useState<AiReply | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    void (async () => {
      const next = await fetchTeacherPreps();
      setPreps(next);
    })();
    return () => stopExplanationAudio();
  }, []);

  if (!account) return null;

  if (account.role !== "teacher" && account.role !== "director") {
    return (
      <section className="rounded-[24px] bg-white p-5 shadow-[0_8px_20px_rgba(16,42,90,0.06)]">
        <h1 className="text-2xl font-bold">FUNZA Enseignant</h1>
        <p className="mt-2 text-sm text-[#6d82a6]">Cet espace est réservé à l&apos;enseignant. Ton travail d&apos;élève se fait dans FUNZA Tuteur.</p>
        <Link href="/ai/tutor" className="mt-4 inline-flex rounded-2xl bg-[#1d6bff] px-4 py-2.5 text-sm font-bold text-white">
          Ouvrir FUNZA Tuteur
        </Link>
      </section>
    );
  }

  const pack = reply?.pack ?? (reply ? emptyPack(reply.quiz?.title || reply.dictation?.title || "Proposition pédagogique") : null);

  function updatePack(patch: Partial<TeacherPack>) {
    if (!reply) return;
    const nextPack = { ...(reply.pack ?? emptyPack("Proposition pédagogique")), ...patch };
    setReply({ ...reply, pack: nextPack });
    setValidated(false);
  }

  async function persist(nextReply: AiReply, nextValidated = validated) {
    try {
      const saved = prepId
        ? await saveTeacherPrep(prepId, { subject, grade, kind, prompt: text, reply: nextReply, validated: nextValidated })
        : await createTeacherPrep({ subject, grade, kind, prompt: text, reply: nextReply, validated: nextValidated });
      setPrepId(saved.id);
      setPreps(await fetchTeacherPreps());
    } catch {
      setError("La préparation n'a pas pu être enregistrée.");
    }
  }

  async function generate(message: string, attachment?: AiAttachment) {
    if (!account || busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    setValidated(false);
    try {
      const action = kind === "dictee" ? "dictate" : kind === "lecon" ? "lesson" : kind === "correction" ? "correct" : "quiz";
      const next = await askFunzaAi({
        module: "teacher",
        action,
        message: `${subject} · ${grade} · ${message}`,
        profile: accountProfile({ ...account, grade }, subject),
        attachment,
      });
      const withPack = next.pack ? next : { ...next, pack: emptyPack(next.quiz?.title || next.dictation?.title || "Proposition pédagogique") };
      setReply(withPack);
      setPhraseIndex(0);
      const saved = await createTeacherPrep({ subject, grade, kind, prompt: text, reply: withPack, validated: false });
      setPrepId(saved.id);
      setPreps(await fetchTeacherPreps());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Génération impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (kind === "correction") {
      fileRef.current?.click();
      return;
    }
    if (!text.trim()) return;
    await generate(text);
  }

  async function onPickFile(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const document = await importFunzaFile(file);
      setBusy(false);
      await generate(text || "Corrige ces copies en détail.", document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible.");
      setBusy(false);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function openPrep(id: string) {
    const prep = await fetchTeacherPrep(id);
    if (!prep) {
      setError("Cette préparation n'est plus disponible.");
      return;
    }
    setPrepId(prep.id);
    setSubject(prep.subject);
    setGradeOverride(prep.grade);
    setKind(prep.kind);
    setText(prep.prompt);
    setReply(prep.reply);
    setValidated(prep.validated);
    setView("work");
    setError("");
  }

  function startNew() {
    stopExplanationAudio();
    setPrepId("");
    setReply(null);
    setValidated(false);
    setKind("interrogation");
    setText(KINDS[0].prompt);
    setView("work");
    setError("");
    setFeedback("");
  }

  async function validatePrep() {
    if (!reply) return;
    setValidated(true);
    await persist(reply, true);
    setFeedback("Contenu validé. Vous pouvez imprimer la copie élève ou le corrigé.");
  }

  function printSheet(mode: "student" | "teacher") {
    if (!reply || !account) return;
    const popup = window.open("", "_blank", "width=800,height=900");
    if (!popup) {
      setError("Autorisez la fenêtre d'impression pour sortir la copie.");
      return;
    }
    popup.document.write(sheetHtml({ schoolName: account.schoolName, teacherName: account.fullName, subject, grade, reply, mode }));
    popup.document.close();
    popup.focus();
    popup.print();
  }

  async function copySheet(mode: "student" | "teacher") {
    if (!reply || !account) return;
    const text = sheetText({ schoolName: account.schoolName, subject, grade, reply, mode });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setFeedback(mode === "student" ? "Copie élève copiée." : "Corrigé professeur copié.");
  }

  async function playDictation(content: string) {
    setSpeaking(true);
    const started = await speakFrenchText(content, () => setSpeaking(false), { slow: true });
    if (!started) setSpeaking(false);
  }

  return (
    <div className="space-y-3">
      <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_20px_rgba(16,42,90,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">FUNZA Enseignant</h1>
            <p className="mt-1 text-sm text-[#6d82a6]">
              {account.fullName} · {account.schoolName}. L&apos;assistant prépare. Vous modifiez, puis vous validez.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setView("list")} className="rounded-full bg-[#f4f7fd] px-3 py-1.5 text-xs font-semibold text-[#1d6bff]">
              Mes préparations
            </button>
            <button type="button" onClick={startNew} className="rounded-full bg-[#1d6bff] px-3 py-1.5 text-xs font-semibold text-white">
              Nouvelle préparation
            </button>
          </div>
        </div>
      </section>

      {view === "list" ? (
        <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_20px_rgba(16,42,90,0.06)]">
          <p className="text-sm font-bold text-[#1d6bff]">Préparations enregistrées</p>
          {!preps.length ? (
            <p className="mt-3 rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm">Aucune préparation pour le moment. Commencez-en une nouvelle.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {preps.map((prep) => (
                <li key={prep.id}>
                  <button type="button" onClick={() => void openPrep(prep.id)} className="w-full rounded-2xl bg-[#f4f7fd] px-4 py-3 text-left">
                    <p className="text-sm font-bold">{prep.title}</p>
                    <p className="mt-1 text-xs text-[#6d82a6]">
                      {prep.subject} · {prep.grade} · {prep.validated ? "Validée" : "À relire"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[340px_1fr]">
          <form onSubmit={(event) => void onSubmit(event)} className="rounded-[24px] bg-white p-4 shadow-[0_8px_20px_rgba(16,42,90,0.06)]">
            <p className="text-sm font-bold text-[#1d6bff]">Préparer le cours</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUBJECTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSubject(item)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${subject === item ? "bg-[#1d6bff] text-white" : "bg-[#f4f7fd] text-[#16325c]"}`}
                >
                  {item}
                </button>
              ))}
            </div>
            <label className="mt-3 block text-xs font-semibold text-[#6d82a6]">
              Classe
              <select value={grade} onChange={(event) => setGradeOverride(event.target.value)} className="mt-1 w-full rounded-2xl bg-[#f4f7fd] px-3 py-2 text-sm text-[#16325c]">
                {GRADES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setKind(item.id);
                    setText(item.prompt);
                    if (item.id === "dictee") setSubject("Français");
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${kind === item.id ? "bg-[#1d6bff] text-white" : "bg-[#f4f7fd] text-[#16325c]"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={7}
              className="mt-3 w-full rounded-2xl bg-[#f4f7fd] px-3 py-3 text-sm outline-none"
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(event) => void onPickFile(event.target.files?.[0])}
            />
            {kind === "correction" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setCameraOpen(true)} className="rounded-2xl bg-[#f4f7fd] px-4 py-2 text-sm font-semibold">
                  Photographier les copies
                </button>
                <button type="button" onClick={() => fileRef.current?.click()} className="rounded-2xl bg-[#f4f7fd] px-4 py-2 text-sm font-semibold">
                  Importer les copies
                </button>
              </div>
            ) : null}
            <button type="submit" disabled={busy} className="mt-3 w-full rounded-2xl bg-[#1d6bff] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
              {busy ? "Préparation..." : kind === "correction" ? "Corriger les copies" : "Générer la proposition"}
            </button>
            {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
            {feedback ? <p className="mt-2 text-sm text-[#178a4c]">{feedback}</p> : null}
          </form>

          <section className="rounded-[24px] bg-white p-4 shadow-[0_8px_20px_rgba(16,42,90,0.06)]">
            {!reply || !pack ? (
              <p className="text-sm text-[#6d82a6]">La proposition apparaîtra ici. Rien n&apos;est distribué sans votre validation.</p>
            ) : (
              <>
                <input
                  value={pack.title}
                  onChange={(event) => updatePack({ title: event.target.value })}
                  className="w-full bg-transparent text-2xl font-bold outline-none"
                />
                <p className="mt-2 break-words text-base leading-7 text-[#16325c]">{reply.reply}</p>
                {reply.illustration ? (
                  <figure className="mt-4 overflow-hidden rounded-2xl bg-[#f4f7fd]">
                    <img src={reply.illustration.src} alt={reply.illustration.alt} className="block h-auto w-full" />
                    <figcaption className="px-3 py-2 text-xs text-[#6d82a6]">{reply.illustration.caption}</figcaption>
                  </figure>
                ) : null}
                {reply.dictation ? (
                  <div className="mt-4 rounded-2xl bg-[#f4f7fd] p-4">
                    <h3 className="text-sm font-semibold">{reply.dictation.title}</h3>
                    <textarea
                      value={reply.dictation.text}
                      onChange={(event) => {
                        const nextText = event.target.value;
                        const phrases = nextText
                          .split(/(?<=[.!?])\s+/)
                          .map((item) => item.trim())
                          .filter(Boolean);
                        setReply({ ...reply, dictation: { ...reply.dictation!, text: nextText, phrases } });
                        setValidated(false);
                      }}
                      rows={5}
                      className="mt-2 w-full rounded-2xl bg-white px-3 py-2 text-sm outline-none"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (speaking) {
                            stopExplanationAudio();
                            setSpeaking(false);
                            return;
                          }
                          void playDictation(reply.dictation!.text);
                        }}
                        className="rounded-full bg-[#1d6bff] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {speaking ? "⏹ Arrêter" : "🔊 Dicter toute la dictée"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void playDictation(reply.dictation!.phrases[phraseIndex] ?? reply.dictation!.text)}
                        className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#1d6bff]"
                      >
                        Phrase {Math.min(phraseIndex + 1, reply.dictation.phrases.length)} / {reply.dictation.phrases.length}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhraseIndex((value) => Math.min(value + 1, reply.dictation!.phrases.length - 1))}
                        className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold"
                      >
                        Phrase suivante
                      </button>
                    </div>
                  </div>
                ) : null}
                {reply.correction ? (
                  <div className="mt-4 rounded-2xl bg-[#f4f7fd] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-[#1d6bff]">Correction proposée</p>
                      <span className="rounded-full bg-white px-2 py-1 text-xs font-bold">{reply.correction.score}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold">{reply.correction.verdict}</p>
                    <ul className="mt-3 space-y-2">
                      {reply.correction.items.map((point) => (
                        <li key={`${point.label}-${point.expected}`} className="rounded-xl bg-white px-3 py-2 text-sm">
                          <p className="font-semibold">{point.label}</p>
                          <p className="text-xs text-[#6d82a6]">Copie : {point.student}</p>
                          <p className="text-xs">Attendu : {point.expected}</p>
                          <p className="mt-1 text-xs">{point.why}</p>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-[#6d82a6]">FUNZA propose. L&apos;enseignant garde la note finale.</p>
                  </div>
                ) : null}
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {(
                    [
                      ["Questions", "questions"],
                      ["Exercices", "exercises"],
                      ["Barème", "rubric"],
                      ["Réponses attendues", "answers"],
                      ["Notes pédagogiques", "pedagogy"],
                    ] as Array<[string, keyof TeacherPack]>
                  ).map(([label, key]) => (
                    <label key={key} className="rounded-2xl bg-[#f4f7fd] p-3 text-sm">
                      <span className="font-semibold">{label}</span>
                      <textarea
                        value={(pack[key] as string[]).join("\n")}
                        onChange={(event) => updatePack({ [key]: linesOf(event.target.value) } as Partial<TeacherPack>)}
                        rows={5}
                        className="mt-2 w-full rounded-xl bg-white px-3 py-2 text-sm outline-none"
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void persist(reply, validated)} className="rounded-2xl bg-[#f4f7fd] px-4 py-2 text-sm font-semibold">
                    Enregistrer les modifications
                  </button>
                  <button type="button" onClick={() => void validatePrep()} className="rounded-2xl bg-[#071a4d] px-4 py-2 text-sm font-bold text-white">
                    {validated ? "Contenu validé par l'enseignant" : "Valider avant distribution"}
                  </button>
                  <button type="button" onClick={() => printSheet("student")} className="rounded-2xl bg-[#1d6bff] px-4 py-2 text-sm font-bold text-white">
                    Imprimer la copie élève
                  </button>
                  <button type="button" onClick={() => printSheet("teacher")} className="rounded-2xl bg-[#1d6bff] px-4 py-2 text-sm font-bold text-white">
                    Imprimer le corrigé
                  </button>
                  <button type="button" onClick={() => void copySheet("student")} className="rounded-2xl bg-[#f4f7fd] px-4 py-2 text-sm font-semibold">
                    Copier la copie élève
                  </button>
                  <button type="button" onClick={() => void copySheet("teacher")} className="rounded-2xl bg-[#f4f7fd] px-4 py-2 text-sm font-semibold">
                    Copier le corrigé
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <CameraCapture
        open={cameraOpen}
        facing="environment"
        title="Photographier les copies"
        captureLabel="Photographier les copies"
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void onPickFile(file)}
      />
    </div>
  );
}
