import { openAiConfigured, openAiSpeech } from "@/lib/openai";
import { openRouterConfigured, openRouterSpeech } from "@/lib/openrouter";
import { assertBodySize } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const tooBig = assertBodySize(request, 20_000);
  if (tooBig) return tooBig;
  if (!openAiConfigured() && !openRouterConfigured()) {
    return Response.json({ error: "Voix indisponible." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const text = (body?.text || "").replace(/\s+/g, " ").trim().slice(0, 1400);
  if (!text) {
    return Response.json({ error: "Texte vide." }, { status: 400 });
  }

  try {
    const audio = openAiConfigured()
      ? await openAiSpeech(text)
      : await openRouterSpeech(text);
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
