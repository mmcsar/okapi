export type FunzaProgressView = {
  lessons: number;
  exercises: number;
  corrections: number;
  examBest: number | null;
  examAttempts: number;
  percent: number;
  subjects: Record<string, { seen: number; score: number; percent: number }>;
};

export async function fetchProgress(): Promise<FunzaProgressView | null> {
  const response = await fetch("/api/progress", { credentials: "include" });
  if (!response.ok) return null;
  const data = (await response.json()) as { progress?: FunzaProgressView };
  return data.progress ?? null;
}

export async function recordProgressEvent(input: {
  kind: "lesson" | "exercise" | "correction" | "exam";
  subject?: string;
  score?: number;
  maxScore?: number;
  scoreLabel?: string;
}) {
  const response = await fetch("/api/progress", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { progress?: FunzaProgressView };
  return data.progress ?? null;
}
