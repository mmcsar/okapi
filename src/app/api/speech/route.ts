import { synthesizeFrenchSpeech } from "@/lib/ai/tts";
import { openAiConfigured, openAiSpeech } from "@/lib/openai";
import { openRouterConfigured, openRouterSpeech } from "@/lib/openrouter";
import { assertBodySize } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

async function frenchSpeechMp3(text: string) {
  try {
    return await synthesizeFrenchSpeech(text);
  } catch {
    /* autre moteur si la voix française principale est occupée */
  }
  try {
    return await synthesizeFrenchSpeech(text);
  } catch {
    /* suite */
  }

  if (openAiConfigured()) {
    try {
      return await openAiSpeech(text);
    } catch {
      /* suite */
    }
  }

  if (openRouterConfigured()) {
    return await openRouterSpeech(text);
  }

  throw new Error("Voix indisponible.");
}

export async function POST(request: Request) {
  const tooBig = assertBodySize(request, 20_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const text = (body?.text || "").replace(/\s+/g, " ").trim().slice(0, 1400);
  if (!text) {
    return Response.json({ error: "Texte vide." }, { status: 400 });
  }

  try {
    const audio = await frenchSpeechMp3(text);
    return new Response(new Uint8Array(audio), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "Voix indisponible." }, { status: 502 });
  }
}
