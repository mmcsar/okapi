import { listAllConversationStats } from "@/lib/ai/conversations";
import { listAllProgress, progressPercent } from "@/lib/ai/progress";
import { listAccounts, type AccessStatus, type FunzaAccount } from "@/lib/ai/session";
import { listAllTeacherPrepStats } from "@/lib/ai/teacher-preps";
import { listMmcSchools, type MmcSchool } from "@/lib/mmc/store";

const ROLE_LABEL: Record<string, string> = {
  student: "Élèves",
  teacher: "Enseignants",
  parent: "Parents",
  director: "Direction",
};

const SUBJECTS = ["Mathématiques", "Physique", "Chimie", "Français", "Histoire", "Géographie", "Biologie", "Anglais", "Culture générale", "Dissertation"];

export type NamedCount = { key: string; label: string; value: number };

export type SchoolAnalytics = {
  id: string;
  name: string;
  city: string;
  plan: string;
  status: MmcSchool["status"];
  accounts: number;
  activeAccounts: number;
  pendingAccounts: number;
  conversations: number;
  lessons: number;
  preps: number;
};

export type MmcAnalytics = {
  access: {
    pending: number;
    active: number;
    refused: number;
    suspended: number;
    total: number;
    grantRate: number;
  };
  roles: NamedCount[];
  grades: NamedCount[];
  plans: NamedCount[];
  schools: SchoolAnalytics[];
  subjects: { name: string; conversations: number; seen: number; score: number }[];
  activity: { day: string; label: string; conversations: number; progress: number; preps: number; total: number }[];
  learning: {
    lessons: number;
    exercises: number;
    corrections: number;
    examAttempts: number;
    learners: number;
    avgProgress: number;
  };
  usage: {
    conversations: number;
    messages: number;
    preps: number;
    validatedPreps: number;
  };
};

function schoolKey(id: string, schools: MmcSchool[]) {
  return schools.find((school) => school.id === id || school.uuid === id)?.id ?? id;
}

function dayKey(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
}

function lastDays(count: number) {
  const days: { day: string; label: string }[] = [];
  const now = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - offset);
    const day = date.toLocaleDateString("en-CA", { timeZone: "Africa/Lubumbashi" });
    const label = date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", timeZone: "Africa/Lubumbashi" });
    days.push({ day, label });
  }
  return days;
}

function normalizeSubject(subject: string) {
  const text = subject.toLowerCase();
  if (text.includes("math")) return "Mathématiques";
  if (text.includes("phys")) return "Physique";
  if (text.includes("chim")) return "Chimie";
  if (text.includes("fran")) return "Français";
  if (text.includes("hist")) return "Histoire";
  if (text.includes("geo") || text.includes("géo")) return "Géographie";
  if (text.includes("bio")) return "Biologie";
  if (text.includes("angl") || text.includes("english")) return "Anglais";
  if (text.includes("culture")) return "Culture générale";
  if (text.includes("dissert")) return "Dissertation";
  return subject || "Mathématiques";
}

function countBy(items: string[]) {
  const map = new Map<string, number>();
  for (const item of items) map.set(item, (map.get(item) ?? 0) + 1);
  return [...map.entries()]
    .map(([key, value]) => ({ key, label: key, value }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "fr"));
}

