import { AiShell } from "@/components/ai/ai-shell";
import { ExamDesk } from "@/components/ai/exam-desk";

export default function ExamPage() {
  return (
    <AiShell title="FUNZA Examens" subtitle="Réviser, s'entraîner, comprendre ses erreurs, renforcer les matières faibles.">
      <ExamDesk />
    </AiShell>
  );
}
