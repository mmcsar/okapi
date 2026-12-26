import { CURRICULUM } from "@/lib/ai/curriculum";
import { progressForAccount, subjectPercent } from "@/lib/ai/progress";

export type StudentDiagnosis = {
  weakSubjects: string[];
  strongSubjects: string[];
  unseenSubjects: string[];
  nextSubject: string | null;
  nextTopic: string | null;
  summary: string;
};

function gradeKey(grade: string) {
  return grade.toLowerCase().replace(/\s+/g, " ").trim();
}

export async function diagnoseStudent(accountId: string, grade: string): Promise<StudentDiagnosis> {
  const progress = await progressForAccount(accountId);
  const rows = Object.entries(progress.subjects).map(([name, value]) => ({
    name,
    seen: value.seen,
    percent: subjectPercent(value),
  }));
  const studied = rows.filter((item) => item.seen > 0);
  const weakSubjects = studied.filter((item) => item.percent < 60).sort((a, b) => a.percent - b.percent).map((item) => item.name);
  const strongSubjects = studied.filter((item) => item.percent >= 75).sort((a, b) => b.percent - a.percent).map((item) => item.name);
  const unseenSubjects = rows.filter((item) => item.seen === 0).map((item) => item.name);
  const nextSubject = weakSubjects[0] ?? unseenSubjects[0] ?? studied.sort((a, b) => a.percent - b.percent)[0]?.name ?? "Mathématiques";
  const nextChunk =
    CURRICULUM.find((chunk) => chunk.subject === nextSubject && gradeKey(chunk.grade).includes(gradeKey(grade).slice(0, 4))) ??
    CURRICULUM.find((chunk) => chunk.subject === nextSubject) ??
    null;

  const parts = [
    studied.length
      ? `Matières travaillées : ${studied.map((item) => `${item.name} ${item.percent} %`).join(", ")}.`
      : "Aucune matière n'a encore de trace de progression.",
    weakSubjects.length ? `À renforcer : ${weakSubjects.join(", ")}.` : "Aucune matière travaillée n'est sous 60 %.",
    nextChunk ? `Prochaine notion conseillée : ${nextChunk.title} (${nextChunk.subject}, ${nextChunk.grade}).` : "",
  ].filter(Boolean);

  return {
    weakSubjects,
    strongSubjects,
    unseenSubjects,
    nextSubject,
    nextTopic: nextChunk?.title ?? null,
    summary: parts.join(" "),
  };
}

export function diagnosisSystemBlock(diagnosis: StudentDiagnosis | null) {
  if (!diagnosis) return "";
  return `\n\nDIAGNOSTIC ÉLÈVE (données réelles de progression) :
${diagnosis.summary}
Adapte l'explication à ce diagnostic. Si une matière est faible, repars de la notion de base. Propose ensuite la prochaine notion conseillée, sans forcer un exemple.`;
}
