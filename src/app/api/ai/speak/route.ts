import { activeAccountFromRequest } from "@/lib/ai/session";
import { synthesizeFrenchSpeech } from "@/lib/ai/tts";
import { clipText } from "@/lib/funza-security/guard";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export async function POST(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
  }
  if (await tooManyRequests(`speak:${account.id}`, 20, 60_000)) {
    return Response.json({ error: "Trop de lectures audio. Attends un instant." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { text?: string; slow?: boolean } | null;
  const text = clipText(body?.text, 1200);
  if (!text) {
    return Response.json({ error: "Texte audio vide." }, { status: 400 });
  }

  try {
    const audio = await synthesizeFrenchSpeech(text, Boolean(body?.slow));
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Lecture audio impossible." },
      { status: 502 },
    );
  }
}
