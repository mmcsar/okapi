import { AiShell } from "@/components/ai/ai-shell";
import { TeacherDesk } from "@/components/ai/teacher-desk";

export default function TeacherPage() {
  return (
    <AiShell title="FUNZA Enseignant" subtitle="L'assistant prépare. L'enseignant garde le contrôle et valide le contenu.">
      <TeacherDesk />
    </AiShell>
  );
}
