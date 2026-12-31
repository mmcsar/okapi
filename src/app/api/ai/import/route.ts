import { extractImportedFile } from "@/lib/ai/extract";
import { activeAccountFromRequest } from "@/lib/ai/session";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const account = await activeAccountFromRequest(request);
    if (!account) {
      return Response.json({ error: "Accès en attente de validation MMC." }, { status: 403 });
    }
    if (await tooManyRequests(`import:${account.id}`, 10, 10 * 60_000)) {
      return Response.json({ error: "Trop d'imports. Réessaie plus tard." }, { status: 429 });
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: "Choisis une image, un PDF ou un fichier Word." }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return Response.json({ error: "Le fichier dépasse 8 Mo." }, { status: 400 });
    }

    const document = await extractImportedFile(file);
    return Response.json({ document });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Import impossible." },
      { status: 400 },
    );
  }
}
