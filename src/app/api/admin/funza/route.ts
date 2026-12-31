import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { buildMmcAnalytics } from "@/lib/mmc/analytics";

export const runtime = "nodejs";

/** Tableau FUNZA pour l’admin Okapi : accès, écoles, indicateurs. */
export async function GET() {
  const gate = await requireAdmin();
  if ("error" in gate) return gate.error;

  try {
    const overview = await buildMmcAnalytics();
    return NextResponse.json(overview);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Tableau FUNZA indisponible." },
      { status: 500 },
    );
  }
}
