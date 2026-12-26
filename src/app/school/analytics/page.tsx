"use client";

import { AnalyticsDesk } from "@/components/ai/analytics-desk";
import { SchoolShell } from "@/components/school-shell";
import { useSchoolGate } from "@/lib/school-session";

export default function Page() {
  const { school, ready } = useSchoolGate();

  if (!ready || !school) return null;

  return (
    <SchoolShell
      school={school}
      title="FUNZA Pilotage"
      subtitle="Indicateurs à examiner par la direction. L'IA ne décide pas à la place des responsables."
      active="analytics"
    >
      <AnalyticsDesk />
    </SchoolShell>
  );
}
