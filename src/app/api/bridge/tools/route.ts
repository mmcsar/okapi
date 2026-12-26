import { bridgeAuthorized } from "@/lib/ai/bridge";
import { synthesizeFrenchSpeech } from "@/lib/ai/tts";
import { generateOpenRouterImage, openRouterConfigured } from "@/lib/openrouter";
import { clipText } from "@/lib/funza-security/guard";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

function imageCandidateUrls(prompt: string, seed: number) {
  const q = encodeURIComponent(prompt.replace(/[^\w\s\-.,]/gi, " ").replace(/\s+/g, " ").trim().slice(0, 120));
  return [
    `https://image.pollinations.ai/prompt/${q}?width=768&height=512&nologo=true&seed=${seed}`,
    `https://pollinations.ai/p/${q}?width=768&height=512&nologo=true&seed=${seed}`,
  ];
}

async function okapiImage(prompt: string) {
  if (openRouterConfigured()) {
    const generated = await generateOpenRouterImage(prompt, { timeoutMs: 45_000 });
    if (generated?.dataUrl) return generated.dataUrl;
  }
  const seed = Math.floor(Math.random() * 99999);
  for (const candidate of imageCandidateUrls(prompt, seed)) {
    try {
      const res = await fetch(candidate, {
        signal: AbortSignal.timeout(20_000),
        headers: { Accept: "image/*,*/*" },
        cache: "no-store",
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 800) continue;
      const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0]!;
      if (!mime.startsWith("image/")) continue;
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      /* suivant */
    }
  }
  return null;
}

export async function POST(request: Request) {
  if (!bridgeAuthorized(request)) {
    return Response.json({ error: "Pont FUNZA refusé." }, { status: 403 });
  }
  if (await tooManyRequests("bridge-tools", 30, 60_000)) {
    return Response.json({ error: "Trop de demandes. Attends un instant." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as {
    tool?: string;
    prompt?: string;
    text?: string;
    slow?: boolean;
  } | null;
  const tool = body?.tool?.trim();

  if (tool === "speech") {
    const text = clipText(body?.text, 1200);
    if (!text) return Response.json({ error: "Texte audio vide." }, { status: 400 });
    try {
      let audio: Buffer;
      try {
        audio = await synthesizeFrenchSpeech(text, Boolean(body?.slow));
      } catch {
        audio = await synthesizeFrenchSpeech(text, Boolean(body?.slow));
      }
      return new Response(new Uint8Array(audio), {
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

  if (tool === "image") {
    const prompt = clipText(body?.prompt, 500);
    if (!prompt || prompt.length < 3) {
      return Response.json({ error: "Décris l’image à créer." }, { status: 400 });
    }
    const src = await okapiImage(prompt);
    if (!src) {
      return Response.json({ error: "Image Okapi indisponible." }, { status: 502 });
    }
    return Response.json({
      src,
      alt: "Image générée pour comprendre la leçon",
      caption: "Image créée pour t'aider à comprendre. Relis ensuite l'explication.",
      provider: "funza-image",
    });
  }

  return Response.json({ error: "Outil Okapi inconnu." }, { status: 400 });
}
