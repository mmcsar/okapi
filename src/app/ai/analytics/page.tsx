import { AiShell } from "@/components/ai/ai-shell";
import { AnalyticsDesk } from "@/components/ai/analytics-desk";

export default function AnalyticsPage() {
  return (
    <AiShell title="FUNZA Pilotage" subtitle="Pilotage intelligent pour la direction. Les responsables examinent, puis décident.">
      <AnalyticsDesk />
    </AiShell>
  );
}
