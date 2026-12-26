export const FUNZA_MODULES = [
  {
    id: "tutor",
    path: "/ai",
    title: "FUNZA Tuteur",
    text: "Comprendre et s'exercer.",
    role: "Élève",
  },
  {
    id: "teacher",
    path: "/ai/teacher",
    title: "FUNZA Enseignant",
    text: "Préparer et valider.",
    role: "Enseignant",
  },
  {
    id: "exam",
    path: "/ai/exam",
    title: "FUNZA Examens",
    text: "S'entraîner aux examens.",
    role: "Exetat",
  },
  {
    id: "pilotage",
    path: "/ai/analytics",
    title: "FUNZA Pilotage",
    text: "Piloter l'école.",
    role: "Direction",
  },
] as const;

export function funzaUrl(path = "") {
  const suffix = path.startsWith("/") ? path : path ? `/${path}` : "/ai";
  return suffix || "/ai";
}
