import { NextResponse } from "next/server";

import { parseScore, progressForAccount, progressPercent, recordProgress, subjectPercent, type ProgressEvent } from "@/lib/ai/progress";
import { activeAccountFromRequest } from "@/lib/ai/session";

function present(progress: Awaited<ReturnType<typeof progressForAccount>>) {
  return {
    ...progress,
    percent: progressPercent(progress),
    subjects: Object.fromEntries(
      Object.entries(progress.subjects).map(([name, value]) => [name, { ...value, percent: subjectPercent(value) }]),
    ),
  };
}

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }
  const progress = await progressForAccount(account.id);
  return NextResponse.json({ progress: present(progress) });
}

export async function POST(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as (ProgressEvent & { scoreLabel?: string }) | null;
  const kind = body?.kind;
  if (kind !== "lesson" && kind !== "exercise" && kind !== "correction" && kind !== "exam") {
    return NextResponse.json({ error: "Activité inconnue." }, { status: 400 });
  }

  const parsed = parseScore(body?.scoreLabel);
  const progress = await recordProgress(account.id, {
    kind,
    subject: body?.subject,
    score: parsed?.score ?? body?.score,
    maxScore: parsed?.maxScore ?? body?.maxScore,
  });
  return NextResponse.json({ progress: present(progress) });
}
