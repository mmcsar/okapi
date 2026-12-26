"use client";

import { SchoolShell, type Active } from "@/components/school-shell";
import { appDesk } from "@/lib/app-sync";
import { schoolOverview } from "@/lib/directory";
import { useSchoolGate } from "@/lib/school-session";

type OfficeKind =
  | "establishments"
  | "teachers"
  | "classes"
  | "finance"
  | "exams"
  | "parents"
  | "analytics"
  | "settings";

const copy: Record<OfficeKind, { title: string; subtitle: string; active: Active }> = {
  establishments: {
    title: "Établissements",
    subtitle: "L’école ouverte dans cette session. Les autres établissements restent séparés.",
    active: "establishments",
  },
  teachers: {
    title: "Enseignants",
    subtitle: "Le personnel qui enseigne dans cette école.",
    active: "teachers",
  },
  classes: {
    title: "Classes & cours",
    subtitle: "Les classes, et les matières déjà publiées dans l’application.",
    active: "classes",
  },
  finance: {
    title: "Finances",
    subtitle: "Frais scolaires et paiements de cette école.",
    active: "finance",
  },
  exams: {
    title: "Examens",
    subtitle: "Notes et évaluations du trimestre en cours.",
    active: "exams",
  },
  parents: {
    title: "Parents",
    subtitle: "Les familles reliées à l’application pour cette école.",
    active: "parents",
  },
  analytics: {
    title: "Rapports",
    subtitle: "Effectifs, présences et cartes de cette école.",
    active: "analytics",
  },
  settings: {
    title: "Paramètres",
    subtitle: "La configuration de l’espace direction.",
    active: "settings",
  },
};

const staff: Record<string, Array<{ name: string; role: string; detail: string }>> = {
  "sj-lushi": [
    { name: "Mme Kasongo", role: "Titulaire", detail: "2e Maternelle" },
    { name: "M. Kalala", role: "Titulaire", detail: "4e Primaire" },
    { name: "Mme Ilunga", role: "Mathématiques", detail: "2e Secondaire A" },
    { name: "Mme Mwamba", role: "Français", detail: "2e Secondaire A" },
    { name: "M. Kabongo", role: "Sciences", detail: "2e Secondaire A" },
  ],
  "mk-kamp": [{ name: "Mme Kalombo", role: "Titulaire", detail: "3e Primaire" }],
};

const families: Record<string, Array<{ name: string; children: string; phone: string }>> = {
  "sj-lushi": [{ name: "Parent Mutombo", children: "Naomie, Joël et Grâce", phone: "097 000 0000" }],
  "mk-kamp": [],
};

export function SchoolOffice({ kind }: { kind: OfficeKind }) {
  const { school, ready } = useSchoolGate();

  if (!ready || !school) return null;
  const page = copy[kind];
  const overview = schoolOverview(school.id);
  const desk = appDesk(school.id);

  return (
    <SchoolShell school={school} title={page.title} subtitle={page.subtitle} active={page.active}>
      {kind === "establishments" ? (
        <article className="max-w-xl rounded-3xl bg-white p-6 ring-1 ring-line">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">École ouverte</p>
          <h2 className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl">{school.name}</h2>
          <p className="mt-1 text-sm text-muted">{school.city} · Haut-Katanga</p>
          <p className="mt-4 text-sm">
            Maternelle jusqu’au secondaire · {overview.total} élève{overview.total > 1 ? "s" : ""} · {overview.classes.length} classe{overview.classes.length > 1 ? "s" : ""}
          </p>
        </article>
      ) : null}

      {kind === "teachers" ? <Rows rows={(staff[school.id] ?? []).map((person) => ({ title: person.name, meta: `${person.role} · ${person.detail}` }))} empty="Aucun enseignant n’est encore affecté à cette école." /> : null}

      {kind === "classes" ? (
        <div className="space-y-3">
          {overview.classes.map((item) => (
            <article key={item.name} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
              <p className="font-[family-name:var(--font-fraunces)] text-2xl">{item.name}</p>
              <p className="mt-1 text-sm text-muted">
                {item.total} élève{item.total > 1 ? "s" : ""} · {item.cycle}
              </p>
              {item.name === "2e Secondaire A" && desk.timetable.length ? (
                <p className="mt-3 text-sm">Matières publiées : {desk.timetable.map((slot) => slot.subject).join(", ")}</p>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {kind === "finance" ? (
        <Rows rows={[]} empty="Aucun frais ni paiement n’est publié pour cette école." />
      ) : null}

      {kind === "exams" ? (
        desk.marks.length ? (
          <Rows rows={desk.marks.map((row) => ({ title: row.label, meta: `${row.score} / ${row.weight} · ${desk.bulletin?.name ?? ""}` }))} empty="" />
        ) : (
          <Rows rows={[]} empty="Aucune évaluation du secondaire pour cette école." />
        )
      ) : null}

      {kind === "parents" ? (
        <Rows rows={(families[school.id] ?? []).map((family) => ({ title: family.name, meta: `${family.children} · ${family.phone}` }))} empty="Aucun parent n’est relié à l’application pour cette école." />
      ) : null}

      {kind === "analytics" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Élèves", String(overview.total)],
            ["Classes", String(overview.classes.length)],
            ["Arrivées", String(desk.presence.arrived)],
            ["Encore à l’école", String(desk.presence.still)],
          ].map(([label, value]) => (
            <article key={label} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
              <p className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-brand-deep">{value}</p>
            </article>
          ))}
        </div>
      ) : null}

      {kind === "settings" ? (
        <article className="max-w-xl rounded-3xl bg-white p-6 ring-1 ring-line">
          <p className="text-sm"><span className="text-muted">École</span> · {school.name}</p>
          <p className="mt-2 text-sm"><span className="text-muted">Ville</span> · {school.city}</p>
          <p className="mt-2 text-sm"><span className="text-muted">Cycles</span> · Maternelle, primaire et secondaire</p>
          <p className="mt-2 text-sm"><span className="text-muted">Session</span> · Direction</p>
        </article>
      ) : null}
    </SchoolShell>
  );
}

function Rows({ rows, empty }: { rows: Array<{ title: string; meta: string }>; empty: string }) {
  if (!rows.length) {
    return <p className="rounded-3xl bg-white px-6 py-8 text-sm text-muted ring-1 ring-line">{empty}</p>;
  }
  return (
    <ul className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      {rows.map((row) => (
        <li key={row.title + row.meta} className="border-t border-line px-6 py-4 first:border-t-0">
          <p className="text-sm font-semibold">{row.title}</p>
          <p className="mt-1 text-sm text-muted">{row.meta}</p>
        </li>
      ))}
    </ul>
  );
}
