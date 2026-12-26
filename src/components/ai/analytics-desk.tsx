"use client";

import { useEffect, useState } from "react";

import { accountProfile, useFunzaAccount } from "@/lib/ai/account";
import { askFunzaAi } from "@/lib/ai/client";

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

function display(value: string | number | null | undefined, suffix = "") {
  if (value === null || value === undefined || value === "") return "—";
  return `${value}${suffix}`;
}

export function AnalyticsDesk() {
  const { account } = useFunzaAccount();
  const [insight, setInsight] = useState("Analyse en cours...");
  const [stats, setStats] = useState<SchoolPilotage | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!account) return;
    let alive = true;
    fetch("/api/ai/analytics", { credentials: "include" })
      .then(async (response) => {
        const data = (await response.json()) as { analytics?: SchoolPilotage; error?: string };
        if (!response.ok || !data.analytics) throw new Error(data.error || "Indicateurs indisponibles.");
        if (!alive) return;
        setStats(data.analytics);
        const weak = data.analytics.weakSubject
          ? `La matière la plus fragile est ${data.analytics.weakSubject}.`
          : "Pas encore assez de traces pour nommer une matière fragile.";
        return askFunzaAi({
          module: "analytics",
          action: "insight",
          message: `Analyse les indicateurs réels de l'école. ${weak}`,
          profile: accountProfile(account),
        });
      })
      .then((reply) => {
        if (!alive || !reply) return;
        setInsight([reply.reply, ...(reply.steps ?? [])].join(" "));
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const text = err instanceof Error ? err.message : "Indicateurs indisponibles.";
        setError(text);
        setInsight("Les indicateurs réels n'ont pas pu être chargés. Aucun chiffre de démonstration n'est affiché.");
      });
    return () => {
      alive = false;
    };
  }, [account]);

  const indicators = [
    {
      label: "Progression",
      value: display(stats?.avgProgress, stats?.avgProgress === null || stats?.avgProgress === undefined ? "" : " %"),
      hint: stats ? `${stats.learners} apprenant(s) avec activité` : "Chargement des progressions",
    },
    {
      label: "Présences",
      value: display(stats?.presenceRate, stats?.presenceRate === null || stats?.presenceRate === undefined ? "" : " %"),
      hint: stats?.presenceHint ?? "Pointages de l'école",
    },
    {
      label: stats?.weakSubject ?? "Matière fragile",
      value: display(stats?.weakShare, stats?.weakShare === null || stats?.weakShare === undefined ? "" : " %"),
      hint: stats?.weakSubject ? "Élèves suivis sous 50 %" : "Pas encore de matière fragile",
    },
    {
      label: "Examens",
      value: display(stats?.examAttempts),
      hint: stats?.examBestAvg === null || stats?.examBestAvg === undefined ? "Aucun examen blanc enregistré" : `Meilleure moyenne ${stats.examBestAvg} %`,
    },
  ];

  return (
    <div className="space-y-4">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {indicators.map((item) => (
          <article key={item.label} className="rounded-3xl bg-white p-5 ring-1 ring-line">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{item.label}</p>
            <p className="mt-3 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{item.value}</p>
            <p className="mt-2 text-sm text-muted">{item.hint}</p>
          </article>
        ))}
      </section>

      {stats ? (
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Matières suivies</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {stats.subjects
              .filter((item) => item.learners > 0)
              .map((item) => (
                <p key={item.name} className="rounded-2xl bg-[#f4f7fb] px-4 py-3 text-sm">
                  {item.name} · {item.percent} % · {item.learners} élève(s)
                </p>
              ))}
            {stats.subjects.every((item) => item.learners === 0) ? (
              <p className="text-sm text-muted">Aucune matière n&apos;a encore de progression enregistrée.</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Signal pédagogique</h2>
        <p className="mt-3 text-sm leading-relaxed">{insight}</p>
        {error ? <p className="mt-3 text-sm text-[#9a3412]">{error}</p> : null}
        <p className="mt-4 rounded-2xl bg-[#fff6e0] px-4 py-3 text-sm">
          L&apos;IA fournit des indicateurs à examiner. Elle ne décide pas qu&apos;un élève échoue ni qu&apos;un enseignant est mauvais.
        </p>
      </section>
    </div>
  );
}
