/** Browser Web Speech helpers (Chrome / Edge / Safari partiel). */

export type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type RecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognitionCtor());
}

export function isSpeechSynthesisSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Lecture possible : voix navigateur, ou audio neural Okapi via AudioContext. */
export function isSpeakSupported() {
  if (typeof window === "undefined") return false;
  if (isSpeechSynthesisSupported()) return true;
  return Boolean(
    window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext,
  );
}

const NATURAL_VOICE =
  /google|natural|neural|online|premium|enhanced|denise|henri|thomas|audrey|am[eé]lie|julie|charline|sylvie|virginie/i;
const ROBOTIC_VOICE = /espeak|compact|hortense|zira|david|mark/i;

/** Voix française la plus naturelle disponible (Google, neurale, améliorée). */
export function pickVoiceForLang(lang: string): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  const want = (lang || "fr-FR").toLowerCase();
  const prefix = want.slice(0, 2);
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = 0;
  for (const voice of voices) {
    const voiceLang = voice.lang.toLowerCase();
    let score = 0;
    if (voiceLang === want) score += 40;
    else if (voiceLang.startsWith(`${prefix}-`)) score += 22;
    else if (voiceLang.startsWith(prefix)) score += 10;
    else continue;
    const name = voice.name.toLowerCase();
    if (NATURAL_VOICE.test(name)) score += 36;
    if (ROBOTIC_VOICE.test(name)) score -= 28;
    if (prefix === "fr" && voiceLang === "fr-fr") score += 8;
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

/** iPhone / Android : la synthèse se coupe si l’objet est libéré ou si cancel() précède speak(). */
export function isMobileSpeechDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
  return window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
}

let heldUtterances: SpeechSynthesisUtterance[] = [];
let keepAliveId = 0;

function releaseKeepAlive() {
  if (!keepAliveId || typeof window === "undefined") return;
  window.clearInterval(keepAliveId);
  keepAliveId = 0;
}

function armKeepAlive() {
  releaseKeepAlive();
  const ios =
    typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  if (!ios || !isSpeechSynthesisSupported()) return;
  keepAliveId = window.setInterval(() => {
    const synth = window.speechSynthesis;
    if (!synth.speaking && !synth.pending) {
      releaseKeepAlive();
      return;
    }
    if (synth.paused) synth.resume();
    else {
      synth.pause();
      synth.resume();
    }
  }, 8000);
}

function speechChunks(text: string, size: number) {
  if (text.length <= size) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf(" ", size);
    if (cut < 40) cut = size;
    const piece = rest.slice(0, cut).trim();
    if (piece) parts.push(piece);
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts.length ? parts : [text];
}

/** Découpe sur les phrases pour garder une intonation, pas un débit haché. */
function speechPhrases(text: string, max: number) {
  const sentences: string[] = [];
  let current = "";
  for (const ch of text) {
    current += ch;
    if (ch === "." || ch === "!" || ch === "?") {
      const trimmed = current.trim();
      if (trimmed) sentences.push(trimmed);
      current = "";
    }
  }
  const tail = current.trim();
  if (tail) sentences.push(tail);
  const source = sentences.length ? sentences : [text];
  const groups: string[] = [];
  let buf = "";
  for (const sentence of source) {
    const next = buf ? `${buf} ${sentence}` : sentence;
    if (buf && next.length > max) {
      groups.push(buf);
      buf = sentence;
    } else {
      buf = next;
    }
  }
  if (buf) groups.push(buf);
  return groups.flatMap((part) =>
    part.length > max ? speechChunks(part, max) : [part],
  );
}

