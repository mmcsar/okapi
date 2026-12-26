"use client";

import Link from "next/link";
import { useState } from "react";

type Inspection = "Visitée" | "À visiter" | "Signalée";

type SchoolRow = {
  id: string;
  name: string;
  place: string;
  cycles: string;
  inspection: Inspection;
};

const startSchools: SchoolRow[] = [
  { id: "sj", name: "École Saint Joseph", place: "Lubumbashi", cycles: "Maternelle · Primaire · Secondaire", inspection: "Visitée" },
  { id: "mk", name: "Collège Mwanga", place: "Kampemba", cycles: "Primaire", inspection: "À visiter" },
  { id: "kt", name: "Institut Katuba", place: "Katuba", cycles: "Secondaire", inspection: "Signalée" },
];

const places = [
  { name: "Lubumbashi", schools: 1600, students: 1512000 },
  { name: "Kampemba", schools: 734, students: 666000 },
  { name: "Katuba", schools: 500, students: 396000 },
  { name: "Kenya", schools: 400, students: 331200 },
  { name: "Likasi", schools: 933, students: 864000 },
  { name: "Kipushi", schools: 333, students: 298800 },
  { name: "Autres territoires", schools: 520, students: 480000 },
];

export default function MinistryPage() {
  const [schools, setSchools] = useState(startSchools);
  const [notes, setNotes] = useState<string[]>([]);
  const widest = Math.max(...places.map((place) => place.students));

  function noteVisit(school: SchoolRow) {
    if (school.inspection === "Visitée") return;
    setSchools((prev) =>
      prev.map((row) => (row.id === school.id ? { ...row, inspection: "Visitée" } : row))
    );
    setNotes((prev) => [`Inspection notée · ${school.name} · ${school.place}`, ...prev]);
  }

  const indicators = [
    ["Établissements sous tutelle", "Plus de 5 000"],
    ["Élèves de la province", "Plus de 4 500 000"],
    ["Présence du jour", "94 %"],
  ];

  return (
    <div className="min-h-screen bg-[#f5f6f7] text-foreground">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[12px] font-semibold tracking-[0.22em] text-brand">HAUT-KATANGA</p>
            <h1 className="mt-1 font-[family-name:var(--font-fraunces)] text-3xl">
              Ministère de l’Éducation
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/mmc" className="text-sm font-semibold text-brand">
              MMC SARL
            </Link>
            <Link href="/" className="text-sm font-semibold text-muted">
              Retour
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <p className="max-w-2xl text-sm text-muted">
          Tutelle du Haut-Katanga : plus de 5 000 établissements et plus de 4 500 000 élèves. Le ministère voit les établissements, pas le dossier d’un élève. Chaque école ne voit que ses propres données. Les abonnements restent chez MMC SARL.
        </p>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {indicators.map(([label, value]) => (
            <article key={label} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
              <p className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-brand-deep">{value}</p>
            </article>
          ))}
        </section>

        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Répartition dans la province</h2>
          <p className="mt-1 text-xs text-muted">
            Répartition indicative. Le total provincial dépasse 5 000 établissements et 4 500 000 élèves.
          </p>
          <ul className="mt-5 space-y-3">
            {places.map((place) => (
              <li key={place.name}>
                <div className="flex justify-between text-sm">
                  <span className="font-semibold">{place.name}</span>
                  <span className="text-muted">
                    {place.schools} écoles · {place.students.toLocaleString("fr-FR")} élèves
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${(place.students / widest) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          <div className="flex items-center justify-between px-6 py-4">
            <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Établissements sous tutelle</h2>
            <p className="max-w-xs text-right text-xs text-muted">Plus de 5 000 dans la province. Trois sont ouverts dans cette démonstration.</p>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-6 py-2 font-medium">École</th>
                <th className="px-6 py-2 font-medium">Lieu</th>
                <th className="px-6 py-2 font-medium">Cycles</th>
                <th className="px-6 py-2 font-medium">Inspection</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((school) => (
                <tr key={school.id} className="border-t border-line">
                  <td className="px-6 py-4 font-semibold">{school.name}</td>
                  <td className="px-6 py-4 text-muted">{school.place}</td>
                  <td className="px-6 py-4">{school.cycles}</td>
                  <td className="px-6 py-4">
                    {school.inspection === "Visitée" ? (
                      <span className="font-semibold text-brand-deep">Visitée</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => noteVisit(school)}
                        className="font-semibold text-brand"
                      >
                        {school.inspection} · noter la visite
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="grid gap-4 lg:grid-cols-3">
          <article className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-[family-name:var(--font-fraunces)] text-xl">Présences</h2>
            <p className="mt-3 font-[family-name:var(--font-fraunces)] text-3xl text-brand-deep">94 %</p>
            <p className="mt-2 text-sm text-muted">
              Exemple du jour pour la province. Le directeur ne consulte que les présences de son école.
            </p>
          </article>
          <article className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-[family-name:var(--font-fraunces)] text-xl">Examens</h2>
            <p className="mt-3 text-sm">TENAFEP · fin du primaire</p>
            <p className="mt-1 text-sm">Examen d’État · fin du secondaire</p>
            <p className="mt-2 text-sm text-muted">Les notes d’un élève restent dans son établissement.</p>
          </article>
          <article className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-[family-name:var(--font-fraunces)] text-xl">Inspections</h2>
            <p className="mt-3 text-sm">
              Les visites se notent sur les établissements affichés. La province en compte plus de 5 000.
            </p>
            <p className="mt-2 text-sm text-muted">Une visite notée ici ne change pas l’abonnement MMC.</p>
          </article>
        </div>

        {notes.length > 0 ? (
          <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Activité du ministère</h2>
            <ul className="mt-4 divide-y divide-line text-sm">
              {notes.map((note) => (
                <li key={note} className="py-3">
                  {note}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
