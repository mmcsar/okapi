"use client";

import { useEffect, useState } from "react";

type SchoolPilotage = {
  students: number;
  teachers: number;
  learners: number;
  avgProgress: number | null;
  examAttempts: number;
  examBestAvg: number | null;
  presenceRate: number | null;
  presenceHint: string;
  weakSubject: string | null;
  weakShare: number | null;
  subjects: { name: string; learners: number; percent: number; weakLearners: number }[];
};

type Board = {
  schoolId: string;
  schoolName: string;
  analytics: SchoolPilotage;
};

function display(value: string | number | null | undefined, suffix = "") {
  if (value === null || value === undefined || value === "") return "—";
  return `${value}${suffix}`;
}

export function FunzaPilotageBoard() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [scope, setScope] = useState<"mmc" | "school" | "locked">("locked");
  const [activeId, setActiveId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/api/ai/analytics", { credentials: "include" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          scope?: "mmc" | "school";
          boards?: Board[];
        } | null;
        if (!alive) return;
        if (!response.ok || !data?.boards?.length) {
          setScope("locked");
          setBoards([]);
          return;
        }
        setScope(data.scope === "mmc" ? "mmc" : "school");
        setBoards(data.boards);
        setActiveId(data.boards[0]?.schoolId ?? "");
      })
      .catch(() => {
        if (!alive) return;
        setScope("locked");
        setBoards([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const current = boards.find((board) => board.schoolId === activeId) ?? boards[0] ?? null;
  const stats = current?.analytics ?? null;

  const indicators = [
    {
      label: "Élèves",
      value: display(stats?.students),
      hint: stats ? `${stats.teachers} enseignant(s)` : "Effectif de l'école",
    },
    {
      label: "Progression",
      value: display(stats?.avgProgress, stats?.avgProgress == null ? "" : " %"),
      hint: stats ? `${stats.learners} apprenant(s) avec activité` : "Progressions FUNZA",
    },
    {
      label: "Présences",
      value: display(stats?.presenceRate, stats?.presenceRate == null ? "" : " %"),
      hint: stats?.presenceHint ?? "Pointages de l'école",
    },
    {
      label: stats?.weakSubject ?? "Matière fragile",
      value: display(stats?.weakShare, stats?.weakShare == null ? "" : " %"),
      hint: stats?.weakSubject ? "Élèves suivis sous 50 %" : "Pas encore de matière fragile",
    },
  ];

  return (
    <section className="rounded-[28px] border border-[rgba(245,197,66,0.28)] bg-white/70 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-okapi-gold-deep">
            FUNZA · tableau école
          </p>
          <h2 className="mt-2 font-[family-name:var(--font-syne)] text-lg font-bold">
            {current?.schoolName ?? "Pilotage scolaire"}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-okapi-ink/55">
            Les indicateurs de l&apos;école s&apos;affichent ici, dans Okapi. L&apos;application FUNZA reste l&apos;espace d&apos;apprentissage.
          </p>
        </div>
        {scope === "mmc" ? (
          <a
            href="/mmc"
            className="rounded-2xl border border-[rgba(245,197,66,0.35)] bg-white/80 px-4 py-2 text-sm font-semibold text-okapi-ink/75"
          >
            Espace MMC
          </a>
        ) : null}
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-okapi-ink/45">Chargement du tableau FUNZA…</p>
      ) : scope === "locked" ? (
        <div className="mt-5 rounded-2xl bg-okapi-mist/70 px-4 py-5">
          <p className="text-sm text-okapi-ink/60">
            Ce tableau est réservé à la direction FUNZA et à MMC. Les comptes élèves, enseignants et parents travaillent dans l&apos;application, sans accès à ces chiffres.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="/school/login"
              className="okapi-gold-button rounded-2xl px-4 py-2 text-sm font-semibold"
            >
              Connexion direction
            </a>
            <a
              href="/mmc"
              className="rounded-2xl border border-[rgba(245,197,66,0.35)] bg-white/80 px-4 py-2 text-sm font-semibold text-okapi-ink/75"
            >
              Espace MMC
            </a>
          </div>
        </div>
      ) : (
        <>
          {boards.length > 1 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {boards.map((board) => (
                <button
                  key={board.schoolId}
                  type="button"
                  onClick={() => setActiveId(board.schoolId)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    board.schoolId === current?.schoolId
                      ? "bg-okapi-forest text-white"
                      : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
                  }`}
                >
                  {board.schoolName}
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {indicators.map((item) => (
              <article
                key={item.label}
                className="rounded-[24px] border border-[rgba(245,197,66,0.28)] bg-white/80 p-4"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-okapi-gold-deep">
                  {item.label}
                </p>
                <p className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl italic tracking-tight">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-okapi-ink/45">{item.hint}</p>
              </article>
            ))}
          </div>

          {stats ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {stats.subjects
                .filter((item) => item.learners > 0)
                .map((item) => (
                  <p
                    key={item.name}
                    className="rounded-2xl bg-okapi-mist/80 px-4 py-3 text-sm text-okapi-ink/75"
                  >
                    {item.name} · {item.percent} % · {item.learners} élève(s)
                  </p>
                ))}
              {stats.subjects.every((item) => item.learners === 0) ? (
                <p className="text-sm text-okapi-ink/50">
                  Aucune matière n&apos;a encore de progression enregistrée.
                </p>
              ) : null}
            </div>
          ) : null}

          <p className="mt-4 text-xs leading-relaxed text-okapi-ink/45">
            Examens blancs : {display(stats?.examAttempts)}
            {stats?.examBestAvg == null ? "" : ` · meilleure moyenne ${stats.examBestAvg} %`}.
            Ces chiffres aident à examiner la situation. Ils ne décident pas à la place des responsables.
          </p>
        </>
      )}
    </section>
  );
}
