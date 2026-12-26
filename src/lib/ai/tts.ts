import { EdgeTTS } from "node-edge-tts";

const MAX_CHARS = 3500;

export async function synthesizeFrenchSpeech(text: string, slow = false) {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!clean) {
    throw new Error("Texte audio vide.");
  }

  const tts = new EdgeTTS({
    voice: "fr-FR-DeniseNeural",
    lang: "fr-FR",
    outputFormat: "audio-24khz-48kbitrate-mono-mp3",
    rate: slow ? "-22%" : "-8%",
    pitch: "default",
    volume: "default",
    timeout: 25000,
  });

  const chunks: Buffer[] = [];
  for await (const chunk of tts.streamAudio(clean)) {
    if (Buffer.isBuffer(chunk)) chunks.push(chunk);
  }

  const audio = Buffer.concat(chunks);
  if (!audio.length) {
    throw new Error("La voix française n'a pas pu être générée.");
  }
  return audio;
}
