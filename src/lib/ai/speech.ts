import type { AiReply } from "@/lib/ai/types";

const PREFERRED_FRENCH = ["denise", "henri", "hortense", "julie", "paul", "google français", "google francais", "thomas", "marie"];

let speakToken = 0;
let currentAudio: HTMLAudioElement | null = null;
const audioUrls = new Map<string, string>();
const audioPending = new Map<string, Promise<string>>();

function normalizeLang(lang: string) {
  return lang.toLowerCase().replace("_", "-");
}

function scoreFrenchVoice(voice: SpeechSynthesisVoice) {
  const lang = normalizeLang(voice.lang);
  const name = voice.name.toLowerCase();
  if (!lang.startsWith("fr")) return -1;

  let score = lang.startsWith("fr-fr") ? 120 : 70;
  if (voice.localService) score += 18;
  if (/(natural|neural|online|premium|enhanced)/.test(name)) score += 36;
  if (PREFERRED_FRENCH.some((item) => name.includes(item))) score += 28;
  if (/(compact|espeak|pico|robot)/.test(name)) score -= 50;
  return score;
}

export function pickClearFrenchVoice(voices = typeof window === "undefined" ? [] : window.speechSynthesis.getVoices()) {
  return voices
    .map((voice) => ({ voice, score: scoreFrenchVoice(voice) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.voice;
}

function waitForVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve([] as SpeechSynthesisVoice[]);
  const current = window.speechSynthesis.getVoices();
  if (current.length) return Promise.resolve(current);

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const finish = () => {
      window.speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener("voiceschanged", finish);
    window.setTimeout(finish, 1600);
  });
}

export function preloadFrenchVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.getVoices();
}

function speakableText(text: string) {
  return text
    .replace(/[😊👋✅📘🏆⭐🔊⏹👍👎↻➤📎🎤🔢⚛️🧪🌍✓]/g, " ")
    .replace(/×/g, " fois ")
    .replace(/⇒|=>/g, " donc ")
    .replace(/=/g, " égale ")
    .replace(/\s+/g, " ")
    .trim();
}

export function explanationAudioText(reply: AiReply) {
  return speakableText(
    reply.audioText ||
      [reply.reply, reply.formula, ...(reply.steps ?? []), reply.example, reply.exercise?.prompt].filter(Boolean).join(". "),
  );
}

function clearHtmlAudio() {
  if (!currentAudio) return;
  currentAudio.pause();
  currentAudio.src = "";
  currentAudio = null;
}

async function fetchFrenchAudioUrl(text: string, slow = false) {
  const response = await fetch("/api/ai/speak", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, slow }),
  });
  if (!response.ok) throw new Error("Voix française indisponible.");
  const blob = await response.blob();
  if (!blob.size) throw new Error("Voix française vide.");
  return URL.createObjectURL(blob);
}

export async function prepareExplanationAudio(reply: AiReply) {
  if (typeof window === "undefined") return "";
  const text = explanationAudioText(reply);
  if (!text) return "";
  const cached = audioUrls.get(text);
  if (cached) return cached;
  if (!audioPending.has(text)) {
    audioPending.set(
      text,
      fetchFrenchAudioUrl(text)
        .then((url) => {
          audioUrls.set(text, url);
          return url;
        })
        .finally(() => audioPending.delete(text)),
    );
  }
  return audioPending.get(text) ?? "";
}

function playCachedAudio(url: string, onEnd?: () => void) {
  clearHtmlAudio();
  currentAudio = new Audio(url);
  currentAudio.onended = () => onEnd?.();
  currentAudio.onerror = () => onEnd?.();
  return currentAudio.play();
}

export function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: new () => FunzaSpeechRecognition;
    webkitSpeechRecognition?: new () => FunzaSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type FunzaSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function stopExplanationAudio() {
  speakToken += 1;
  if (typeof window === "undefined") return;
  window.speechSynthesis?.cancel();
  clearHtmlAudio();
}

async function playBrowserFrenchVoice(text: string, token: number, onEnd?: () => void) {
  if (!window.speechSynthesis) return false;
  const voice = pickClearFrenchVoice(await waitForVoices());
  if (token !== speakToken) return false;

  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || "fr-FR";
  utterance.rate = 0.9;
  utterance.pitch = 1;
  utterance.volume = 1;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
  return true;
}

export async function speakExplanation(reply: AiReply, onEnd?: () => void) {
  if (typeof window === "undefined") return false;
  const text = explanationAudioText(reply);
  if (!text) return false;

  stopExplanationAudio();
  const token = speakToken;
  const cached = audioUrls.get(text);

  try {
    const url = cached || (await prepareExplanationAudio(reply));
    if (token !== speakToken || !url) return false;
    await playCachedAudio(url, onEnd);
    return true;
  } catch {
    if (token !== speakToken) return false;
    return playBrowserFrenchVoice(text, token, onEnd);
  }
}

export async function speakFrenchText(text: string, onEnd?: () => void, options?: { slow?: boolean }) {
  if (typeof window === "undefined") return false;
  const clean = speakableText(text);
  if (!clean) return false;
  const slow = Boolean(options?.slow);
  const cacheKey = `${slow ? "slow:" : ""}${clean}`;

  stopExplanationAudio();
  const token = speakToken;
  const cached = audioUrls.get(cacheKey);

  try {
    let url = cached;
    if (!url) {
      if (!audioPending.has(cacheKey)) {
        audioPending.set(
          cacheKey,
          fetchFrenchAudioUrl(clean, slow)
            .then((created) => {
              audioUrls.set(cacheKey, created);
              return created;
            })
            .finally(() => audioPending.delete(cacheKey)),
        );
      }
      url = (await audioPending.get(cacheKey)) ?? "";
    }
    if (token !== speakToken || !url) return false;
    await playCachedAudio(url, onEnd);
    return true;
  } catch {
    if (token !== speakToken) return false;
    return playBrowserFrenchVoice(clean, token, onEnd);
  }
}
