import { NextResponse } from "next/server";

import { presentAccount } from "@/lib/ai/avatar";
import { accountFromRequest } from "@/lib/ai/session";

export async function GET(request: Request) {
  try {
    const account = await accountFromRequest(request);
    if (!account) {
      return NextResponse.json({ error: "Compte requis." }, { status: 401 });
    }
    return NextResponse.json({ account: await presentAccount(account) });
  } catch {
    return NextResponse.json({ error: "Compte requis." }, { status: 401 });
  }
}