function prepareSpokenText(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#*_`>\\]+/g, " ")
    .replace(/[•·]/g, ", ")
    .replace(/\s+[-–—]\s+/g, ", ")
    .replace(/\n+/g, ". ")
    .replace(/…/g, ".")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

let audioCtx: AudioContext | null = null;
let neuralSource: AudioBufferSourceNode | null = null;
let neuralAudio: HTMLAudioElement | null = null;
let neuralObjectUrl: string | null = null;
let speakGen = 0;

function sharedAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

function stopNeural() {
  const source = neuralSource;
  neuralSource = null;
  if (source) {
    try {
      source.onended = null;
      source.stop();
    } catch {
      /* déjà arrêté */
    }
  }
  if (neuralAudio) {
    neuralAudio.onended = null;
    neuralAudio.onerror = null;
    neuralAudio.pause();
    neuralAudio.removeAttribute("src");
    neuralAudio.load();
    neuralAudio = null;
  }
  if (neuralObjectUrl) {
    URL.revokeObjectURL(neuralObjectUrl);
    neuralObjectUrl = null;
  }
}

/** À appeler dans le clic « Voix », sinon iOS refuse la lecture plus tard. */
export function unlockSpeech() {
  const ctx = sharedAudioContext();
  if (ctx && ctx.state === "suspended") void ctx.resume();
  if (!isSpeechSynthesisSupported()) return;
  const synth = window.speechSynthesis;
  if (synth.paused) synth.resume();
  synth.getVoices();
}

function waitForVoices() {
  if (!isSpeechSynthesisSupported()) return Promise.resolve([] as SpeechSynthesisVoice[]);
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

function speakWithBrowser(
  clean: string,
  lang: string,
  opts?: { rate?: number; onend?: () => void },
) {
  const voice = pickVoiceForLang(lang);
  if (lang.toLowerCase().startsWith("fr") && !voice) {
    opts?.onend?.();
    return false;
  }
  if (!isSpeechSynthesisSupported()) {
    opts?.onend?.();
    return false;
  }
  const synth = window.speechSynthesis;
  const mobile = isMobileSpeechDevice();
  const pieces = speechPhrases(clean, mobile ? 240 : 520);
  if (synth.paused) synth.resume();
  synth.getVoices();

  const queue = () => {
    heldUtterances = [];
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      releaseKeepAlive();
      opts?.onend?.();
    };
    pieces.forEach((piece, index) => {
      const utter = new SpeechSynthesisUtterance(piece);
      utter.lang = lang;
      utter.rate = opts?.rate ?? (mobile ? 0.92 : 0.94);
      utter.pitch = 1;
      utter.volume = 1;
      if (voice) utter.voice = voice;
      const last = index === pieces.length - 1;
      if (last) utter.onend = finish;
      utter.onerror = (event) => {
        const reason = (event as { error?: string }).error;
        if (reason === "interrupted" || reason === "canceled") return;
        finish();
      };
      heldUtterances.push(utter);
      synth.speak(utter);
    });
    armKeepAlive();
  };

  if (synth.speaking || synth.pending) {
    synth.cancel();
    window.setTimeout(queue, 80);
  } else {
    queue();
  }
  return true;
}

async function playNeuralHtml(
  gen: number,
  bytes: ArrayBuffer,
  opts?: { onend?: () => void },
) {
  const blob = new Blob([bytes], { type: "audio/mpeg" });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  neuralAudio = audio;
  neuralObjectUrl = url;
  audio.onended = () => {
    if (neuralAudio === audio) neuralAudio = null;
    if (neuralObjectUrl === url) {
      URL.revokeObjectURL(url);
      neuralObjectUrl = null;
    }
    if (gen !== speakGen) return;
    opts?.onend?.();
  };
  await audio.play();
}

async function playNeuralContext(
  gen: number,
  ctx: AudioContext,
  bytes: ArrayBuffer,
  opts?: { onend?: () => void },
) {
  if (ctx.state === "suspended") await ctx.resume();
  const decoded = await ctx.decodeAudioData(bytes.slice(0));
  if (gen !== speakGen) return;
  const source = ctx.createBufferSource();
  source.buffer = decoded;
  source.connect(ctx.destination);
  source.onended = () => {
    if (neuralSource === source) neuralSource = null;
    if (gen !== speakGen) return;
    opts?.onend?.();
  };
  neuralSource = source;
  source.start();
}

async function speakWithNeural(
  gen: number,
  clean: string,
  opts?: { onend?: () => void },
) {
  const res = await fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: clean }),
  });
  if (!res.ok) throw new Error("speech");
  if (gen !== speakGen) return;
  const bytes = await res.arrayBuffer();
  if (gen !== speakGen) return;
  if (!bytes.byteLength) throw new Error("speech");

  try {
    await playNeuralHtml(gen, bytes, opts);
    return;
  } catch {
    stopNeural();
  }

  const ctx = sharedAudioContext();
  if (!ctx) throw new Error("speech");
  await playNeuralContext(gen, ctx, bytes, opts);
}

export function speakText(
  text: string,
  opts?: { rate?: number; lang?: string; onend?: () => void; onfail?: () => void },
) {
  const clean = prepareSpokenText(text).slice(0, 1400);
  if (!clean) return false;

  stopNeural();
  if (isSpeechSynthesisSupported()) {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) synth.cancel();
  }
  const gen = ++speakGen;
  const requested = opts?.lang || "fr-FR";
  const french =
    requested.toLowerCase().startsWith("fr") ||
    requested.toLowerCase().startsWith("ln");
  const lang = french ? "fr-FR" : requested;
  const ctx = sharedAudioContext();
  if (ctx && ctx.state === "suspended") void ctx.resume();

  if (french) {
    void speakWithNeural(gen, clean, opts).catch(async () => {
      if (gen !== speakGen) return;
      await waitForVoices();
      if (gen !== speakGen) return;
      const ok = speakWithBrowser(clean, lang, opts);
      if (!ok) opts?.onfail?.();
    });
    return true;
  }
  return speakWithBrowser(clean, lang, opts);
}

export function stopSpeaking() {
  speakGen += 1;
  stopNeural();
  releaseKeepAlive();
  heldUtterances = [];
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel();
}