export async function buildMmcAnalytics(): Promise<{
  schools: MmcSchool[];
  requests: FunzaAccount[];
  counts: {
    pendingAccess: number;
    grantedAccess: number;
    pendingSchools: number;
    activeSchools: number;
    suspendedSchools: number;
  };
  analytics: MmcAnalytics;
}> {
  const [schools, accounts, conversations, progress, preps] = await Promise.all([
    listMmcSchools(),
    listAccounts(),
    listAllConversationStats(),
    listAllProgress(),
    listAllTeacherPrepStats(),
  ]);

  const requests = accounts
    .filter((account): account is FunzaAccount => account !== null)
    .map((account) => ({ ...account, status: (account.status ?? "pending") as AccessStatus }))
    .sort((left, right) => {
      const rank = { pending: 0, suspended: 1, refused: 2, active: 3 };
      return rank[left.status] - rank[right.status] || left.fullName.localeCompare(right.fullName, "fr");
    });

  const access = {
    pending: requests.filter((item) => item.status === "pending").length,
    active: requests.filter((item) => item.status === "active").length,
    refused: requests.filter((item) => item.status === "refused").length,
    suspended: requests.filter((item) => item.status === "suspended").length,
    total: requests.length,
    grantRate: 0,
  };
  access.grantRate = access.total ? Math.round((access.active / access.total) * 100) : 0;

  const progressByAccount = new Map(progress.map((item) => [item.accountId, item]));
  const schoolRows: SchoolAnalytics[] = schools.map((school) => {
    const schoolAccounts = requests.filter((account) => account.schoolId === school.id);
    const schoolProgress = schoolAccounts
      .map((account) => progressByAccount.get(account.id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    return {
      id: school.id,
      name: school.name,
      city: school.city,
      plan: school.plan,
      status: school.status,
      accounts: schoolAccounts.length,
      activeAccounts: schoolAccounts.filter((account) => account.status === "active").length,
      pendingAccounts: schoolAccounts.filter((account) => account.status === "pending").length,
      conversations: conversations.filter((item) => schoolKey(item.schoolId, schools) === school.id).length,
      lessons: schoolProgress.reduce((sum, item) => sum + item.lessons, 0),
      preps: preps.filter((item) => schoolKey(item.schoolId, schools) === school.id).length,
    };
  });

  const subjectMap = new Map(SUBJECTS.map((name) => [name, { name, conversations: 0, seen: 0, score: 0 }]));
  for (const conversation of conversations) {
    const name = normalizeSubject(conversation.subject);
    const current = subjectMap.get(name) ?? { name, conversations: 0, seen: 0, score: 0 };
    current.conversations += 1;
    subjectMap.set(name, current);
  }
  for (const item of progress) {
    for (const [name, subject] of Object.entries(item.subjects)) {
      const current = subjectMap.get(name) ?? { name, conversations: 0, seen: 0, score: 0 };
      current.seen += subject.seen;
      current.score += subject.score;
      subjectMap.set(name, current);
    }
  }

  const days = lastDays(7);
  const activity = days.map((day) => {
    const conversationsCount = conversations.filter((item) => dayKey(item.updatedAt) === day.day).length;
    const progressCount = progress.filter((item) => dayKey(item.updatedAt) === day.day).length;
    const prepsCount = preps.filter((item) => dayKey(item.updatedAt) === day.day).length;
    return {
      ...day,
      conversations: conversationsCount,
      progress: progressCount,
      preps: prepsCount,
      total: conversationsCount + progressCount + prepsCount,
    };
  });

  const learners = progress.filter((item) => item.lessons + item.exercises + item.corrections + item.examAttempts > 0);
  const avgProgress = learners.length
    ? Math.round(learners.reduce((sum, item) => sum + progressPercent(item), 0) / learners.length)
    : 0;

  return {
    schools,
    requests,
    counts: {
      pendingAccess: access.pending,
      grantedAccess: access.active,
      pendingSchools: schools.filter((item) => item.status === "pending").length,
      activeSchools: schools.filter((item) => item.status === "active").length,
      suspendedSchools: schools.filter((item) => item.status === "suspended").length,
    },
    analytics: {
      access,
      roles: countBy(requests.map((item) => item.role)).map((item) => ({
        ...item,
        label: ROLE_LABEL[item.key] || item.key,
      })),
      grades: countBy(requests.map((item) => item.grade || "Non précisé")),
      plans: countBy(schools.map((item) => item.plan)),
      schools: schoolRows.sort((left, right) => right.accounts - left.accounts || left.name.localeCompare(right.name, "fr")),
      subjects: [...subjectMap.values()]
        .map((item) => ({
          ...item,
          score: item.seen ? Math.round(item.score / item.seen) : 0,
        }))
        .sort((left, right) => right.conversations + right.seen - (left.conversations + left.seen)),
      activity,
      learning: {
        lessons: progress.reduce((sum, item) => sum + item.lessons, 0),
        exercises: progress.reduce((sum, item) => sum + item.exercises, 0),
        corrections: progress.reduce((sum, item) => sum + item.corrections, 0),
        examAttempts: progress.reduce((sum, item) => sum + item.examAttempts, 0),
        learners: learners.length,
        avgProgress,
      },
      usage: {
        conversations: conversations.length,
        messages: conversations.reduce((sum, item) => sum + item.messageCount, 0),
        preps: preps.length,
        validatedPreps: preps.filter((item) => item.validated).length,
      },
    },
  };
}
