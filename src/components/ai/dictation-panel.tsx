"use client";

import { useState } from "react";

import { speakFrenchText, stopExplanationAudio } from "@/lib/ai/speech";
import type { AiDictation } from "@/lib/ai/types";

export function DictationPanel({
  dictation,
  busy,
  onCorrect,
}: {
  dictation: AiDictation;
  busy?: boolean;
  onCorrect: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);

  async function play(content: string) {
    setSpeaking(true);
    const started = await speakFrenchText(content, () => setSpeaking(false), { slow: true });
    if (!started) setSpeaking(false);
  }

  return (
    <div className="mt-3 rounded-2xl bg-[#f7f9fd] p-3">
      <p className="font-bold text-[#1d6bff]">{dictation.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#6d82a6]">{dictation.hint}</p>
      <p className="mt-2 text-xs font-semibold text-[#16325c]">Le texte reste caché pendant l&apos;écoute, comme en classe.</p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (speaking) {
              stopExplanationAudio();
              setSpeaking(false);
              return;
            }
            void play(dictation.text);
          }}
          className="rounded-full bg-[#1d6bff] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {speaking ? "⏹ Arrêter" : "🔊 Écouter toute la dictée"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const phrase = dictation.phrases[phraseIndex] ?? dictation.phrases[0];
            if (!phrase) return;
            void play(phrase);
          }}
          className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#1d6bff] disabled:opacity-60"
        >
          Phrase {Math.min(phraseIndex + 1, dictation.phrases.length)} / {dictation.phrases.length}
        </button>
        <button
          type="button"
          disabled={busy || phraseIndex >= dictation.phrases.length - 1}
          onClick={() => setPhraseIndex((value) => Math.min(value + 1, dictation.phrases.length - 1))}
          className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#16325c] disabled:opacity-60"
        >
          Phrase suivante
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const phrase = dictation.phrases[phraseIndex] ?? dictation.text;
            void play(phrase);
          }}
          className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#16325c] disabled:opacity-60"
        >
          Relire lentement
        </button>
      </div>

      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={5}
        placeholder="Écris ici ce que tu as entendu..."
        className="mt-3 w-full rounded-2xl bg-white px-3 py-2 text-sm outline-none ring-1 ring-[#e1e8f5]"
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => onCorrect(text)}
        className="mt-3 rounded-full bg-[#178a4c] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
      >
        Corriger ma dictée
      </button>
    </div>
  );
}
