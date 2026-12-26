import { NextResponse } from "next/server";

import { listAccountSchools } from "@/lib/ai/schools";

export async function GET() {
  try {
    const schools = await listAccountSchools();
    return NextResponse.json({
      schools: schools.map((school) => ({ id: school.id, name: school.name, city: school.city })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Écoles indisponibles." },
      { status: 500 },
    );
  }
}
