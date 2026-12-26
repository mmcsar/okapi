import { AiShell } from "@/components/ai/ai-shell";
import { TutorDesk } from "@/components/ai/tutor-desk";

export default function AiHomePage() {
  return (
    <AiShell flush>
      <TutorDesk />
    </AiShell>
  );
}
