import { NextResponse } from "next/server";
import {
  missingVaultTable,
  normalizeVaultKind,
  VAULT_MAX_CHARS,
  VAULT_MAX_DOCS,
  type VaultDocMeta,
} from "@/lib/okapi-vault";
import { assertBodySize } from "@/lib/security";
import { requireUser } from "@/lib/supabase";

export const runtime = "nodejs";

const LIST_SELECT =
  "id, title, kind, file_name, mime_type, char_count, created_at";

function setupError(message: string) {
  const missing = missingVaultTable(message);
  return NextResponse.json(
    {
      error: missing
        ? "Coffre documentaire indisponible. Exécute supabase/migrations/20261228_okapi_vault.sql"
        : message,
      setupRequired: missing,
    },
    { status: missing ? 503 : 500 },
  );
}

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.session.supabase
    .from("vault_documents")
    .select(LIST_SELECT)
    .eq("user_id", auth.session.user.id)
    .order("created_at", { ascending: false });

  if (error) return setupError(error.message);

  return NextResponse.json({
    ok: true,
    documents: (data ?? []) as VaultDocMeta[],
  });
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const tooBig = assertBodySize(request, 200_000);
  if (tooBig) return tooBig;

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    kind?: string;
    fileName?: string;
    mimeType?: string;
    text?: string;
  } | null;

  const text = body?.text?.replace(/\0/g, "").trim() || "";
  if (!text) {
    return NextResponse.json(
      { error: "Document vide ou illisible." },
      { status: 400 },
    );
  }
  if (text.length > VAULT_MAX_CHARS) {
    return NextResponse.json(
      { error: "Document trop long pour le coffre (max 80 000 caractères)." },
      { status: 400 },
    );
  }

  const { count, error: countError } = await auth.session.supabase
    .from("vault_documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.session.user.id);

  if (countError) return setupError(countError.message);
  if ((count ?? 0) >= VAULT_MAX_DOCS) {
    return NextResponse.json(
      { error: `Le coffre est plein (${VAULT_MAX_DOCS} documents). Supprime un fichier avant d’en ajouter.` },
      { status: 400 },
    );
  }

  const fileName = body?.fileName?.trim().slice(0, 180) || "document.txt";
  const title = (body?.title?.trim() || fileName.replace(/\.[^.]+$/, "")).slice(0, 160);

  const { data, error } = await auth.session.supabase
    .from("vault_documents")
    .insert({
      user_id: auth.session.user.id,
      title,
      kind: normalizeVaultKind(body?.kind),
      file_name: fileName,
      mime_type: body?.mimeType?.trim().slice(0, 120) || "text/plain",
      body_text: text,
      char_count: text.length,
    })
    .select(LIST_SELECT)
    .single();

  if (error) return setupError(error.message);

  return NextResponse.json({ ok: true, document: data as VaultDocMeta });
}
