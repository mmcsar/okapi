import { NextResponse } from "next/server";

import { buildMmcAnalytics } from "@/lib/mmc/analytics";
import { mmcFromRequest } from "@/lib/mmc/session";
import { securityOverview } from "@/lib/funza-security/audit";
import { visitOverview } from "@/lib/visits/store";

export async function GET(request: Request) {
  if (!mmcFromRequest(request)) {
    return NextResponse.json({ error: "Espace MMC requis." }, { status: 401 });
  }

  try {
    const [base, visits, security] = await Promise.all([buildMmcAnalytics(), visitOverview(), securityOverview()]);
    return NextResponse.json({ ...base, visits, security });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Tableau MMC indisponible." },
      { status: 500 },
    );
  }
}
