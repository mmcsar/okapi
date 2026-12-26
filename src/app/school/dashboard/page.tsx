"use client";

import Link from "next/link";
import { type ReactNode } from "react";

import { SchoolShell } from "@/components/school-shell";
import { appDesk } from "@/lib/app-sync";
import { schoolOverview } from "@/lib/directory";
import { presenceEvents } from "@/lib/presence";
import { useSchoolGate } from "@/lib/school-session";

const months = [
  { label: "Sept.", value: 180 },
  { label: "Oct.", value: 210 },
  { label: "Nov.", value: 260 },
  { label: "Déc.", value: 310 },
];

const receipts = [
  { label: "Minerval", value: 42000 },
  { label: "Tenue", value: 18000 },
  { label: "Cantine", value: 15000 },
];

export default function SchoolDashboardPage() {
  const { school, ready } = useSchoolGate();

  if (!ready || !school) return null;

  const overview = schoolOverview(school.id);
  const desk = appDesk(school.id);
  const events = presenceEvents(school.id);
  const withoutCard = Math.max(0, overview.total - desk.presence.cards);
  const widest = Math.max(...overview.classes.map((item) => item.total), 1);
  const tallest = Math.max(...months.map((item) => item.value));

  const cards = [
    { label: "Total élèves", value: "2 450" },
    { label: "Enseignants", value: "125" },
    { label: "Présence aujourd’hui", value: "94 %" },
    { label: "Frais collectés", value: "75 000 $" },
  ];

  const alerts = [
    withoutCard > 0 ? `${withoutCard} élèves de cette école attendent une carte FUNZA.` : "Toutes les cartes de cette école sont attribuées.",
    desk.pending > 0 ? `${desk.pending} devoirs sont encore ouverts dans l’application.` : "Aucun devoir ouvert.",
    "Aucun frais n’est encore publié dans le dossier de cette école.",
  ];

  return (
    <SchoolShell
      school={school}
      title="Vue générale"
      subtitle="Statistiques et activités. Les quatre grandes cartes sont un exemple de démonstration."
      active="overview"
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <article key={card.label} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{card.label}</p>
            <p className="mt-3 font-[family-name:var(--font-fraunces)] text-4xl tracking-tight text-brand-deep">
              {card.value}
            </p>
          </article>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Évolution des inscriptions" note="Exemple de démonstration">
          <div className="flex h-40 items-end gap-4">
            {months.map((month) => (
              <div key={month.label} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-32 w-full items-end">
                  <div className="w-full rounded-t-xl bg-brand" style={{ height: `${(month.value / tallest) * 100}%` }} />
                </div>
                <p className="text-xs text-muted">{month.label}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Statistiques de présence" note="Exemple de démonstration · 94 %">
          <div className="h-3 overflow-hidden rounded-full bg-line">
            <div className="h-full w-[94%] rounded-full bg-brand" />
          </div>
          <p className="mt-4 text-sm text-muted">Présents 94 % · absents 6 % sur l’exemple du jour.</p>
          <p className="mt-2 text-sm">
            Cette école, {desk.dayLabel} : {desk.presence.arrived} arrivées, {desk.presence.still} encore à l’école, {desk.presence.left} {desk.presence.left > 1 ? "départs" : "départ"}.
          </p>
        </Panel>

        <Panel title="Recettes scolaires" note="Exemple de démonstration · 75 000 $">
          <ul className="space-y-3">
            {receipts.map((row) => (
              <li key={row.label}>
                <div className="flex justify-between text-sm">
                  <span>{row.label}</span>
                  <span className="font-semibold text-brand-deep">{row.value.toLocaleString("fr-FR")} $</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(row.value / 42000) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Répartition par classe" note="Élèves de cette école seulement">
          <ul className="space-y-3">
            {overview.classes.map((item) => (
              <li key={item.name}>
                <div className="flex justify-between text-sm">
                  <Link href={`/school/students?classe=${encodeURIComponent(item.name)}`} className="font-semibold">
                    {item.name}
                  </Link>
                  <span className="text-muted">{item.total}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(item.total / widest) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Activités récentes" note={school.name}>
          <ul>
            {events.map((event) => (
              <li key={event.id} className="border-t border-line py-3 first:border-t-0 first:pt-0">
                <p className="text-sm font-semibold">
                  {event.direction === "in" ? "Arrivée" : "Départ"} · {event.time}
                </p>
                <p className="text-sm text-muted">
                  {event.name} · {event.className}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Alertes administratives" note={school.name}>
          <ul className="space-y-3">
            {alerts.map((alert) => (
              <li key={alert} className="rounded-2xl bg-[#f5f6f7] px-4 py-3 text-sm">
                {alert}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </SchoolShell>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">{title}</h2>
      <p className="mt-1 text-xs text-muted">{note}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}
