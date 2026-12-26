export const LAST_SCHOOL_DAY = "vendredi 11 décembre";

export type DayTap = {
  studentId: string;
  schoolId: string;
  name: string;
  className: string;
  cardNumber: string;
  arrivedAt: string;
  leftAt: string | null;
};

export type PresenceEvent = {
  id: string;
  name: string;
  className: string;
  direction: "in" | "out";
  time: string;
};

const TAPS: DayTap[] = [
  {
    studentId: "naomie",
    schoolId: "sj-lushi",
    name: "Naomie Mutombo",
    className: "2e Maternelle",
    cardNumber: "SJ-PVC-1042",
    arrivedAt: "07:36",
    leftAt: "15:12",
  },
  {
    studentId: "joel",
    schoolId: "sj-lushi",
    name: "Joël Mutombo",
    className: "4e Primaire",
    cardNumber: "SJ-PVC-1043",
    arrivedAt: "07:18",
    leftAt: null,
  },
  {
    studentId: "sj-lushi-sec-001",
    schoolId: "sj-lushi",
    name: "Grâce Mutombo",
    className: "2e Secondaire A",
    cardNumber: "SJ-PVC-2001",
    arrivedAt: "07:05",
    leftAt: null,
  },
  {
    studentId: "amina",
    schoolId: "mk-kamp",
    name: "Amina Ilunga",
    className: "3e Primaire",
    cardNumber: "MK-PVC-2201",
    arrivedAt: "07:41",
    leftAt: null,
  },
];

export function tapsForSchool(schoolId: string) {
  return TAPS.filter((tap) => tap.schoolId === schoolId);
}

export function presenceSummary(schoolId: string) {
  const taps = tapsForSchool(schoolId);
  return {
    dayLabel: LAST_SCHOOL_DAY,
    cards: taps.length,
    arrived: taps.length,
    left: taps.filter((tap) => tap.leftAt).length,
    still: taps.filter((tap) => !tap.leftAt).length,
    taps,
  };
}

export function presenceEvents(schoolId: string): PresenceEvent[] {
  const events: PresenceEvent[] = [];
  for (const tap of tapsForSchool(schoolId)) {
    events.push({
      id: `${tap.studentId}-in`,
      name: tap.name,
      className: tap.className,
      direction: "in",
      time: tap.arrivedAt,
    });
    if (tap.leftAt) {
      events.push({
        id: `${tap.studentId}-out`,
        name: tap.name,
        className: tap.className,
        direction: "out",
        time: tap.leftAt,
      });
    }
  }
  return events.sort((a, b) => b.time.localeCompare(a.time) || a.name.localeCompare(b.name, "fr"));
}
