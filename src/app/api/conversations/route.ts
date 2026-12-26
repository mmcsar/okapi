import { NextResponse } from "next/server";

import {
  conversationForAccount,
  createConversation,
  deleteConversation,
  listConversations,
  saveConversation,
} from "@/lib/ai/conversations";
import { activeAccountFromRequest } from "@/lib/ai/session";

export async function GET(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    const conversations = await listConversations(account.id, account.schoolId);
    return NextResponse.json({ conversations });
  }

  const conversation = await conversationForAccount(account.id, account.schoolId, id);
  if (conversation === "forbidden") {
    return NextResponse.json({ error: "Accès refusé : cette conversation n'est pas la tienne." }, { status: 403 });
  }
  if (!conversation) {
    return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
  }
  return NextResponse.json({ conversation });
}

export async function POST(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { subject?: string; messages?: unknown; schoolId?: string } | null;
  if (body?.schoolId && body.schoolId !== account.schoolId) {
    return NextResponse.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
  }

  const conversation = await createConversation(account.id, account.schoolId, {
    subject: body?.subject,
    messages: body?.messages,
  });
  return NextResponse.json({ conversation });
}

export async function PUT(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { id?: string; subject?: string; messages?: unknown; schoolId?: string }
    | null;
  const id = body?.id?.trim();
  if (!id) {
    return NextResponse.json({ error: "Conversation requise." }, { status: 400 });
  }
  if (body?.schoolId && body.schoolId !== account.schoolId) {
    return NextResponse.json({ error: "Accès refusé : cette école n'est pas la tienne." }, { status: 403 });
  }

  const conversation = await saveConversation(account.id, account.schoolId, id, {
    subject: body?.subject,
    messages: body?.messages,
  });
  if (conversation === "forbidden") {
    return NextResponse.json({ error: "Accès refusé : cette conversation n'est pas la tienne." }, { status: 403 });
  }
  if (!conversation) {
    return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
  }
  return NextResponse.json({ conversation });
}

export async function DELETE(request: Request) {
  const account = await activeAccountFromRequest(request);
  if (!account) {
    return NextResponse.json({ error: "Accès en attente de validation MMC." }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Conversation requise." }, { status: 400 });
  }

  const removed = await deleteConversation(account.id, account.schoolId, id);
  if (removed === "forbidden") {
    return NextResponse.json({ error: "Accès refusé : cette conversation n'est pas la tienne." }, { status: 403 });
  }
  if (!removed) {
    return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
