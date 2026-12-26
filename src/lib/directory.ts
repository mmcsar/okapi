export const STUDENT_PAGE_SIZE = 40;
export const CLASS_ROSTER_SIZE = 70;

export type StudentRow = {
  id: string;
  schoolId: string;
  firstName: string;
  lastName: string;
  className: string;
  number: string;
};

export type StudentCursor = {
  lastName: string;
  firstName: string;
  id: string;
};

const FIRST_NAMES = [
  "Sarah", "Bénie", "Esther", "Ruth", "Myriam", "Judith", "Prisca", "Gloria",
  "Divine", "Bertha", "Clarisse", "Ornella", "Maïsha", "Jonathan", "David",
  "Joseph", "Moïse", "Emmanuel", "Patrick", "Christian", "Glody", "Fiston",
  "Patient", "Héritier", "Élie", "Samuel", "Isaac", "Aaron", "Nathan", "Joël",
];

const LAST_NAMES = [
  "Ilunga", "Kabongo", "Mwamba", "Kasongo", "Kalala", "Ngoy", "Mukendi",
  "Kalenga", "Kyungu", "Mbuyu", "Kapend", "Kanku", "Shimba", "Ngoie", "Banza",
];

function buildClass(schoolId: string, className: string, prefix: string, size: number): StudentRow[] {
  return Array.from({ length: size }, (_, index) => {
    if (index === 0) {
      return {
        id: `${schoolId}-sec-001`,
        schoolId,
        firstName: "Grâce",
        lastName: "Mutombo",
        className,
        number: `${prefix}-2001`,
      };
    }
    return {
      id: `${schoolId}-sec-${String(index + 1).padStart(3, "0")}`,
      schoolId,
      firstName: FIRST_NAMES[index % FIRST_NAMES.length],
      lastName: LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length],
      className,
      number: `${prefix}-${2001 + index}`,
    };
  });
}

const rosters: Record<string, StudentRow[]> = {
  "sj-lushi": [
    { id: "naomie", schoolId: "sj-lushi", firstName: "Naomie", lastName: "Mutombo", className: "2e Maternelle", number: "SJ-1042" },
    { id: "joel", schoolId: "sj-lushi", firstName: "Joël", lastName: "Mutombo", className: "4e Primaire", number: "SJ-1043" },
    ...buildClass("sj-lushi", "2e Secondaire A", "SJ", CLASS_ROSTER_SIZE),
  ],
  "mk-kamp": [
    { id: "amina", schoolId: "mk-kamp", firstName: "Amina", lastName: "Ilunga", className: "3e Primaire", number: "MK-2201" },
  ],
};

export type SchoolCycle = "maternelle" | "primaire" | "secondaire" | "autre";

export type ClassCount = {
  name: string;
  total: number;
  cycle: SchoolCycle;
};

const CYCLE_RANK: Record<SchoolCycle, number> = {
  maternelle: 0,
  primaire: 1,
  secondaire: 2,
  autre: 3,
};

export function cycleOf(className: string): SchoolCycle {
  const name = className.toLocaleLowerCase("fr");
  if (name.includes("maternelle")) return "maternelle";
  if (name.includes("primaire")) return "primaire";
  if (name.includes("secondaire")) return "secondaire";
  return "autre";
}

export function findStudent(schoolId: string, studentId: string) {
  return (
    (rosters[schoolId] ?? []).find((row) => row.schoolId === schoolId && row.id === studentId) ??
    null
  );
}

export function classesForSchool(schoolId: string) {
  return [...new Set((rosters[schoolId] ?? []).map((row) => row.className))].sort((a, b) =>
    a.localeCompare(b, "fr")
  );
}

export function schoolOverview(schoolId: string) {
  const rows = (rosters[schoolId] ?? []).filter((row) => row.schoolId === schoolId);
  const byClass = new Map<string, number>();
  const cycles: Record<Exclude<SchoolCycle, "autre">, number> = {
    maternelle: 0,
    primaire: 0,
    secondaire: 0,
  };
  for (const row of rows) {
    byClass.set(row.className, (byClass.get(row.className) ?? 0) + 1);
    const cycle = cycleOf(row.className);
    if (cycle !== "autre") cycles[cycle] += 1;
  }
  const classes: ClassCount[] = [...byClass.entries()]
    .map(([name, total]) => ({ name, total, cycle: cycleOf(name) }))
    .sort(
      (a, b) =>
        CYCLE_RANK[a.cycle] - CYCLE_RANK[b.cycle] || a.name.localeCompare(b.name, "fr")
    );
  return { total: rows.length, classes, cycles };
}

export function listClassRoster(schoolId: string, className: string) {
  const rows = (rosters[schoolId] ?? [])
    .filter((row) => row.schoolId === schoolId && row.className === className)
    .sort(
      (a, b) =>
        a.lastName.localeCompare(b.lastName, "fr") ||
        a.firstName.localeCompare(b.firstName, "fr") ||
        a.id.localeCompare(b.id)
    );
  return {
    rows: rows.slice(0, CLASS_ROSTER_SIZE),
    total: rows.length,
  };
}

export function clampStudentPageSize(limit: number) {
  if (!Number.isFinite(limit)) return STUDENT_PAGE_SIZE;
  return Math.min(STUDENT_PAGE_SIZE, Math.max(1, Math.floor(limit)));
}

export function listStudentPage(input: {
  schoolId: string;
  after?: StudentCursor | null;
  prefix?: string;
  limit?: number;
}) {
  const limit = clampStudentPageSize(input.limit ?? STUDENT_PAGE_SIZE);
  const prefix = (input.prefix ?? "").trim().toLocaleLowerCase("fr");
  const rows = (rosters[input.schoolId] ?? [])
    .filter((row) => row.schoolId === input.schoolId)
    .filter((row) => {
      if (!prefix) return true;
      return (
        row.lastName.toLocaleLowerCase("fr").startsWith(prefix) ||
        row.firstName.toLocaleLowerCase("fr").startsWith(prefix)
      );
    })
    .sort((a, b) =>
      a.lastName.localeCompare(b.lastName, "fr") ||
      a.firstName.localeCompare(b.firstName, "fr") ||
      a.id.localeCompare(b.id)
    );

  const start = input.after
    ? rows.findIndex(
        (row) =>
          row.lastName === input.after?.lastName &&
          row.firstName === input.after?.firstName &&
          row.id === input.after?.id
      ) + 1
    : 0;
  const page = rows.slice(Math.max(start, 0), Math.max(start, 0) + limit);
  const last = page[page.length - 1];
  return {
    rows: page,
    next:
      page.length === limit && start + limit < rows.length && last
        ? { lastName: last.lastName, firstName: last.firstName, id: last.id }
        : null,
    total: rows.length,
  };
}
