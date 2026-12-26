import { NextResponse } from "next/server";

import { isAllowedAvatarType, presentAccount, readAvatar, saveAvatar } from "@/lib/ai/avatar";
import { accountFromRequest } from "@/lib/ai/session";
import { tooManyRequests } from "@/lib/funza-security/rate-limit";

export async function GET(request: Request) {
  const account = await accountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Compte requis." }, { status: 401 });
  }
  const avatar = await readAvatar(account.id);
  if (!avatar) {
    return NextResponse.json({ error: "Aucune photo." }, { status: 404 });
  }
  return new NextResponse(avatar.bytes, {
    headers: {
      "Content-Type": avatar.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age: 3600",
      "Content-Disposition": "inline",
    },
  });
}

export async function POST(request: Request) {
  const account = await accountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Compte requis." }, { status: 401 });
  }
  if (await tooManyRequests(`avatar:${account.id}`, 8, 10 * 60_000)) {
    return NextResponse.json({ error: "Trop de photos. Réessaie plus tard." }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  if (!(photo instanceof File)) {
    return NextResponse.json({ error: "Choisis une photo." }, { status: 400 });
  }
  if (photo.type && !isAllowedAvatarType(photo.type)) {
    return NextResponse.json({ error: "Choisis une photo JPG, PNG ou WebP." }, { status: 400 });
  }
  try {
    await saveAvatar(account.id, photo);
    return NextResponse.json({ account: await presentAccount(account) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Photo impossible à enregistrer." },
      { status: 400 },
    );
  }
}
