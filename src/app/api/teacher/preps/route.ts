import { NextResponse } from "next/server";

import { activeAccountFromRequest } from "@/lib/ai/session";
import { createTeacherPrep, listTeacherPreps, saveTeacherPrep, teacherPrepForAccount } from "@/lib/ai/teacher-preps";

function canPrepare(role: string) {
  return role === "teacher" || role === "director";
}

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }
  if (!canPrepare(account.role)) {
    return NextResponse.json({ error: "Accès refusé : cet espace est réservé à l'enseignant." }, { status: 403 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    const preps = await listTeacherPreps(account.id, account.schoolId);
    return NextResponse.json({ preps });
  }

  const prep = await teacherPrepForAccount(account.id, account.schoolId, id);
  if (prep === "forbidden") {
    return NextResponse.json({ error: "Accès refusé : cette préparation n'est pas la tienne." }, { status: 403 });
  }
  if (!prep) {
    return NextResponse.json({ error: "Préparation introuvable." }, { status: 404 });
  }
  return NextResponse.json({ prep });
}

export async function POST(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }
  if (!canPrepare(account.role)) {
    return NextResponse.json({ error: "Accès refusé : cet espace est réservé à l'enseignant." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | { subject?: string; grade?: string; kind?: string; prompt?: string; reply?: unknown; validated?: boolean; schoolId?: string }
    | null;
  if (body?.schoolId && body.schoolId !== account.schoolId) {
    return NextResponse.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
  }

  try {
    const prep = await createTeacherPrep(account.id, account.schoolId, body ?? {});
    return NextResponse.json({ prep });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Préparation impossible." }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }
  if (!canPrepare(account.role)) {
    return NextResponse.json({ error: "Accès refusé : cet espace est réservé à l'enseignant." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        id?: string;
        subject?: string;
        grade?: string;
        kind?: string;
        prompt?: string;
        reply?: unknown;
        validated?: boolean;
        schoolId?: string;
      }
    | null;
  const id = body?.id?.trim();
  if (!id) {
    return NextResponse.json({ error: "Préparation requise." }, { status: 400 });
  }
  if (body?.schoolId && body.schoolId !== account.schoolId) {
    return NextResponse.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
  }

  const prep = await saveTeacherPrep(account.id, account.schoolId, id, body ?? {});
  if (prep === "forbidden") {
    return NextResponse.json({ error: "Accès refusé : cette préparation n'est pas la tienne." }, { status: 403 });
  }
  if (!prep) {
    return NextResponse.json({ error: "Préparation introuvable." }, { status: 404 });
  }
  return NextResponse.json({ prep });
}
