import type { AiProfile, AiRole } from "@/lib/ai/types";

export const DEMO_STUDENT: AiProfile = {
  role: "student",
  name: "Angelina K.",
  schoolId: "mk-kamp",
  schoolName: "Collège Mwanga",
  grade: "5e Secondaire",
  subject: "Mathématiques",
};

export const DEMO_TEACHER: AiProfile = {
  role: "teacher",
  name: "Mme Kalombo",
  schoolId: "mk-kamp",
  schoolName: "Collège Mwanga",
  grade: "5e Secondaire",
  subject: "Mathématiques",
};

export const DEMO_DIRECTOR: AiProfile = {
  role: "director",
  name: "Direction Mwanga",
  schoolId: "mk-kamp",
  schoolName: "Collège Mwanga",
  grade: "Secondaire",
};

export function profileFor(role: AiRole): AiProfile {
  if (role === "teacher") return DEMO_TEACHER;
  if (role === "director") return DEMO_DIRECTOR;
  return DEMO_STUDENT;
}
