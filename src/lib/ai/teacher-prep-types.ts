import type { AiReply } from "@/lib/ai/types";

export type TeacherPrepKind = "interrogation" | "dictee" | "lecon" | "quiz" | "correction";

export type TeacherPrepSummary = {
  id: string;
  title: string;
  subject: string;
  grade: string;
  kind: TeacherPrepKind;
  validated: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TeacherPrep = TeacherPrepSummary & {
  prompt: string;
  reply: AiReply;
};
