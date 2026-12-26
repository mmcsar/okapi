"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { SchoolShell } from "@/components/school-shell";
import { appDesk } from "@/lib/app-sync";
import { useSchoolGate } from "@/lib/school-session";

type Audience = "parents" | "teachers";

type Person = {
  id: string;
  name: string;
  detail: string;
};

type SentNote = {
  id: string;
  audience: Audience;
  to: string;
  text: string;
  time: string;
};

const people: Record<string, { parents: Person[]; teachers: Person[] }> = {
  "sj-lushi": {
    parents: [{ id: "mutombo", name: "Parent Mutombo", detail: "Naomie, Joël et Grâce" }],
    teachers: [
      { id: "kasongo", name: "Mme Kasongo", detail: "2e Maternelle" },
      { id: "kalala", name: "M. Kalala", detail: "4e Primaire" },
      { id: "ilunga", name: "Mme Ilunga", detail: "2e Secondaire A" },
      { id: "mwamba", name: "Mme Mwamba", detail: "2e Secondaire A" },
      { id: "kabongo", name: "M. Kabongo", detail: "2e Secondaire A" },
    ],
  },
  "mk-kamp": {
    parents: [],
    teachers: [{ id: "kalombo", name: "Mme Kalombo", detail: "3e Primaire" }],
  },
};

function nowLabel() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function readOutbox(schoolId: string): SentNote[] {
  if (typeof window === "undefined") return [];
  const saved = sessionStorage.getItem(`funza.outbox.${schoolId}`);
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved) as SentNote[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    sessionStorage.removeItem(`funza.outbox.${schoolId}`);
    return [];
  }
}

export function SchoolCompose() {
  const { school, ready } = useSchoolGate();
  const [audience, setAudience] = useState<Audience>("parents");
  const [personId, setPersonId] = useState("all");
  const [text, setText] = useState("");
  const [sentOverride, setSentOverride] = useState<SentNote[] | null>(null);
  const [storedSent, setStoredSent] = useState<SentNote[]>([]);
  const sent = sentOverride ?? storedSent;
  const noteSeqRef = useRef(0);

  useEffect(() => {
    if (!school) return;
    void Promise.resolve().then(() => setStoredSent(readOutbox(school.id)));
  }, [school]);

  const book = school ? people[school.id] ?? { parents: [], teachers: [] } : { parents: [], teachers: [] };
  const list = audience === "parents" ? book.parents : book.teachers;
  const allLabel = audience === "parents" ? "Tous les parents" : "Tous les enseignants";
  const chosen = list.find((person) => person.id === personId);
  const target = personId === "all" ? allLabel : chosen?.name ?? allLabel;
  const history = school ? appDesk(school.id).messages : [];

  function chooseAudience(next: Audience) {
    setAudience(next);
    setPersonId("all");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!school) return;
    const body = text.trim();
    if (!body || !list.length) return;
    noteSeqRef.current += 1;
    const note: SentNote = {
      id: `note-${noteSeqRef.current}`,
      audience,
      to: target,
      text: body,
      time: nowLabel(),
    };
    const next = [note, ...sent];
    setSentOverride(next);
    sessionStorage.setItem(`funza.outbox.${school.id}`, JSON.stringify(next));
    setText("");
  }

  if (!ready || !school) return null;

  return (
    <SchoolShell
      school={school}
      title="Communication"
      subtitle="Écrire aux parents ou aux enseignants de cette école. Le message reste dans cet établissement."
      active="communication"
    >
      <form onSubmit={submit} className="max-w-2xl rounded-3xl bg-white p-6 ring-1 ring-line">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Nouveau message</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => chooseAudience("parents")}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              audience === "parents" ? "bg-brand text-white" : "bg-[#f5f6f7] text-foreground"
            }`}
          >
            Parents
          </button>
          <button
            type="button"
            onClick={() => chooseAudience("teachers")}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              audience === "teachers" ? "bg-brand text-white" : "bg-[#f5f6f7] text-foreground"
            }`}
          >
            Enseignants
          </button>
        </div>

        {list.length === 0 ? (
          <p className="mt-5 text-sm text-muted">
            {audience === "parents"
              ? "Aucun parent n’est relié à l’application pour cette école."
              : "Aucun enseignant n’est affecté à cette école."}
          </p>
        ) : (
          <>
            <label className="mt-5 block text-xs font-semibold uppercase tracking-wide text-muted">
              Destinataire
            </label>
            <select
              value={list.some((person) => person.id === personId) ? personId : "all"}
              onChange={(event) => setPersonId(event.target.value)}
              className="mt-2 w-full rounded-2xl bg-[#f5f6f7] px-4 py-3 text-sm outline-none"
            >
              <option value="all">{allLabel}</option>
              {list.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} · {person.detail}
                </option>
              ))}
            </select>
            <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-muted">
              Message
            </label>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={4}
              placeholder={
                audience === "parents"
                  ? "Écrire aux parents de l’école…"
                  : "Écrire aux enseignants de l’école…"
              }
              className="mt-2 w-full resize-none rounded-2xl bg-[#f5f6f7] px-4 py-3 text-sm outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="mt-4 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              Envoyer
            </button>
          </>
        )}
      </form>

      <section className="max-w-2xl">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Messages envoyés</h2>
        {sent.length === 0 ? (
          <p className="mt-4 rounded-3xl bg-white px-6 py-8 text-sm text-muted ring-1 ring-line">
            La direction n’a pas encore écrit aujourd’hui.
          </p>
        ) : (
          <ul className="mt-4 overflow-hidden rounded-3xl bg-white ring-1 ring-line">
            {sent.map((note) => (
              <li key={note.id} className="border-t border-line px-6 py-4 first:border-t-0">
                <p className="text-sm font-semibold">
                  Direction · {note.time} · {note.audience === "parents" ? "Parents" : "Enseignants"}
                </p>
                <p className="mt-1 text-sm">{note.text}</p>
                <p className="mt-1 text-xs text-muted">À {note.to}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length ? (
        <section className="max-w-2xl">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Déjà dans l’application</h2>
          <ul className="mt-4 overflow-hidden rounded-3xl bg-white ring-1 ring-line">
            {history.map((message) => (
              <li key={message.id} className="border-t border-line px-6 py-4 first:border-t-0">
                <p className="text-sm font-semibold">
                  {message.from} · {message.time}
                </p>
                <p className="mt-1 text-sm">{message.text}</p>
                <p className="mt-1 text-xs text-muted">Au sujet de {message.about}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </SchoolShell>
  );
}
