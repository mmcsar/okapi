import { LAST_SCHOOL_DAY, presenceSummary } from "@/lib/presence";

export type HomeworkItem = {
  id: string;
  subject: string;
  title: string;
  due: string;
  done: boolean;
  student: string;
  className: string;
};

export type DeskMessage = {
  id: string;
  from: string;
  text: string;
  time: string;
  about: string;
};

export type CourseSlot = {
  id: string;
  subject: string;
  teacher: string;
  room: string;
  start: string;
  end: string;
  className: string;
  now?: boolean;
};

export type MarkRow = {
  label: string;
  weight: number;
  score: number;
};

export type KinderDay = {
  id: string;
  dayLabel: string;
  dateLabel: string;
  arrivedAt: string | null;
  leftAt: string | null;
  droppedBy: string | null;
  pickedBy: string | null;
  status: "present" | "absent";
};

export type AppChild = {
  id: string;
  name: string;
  className: string;
  level: string;
  teacher: string;
  line: string;
  href: string;
};

const HOMEWORK: HomeworkItem[] = [
  {
    id: "h1",
    subject: "Mathématiques",
    title: "Exercices page 42 — équations",
    due: "Demain",
    done: false,
    student: "Grâce Mutombo",
    className: "2e Secondaire A",
  },
  {
    id: "h2",
    subject: "Français",
    title: "Rédaction : ma ville Lubumbashi",
    due: "Vendredi",
    done: false,
    student: "Grâce Mutombo",
    className: "2e Secondaire A",
  },
  {
    id: "h3",
    subject: "Sciences",
    title: "Schéma du système digestif",
    due: "Lundi",
    done: true,
    student: "Grâce Mutombo",
    className: "2e Secondaire A",
  },
];

const MESSAGES: DeskMessage[] = [
  {
    id: "1",
    from: "Mme Ilunga",
    text: "Bonsoir, je voudrais quelques minutes pour parler de Grâce.",
    time: "17:30",
    about: "Grâce Mutombo",
  },
  {
    id: "2",
    from: "Parent Mutombo",
    text: "Bonsoir Madame. Oui, je suis disponible.",
    time: "17:32",
    about: "Grâce Mutombo",
  },
  {
    id: "3",
    from: "Mme Ilunga",
    text: "Très bien. Les maths progressent, le français demande un peu plus de lecture à la maison.",
    time: "17:35",
    about: "Grâce Mutombo",
  },
];

const TIMETABLE: CourseSlot[] = [
  {
    id: "t1",
    subject: "Mathématiques",
    teacher: "Mme Ilunga",
    room: "Salle B2",
    start: "10:00",
    end: "10:50",
    className: "2e Secondaire A",
    now: true,
  },
  {
    id: "t2",
    subject: "Français",
    teacher: "Mme Mwamba",
    room: "Salle A1",
    start: "11:00",
    end: "11:50",
    className: "2e Secondaire A",
  },
  {
    id: "t3",
    subject: "Sciences",
    teacher: "M. Kabongo",
    room: "Labo",
    start: "13:00",
    end: "13:50",
    className: "2e Secondaire A",
  },
];

const MARKS: MarkRow[] = [
  { label: "Présences", weight: 10, score: 9 },
  { label: "Devoirs", weight: 10, score: 8 },
  { label: "Interrogations", weight: 15, score: 12 },
  { label: "Travaux pratiques", weight: 5, score: 4 },
  { label: "Examen interne", weight: 10, score: 8 },
  { label: "Projet", weight: 10, score: 9 },
  { label: "Conduite", weight: 10, score: 10 },
  { label: "Activités", weight: 15, score: 13 },
];

const KINDER: KinderDay[] = [
  { id: "k1", dayLabel: "Lundi", dateLabel: "7 décembre", arrivedAt: "07:32", leftAt: "15:05", droppedBy: "Papa", pickedBy: "Maman", status: "present" },
  { id: "k2", dayLabel: "Mardi", dateLabel: "8 décembre", arrivedAt: "07:41", leftAt: "15:18", droppedBy: "Maman", pickedBy: "Papa", status: "present" },
  { id: "k3", dayLabel: "Mercredi", dateLabel: "9 décembre", arrivedAt: null, leftAt: null, droppedBy: null, pickedBy: null, status: "absent" },
  { id: "k4", dayLabel: "Jeudi", dateLabel: "10 décembre", arrivedAt: "07:28", leftAt: "16:02", droppedBy: "Maman", pickedBy: "Maman", status: "present" },
  { id: "k5", dayLabel: "Vendredi", dateLabel: "11 décembre", arrivedAt: "07:36", leftAt: "15:12", droppedBy: "Papa", pickedBy: "Maman", status: "present" },
];

const bySchool = {
  "sj-lushi": {
    homework: HOMEWORK,
    messages: MESSAGES,
    timetable: TIMETABLE,
    marks: MARKS,
    kinder: KINDER,
    kinderChild: "Naomie Mutombo",
    kinderClass: "2e Maternelle",
    bulletin: { name: "Grâce Mutombo", className: "2e Secondaire A", score: "4,6/5", stars: 4 },
  },
  "mk-kamp": {
    homework: [] as HomeworkItem[],
    messages: [] as DeskMessage[],
    timetable: [] as CourseSlot[],
    marks: [] as MarkRow[],
    kinder: [] as KinderDay[],
    kinderChild: "",
    kinderClass: "",
    bulletin: null,
  },
};

export function appDesk(schoolId: string) {
  const desk = bySchool[schoolId as keyof typeof bySchool] ?? bySchool["mk-kamp"];
  const presence = presenceSummary(schoolId);
  const pending = desk.homework.filter((item) => !item.done).length;
  const current = desk.timetable.find((slot) => slot.now) ?? desk.timetable[0];
  const markTotal = desk.marks.reduce((sum, row) => sum + row.score, 0);
  const markMax = desk.marks.reduce((sum, row) => sum + row.weight, 0);
  return {
    ...desk,
    presence,
    dayLabel: LAST_SCHOOL_DAY,
    pending,
    current,
    markTotal,
    markMax,
  };
}

export function appChildren(schoolId: string): AppChild[] {
  if (schoolId === "sj-lushi") {
    return [
      {
        id: "naomie",
        name: "Naomie Mutombo",
        className: "2e Maternelle",
        level: "Maternelle",
        teacher: "Mme Kasongo",
        line: "Arrivée 07:36 · Papa · Départ 15:12 · Maman",
        href: "/school/maternelle",
      },
      {
        id: "joel",
        name: "Joël Mutombo",
        className: "4e Primaire",
        level: "Primaire",
        teacher: "M. Kalala",
        line: `Présent · ${LAST_SCHOOL_DAY}`,
        href: "/school/presence",
      },
      {
        id: "grace",
        name: "Grâce Mutombo",
        className: "2e Secondaire A",
        level: "Secondaire",
        teacher: "Mme Ilunga",
        line: "Bulletin 4,6/5",
        href: "/school/reports",
      },
    ];
  }
  if (schoolId === "mk-kamp") {
    return [
      {
        id: "amina",
        name: "Amina Ilunga",
        className: "3e Primaire",
        level: "Primaire",
        teacher: "Mme Kalombo",
        line: `Arrivée 07:41 · encore à l’école · ${LAST_SCHOOL_DAY}`,
        href: "/school/presence",
      },
    ];
  }
  return [];
}
