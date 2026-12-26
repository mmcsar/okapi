import { listAllConversationStats } from "@/lib/ai/conversations";
import { listAllProgress, progressPercent, subjectPercent } from "@/lib/ai/progress";
import { listAccounts } from "@/lib/ai/session";
import { listAllTeacherPrepStats } from "@/lib/ai/teacher-preps";
import { presenceSummary } from "@/lib/presence";

const SUBJECTS = [
  "Mathématiques",
  "Physique",
  "Chimie",
  "Français",
  "Histoire",
  "Géographie",
  "Biologie",
  "Anglais",
  "Culture générale",
  "Dissertation",
];

export type SchoolSubjectStat = {
  name: string;
  learners: number;
  conversations: number;
  percent: number;
  weakLearners: number;
};

export type SchoolPilotage = {
  schoolId: string;
  students: number;
  teachers: number;
  activeAccounts: number;
  learners: number;
  avgProgress: number | null;
  lessons: number;
  exercises: number;
  corrections: number;
  examAttempts: number;
  examBestAvg: number | null;
  conversations: number;
  preps: number;
  validatedPreps: number;
  presenceRate: number | null;
  presenceHint: string;
  weakSubject: string | null;
  weakShare: number | null;
  subjects: SchoolSubjectStat[];
};

function sameSchool(left: string, right: string) {
  return left === right;
}

export async function buildSchoolAnalytics(schoolId: string): Promise<SchoolPilotage> {
  const [accounts, progress, conversations, preps] = await Promise.all([
    listAccounts(),
    listAllProgress(),
    listAllConversationStats(),
    listAllTeacherPrepStats(),
  ]);

  const schoolAccounts = accounts.filter((account) => account && sameSchool(account.schoolId, schoolId));
  const studentIds = new Set(
    schoolAccounts.filter((account) => account.role === "student" && account.status === "active").map((account) => account.id),
  );
  const schoolProgress = progress.filter((item) => studentIds.has(item.accountId) || schoolAccounts.some((account) => account.id === item.accountId));
  const learners = schoolProgress.filter((item) => item.lessons + item.exercises + item.corrections + item.examAttempts > 0);
  const schoolConversations = conversations.filter((item) => sameSchool(item.schoolId, schoolId));
  const schoolPreps = preps.filter((item) => sameSchool(item.schoolId, schoolId));
  const presence = presenceSummary(schoolId);
  const students = schoolAccounts.filter((account) => account.role === "student").length;

  const subjects: SchoolSubjectStat[] = SUBJECTS.map((name) => {
    const rows = schoolProgress
      .map((item) => item.subjects[name])
      .filter((item): item is { seen: number; score: number } => Boolean(item && item.seen > 0));
    const percent = rows.length ? Math.round(rows.reduce((sum, item) => sum + subjectPercent(item), 0) / rows.length) : 0;
    return {
      name,
      learners: rows.length,
      conversations: schoolConversations.filter((item) => item.subject.toLowerCase().includes(name.slice(0, 4).toLowerCase()) || item.subject === name)
        .length,
      percent,
      weakLearners: rows.filter((item) => subjectPercent(item) < 50).length,
    };
  }).sort((left, right) => right.learners - left.learners || left.name.localeCompare(right.name, "fr"));

  const studied = subjects.filter((item) => item.learners > 0);
  const weakest = [...studied].sort((left, right) => left.percent - right.percent || right.weakLearners - left.weakLearners)[0] ?? null;
  const examScores = schoolProgress.map((item) => item.examBest).filter((value): value is number => value !== null);

  return {
    schoolId,
    students,
    teachers: schoolAccounts.filter((account) => account.role === "teacher").length,
    activeAccounts: schoolAccounts.filter((account) => account.status === "active").length,
    learners: learners.length,
    avgProgress: learners.length ? Math.round(learners.reduce((sum, item) => sum + progressPercent(item), 0) / learners.length) : null,
    lessons: schoolProgress.reduce((sum, item) => sum + item.lessons, 0),
    exercises: schoolProgress.reduce((sum, item) => sum + item.exercises, 0),
    corrections: schoolProgress.reduce((sum, item) => sum + item.corrections, 0),
    examAttempts: schoolProgress.reduce((sum, item) => sum + item.examAttempts, 0),
    examBestAvg: examScores.length ? Math.round(examScores.reduce((sum, item) => sum + item, 0) / examScores.length) : null,
    conversations: schoolConversations.length,
    preps: schoolPreps.length,
    validatedPreps: schoolPreps.filter((item) => item.validated).length,
    presenceRate: students ? Math.min(100, Math.round((presence.arrived / students) * 100)) : null,
    presenceHint: presence.cards
      ? `${presence.arrived} pointage(s) pour ${students} élève(s) inscrit(s) · ${presence.dayLabel}`
      : "Aucun pointage enregistré",
    weakSubject: weakest?.name ?? null,
    weakShare: weakest && weakest.learners ? Math.round((weakest.weakLearners / weakest.learners) * 100) : null,
    subjects,
  };
}

export function formatSchoolAnalytics(stats: SchoolPilotage) {
  const lines = [
    `Élèves inscrits : ${stats.students}. Enseignants : ${stats.teachers}. Comptes actifs : ${stats.activeAccounts}.`,
    `Apprenants avec activité : ${stats.learners}. Progression moyenne : ${stats.avgProgress === null ? "pas encore de données" : `${stats.avgProgress} %`}.`,
    `Leçons : ${stats.lessons}. Exercices : ${stats.exercises}. Corrections : ${stats.corrections}. Examens blancs : ${stats.examAttempts}.`,
    `Conversations : ${stats.conversations}. Préparations enseignant : ${stats.preps}, dont ${stats.validatedPreps} validées.`,
    `Présences : ${stats.presenceRate === null ? stats.presenceHint : `${stats.presenceRate} % · ${stats.presenceHint}`}.`,
    stats.weakSubject
      ? `Matière la plus fragile : ${stats.weakSubject}${stats.weakShare === null ? "" : `, ${stats.weakShare} % des élèves suivis sous 50 %`}.`
      : "Aucune matière n'a encore assez de traces pour un diagnostic de classe.",
    ...stats.subjects
      .filter((item) => item.learners > 0)
      .map((item) => `${item.name} : ${item.percent} % · ${item.learners} élève(s) · ${item.weakLearners} sous 50 %.`),
  ];
  return lines.join("\n");
}
