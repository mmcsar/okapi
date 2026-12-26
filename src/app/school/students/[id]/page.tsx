"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useParams } from "next/navigation";

import { SchoolShell } from "@/components/school-shell";
import { appDesk } from "@/lib/app-sync";
import { findStudent } from "@/lib/directory";
import { tapsForSchool } from "@/lib/presence";
import { useSchoolGate } from "@/lib/school-session";

const cards: Record<string, { number: string; uid: string }> = {
  "sj-lushi:naomie": { number: "SJ-PVC-1042", uid: "04:A1:22:10:80" },
  "sj-lushi:joel": { number: "SJ-PVC-1043", uid: "04:B2:33:21:91" },
  "sj-lushi:sj-lushi-sec-001": { number: "SJ-PVC-2001", uid: "04:C3:44:32:02" },
  "mk-kamp:amina": { number: "MK-PVC-2201", uid: "04:D4:55:43:13" },
};

const parents: Record<string, string> = {
  "sj-lushi:naomie": "Parent Mutombo · 097 000 0000",
  "sj-lushi:joel": "Parent Mutombo · 097 000 0000",
  "sj-lushi:sj-lushi-sec-001": "Parent Mutombo · 097 000 0000",
};

function initials(first: string, last: string) {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export default function StudentFilePage() {
  return (
    <Suspense fallback={null}>
      <StudentFile />
    </Suspense>
  );
}

function StudentFile() {
  const params = useParams<{ id: string }>();
  const studentId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { school, ready } = useSchoolGate();

  if (!ready || !school) return null;
  const student = findStudent(school.id, studentId ?? "");
  if (!student) {
    return (
      <SchoolShell school={school} title="Dossier élève" subtitle="Cet élève n’est pas dans cette école." active="students">
        <Link href="/school/students" className="text-sm font-semibold text-brand">
          Retour aux élèves
        </Link>
      </SchoolShell>
    );
  }

  const desk = appDesk(school.id);
  const tap = tapsForSchool(school.id).find((item) => item.studentId === student.id);
  const card = cards[`${school.id}:${student.id}`];
  const parent = parents[`${school.id}:${student.id}`];
  const bulletin = desk.bulletin?.name === `${student.firstName} ${student.lastName}` ? desk.bulletin : null;

  const fields = [
    ["Nom", student.lastName],
    ["Postnom", "—"],
    ["Prénom", student.firstName],
    ["Matricule FUNZA", student.number],
    ["Établissement", school.name],
    ["Classe", student.className],
    ["Promotion", "2026-2027"],
    ["Parents", parent ?? "Aucun parent relié"],
    ["Historique scolaire", `${student.className} · année 2026-2027`],
    ["Paiements", "Aucun paiement enregistré"],
    ["Présences", tap ? `Arrivée ${tap.arrivedAt}${tap.leftAt ? ` · départ ${tap.leftAt}` : " · encore à l’école"}` : "Aucune lecture de carte"],
    ["Résultats", bulletin ? bulletin.score : "Aucun bulletin publié"],
    ["Carte RFID", card ? `${card.number} · ${card.uid}` : "Aucune carte attribuée"],
  ];

  return (
    <SchoolShell
      school={school}
      title={`${student.lastName} ${student.firstName}`}
      subtitle="Dossier numérique. Une identité scolaire pour cet élève, dans cette école seulement."
      active="students"
    >
      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <article className="flex flex-col items-center rounded-3xl bg-white p-6 ring-1 ring-line">
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-soft font-[family-name:var(--font-fraunces)] text-3xl text-brand-deep">
            {initials(student.firstName, student.lastName)}
          </span>
          <p className="mt-4 text-center text-sm text-muted">Photo d’identité</p>
          <Link href="/school/students" className="mt-4 text-sm font-semibold text-brand">
            Tous les élèves
          </Link>
        </article>
        <ul className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {fields.map(([label, value]) => (
            <li key={label} className="grid gap-1 border-t border-line px-6 py-4 first:border-t-0 sm:grid-cols-[180px_1fr]">
              <p className="text-sm text-muted">{label}</p>
              <p className="text-sm font-semibold">{value}</p>
            </li>
          ))}
        </ul>
      </div>
    </SchoolShell>
  );
}
