import { NextResponse } from "next/server";
import { missingVaultTable } from "@/lib/okapi-vault";
import { requireUser } from "@/lib/supabase";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const { id } = await ctx.params;
  if (!id?.trim()) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 400 });
  }

  const { error } = await auth.session.supabase
    .from("vault_documents")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.session.user.id);

  if (error) {
    const missing = missingVaultTable(error.message);
    return NextResponse.json(
      {
        error: missing
          ? "Coffre documentaire indisponible. Exécute supabase/migrations/20261228_okapi_vault.sql"
          : error.message,
        setupRequired: missing,
      },
      { status: missing ? 503 : 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
