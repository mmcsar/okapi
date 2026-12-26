"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { SchoolShell } from "@/components/school-shell";
import {
  classesForSchool,
  CLASS_ROSTER_SIZE,
  listClassRoster,
  listStudentPage,
  STUDENT_PAGE_SIZE,
  type StudentCursor,
} from "@/lib/directory";
import { useSchoolGate } from "@/lib/school-session";

function requestedClassName() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("classe") ?? "";
}

export default function StudentsPage() {
  const { school, ready } = useSchoolGate();
  const schoolId = school?.id ?? "";
  const [prefix, setPrefix] = useState("");
  const [query, setQuery] = useState("");
  const [className, setClassName] = useState(requestedClassName);
  const [cursor, setCursor] = useState<StudentCursor | null>(null);
  const [stack, setStack] = useState<Array<StudentCursor | null>>([null]);

  const classes = useMemo(() => classesForSchool(schoolId), [schoolId]);
  const activeClass = className && classes.includes(className) ? className : "";
  const classRoster = useMemo(
    () => (activeClass ? listClassRoster(schoolId, activeClass) : null),
    [schoolId, activeClass]
  );
  const page = useMemo(
    () =>
      listStudentPage({
        schoolId,
        after: cursor,
        prefix: query,
      }),
    [schoolId, cursor, query]
  );
  const rows = (classRoster?.rows ?? page.rows).filter((row) => {
    const prefix = query.trim().toLocaleLowerCase("fr");
    if (!prefix || !classRoster) return true;
    return (
      row.lastName.toLocaleLowerCase("fr").startsWith(prefix) ||
      row.firstName.toLocaleLowerCase("fr").startsWith(prefix)
    );
  });
  const totalLabel = classRoster
    ? `${classRoster.total} élèves dans ${activeClass}. Une classe en compte jusqu’à ${CLASS_ROSTER_SIZE}, affichés ensemble.`
    : `${page.total} dans cette école · ${STUDENT_PAGE_SIZE} par page. Les autres établissements ne sont pas dans cette liste.`;

  if (!ready || !school) return null;

  function search() {
    setCursor(null);
    setStack([null]);
    setQuery(prefix.trim());
  }

  function next() {
    if (!page.next) return;
    setStack((prev) => [...prev, page.next]);
    setCursor(page.next);
  }

  function previous() {
    if (stack.length <= 1) return;
    const copy = stack.slice(0, -1);
    setStack(copy);
    setCursor(copy[copy.length - 1] ?? null);
  }

  return (
    <SchoolShell school={school} title="Élèves" subtitle={totalLabel} active="students">
      <div className="space-y-5">
        <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              search();
            }}
          >
            <select
              value={activeClass}
              onChange={(event) => {
                setClassName(event.target.value);
                setCursor(null);
                setStack([null]);
              }}
              className="rounded-2xl bg-surface px-4 py-2.5 text-sm outline-none ring-1 ring-line"
            >
              <option value="">Toute l’école</option>
              {classes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <input
              value={prefix}
              onChange={(event) => setPrefix(event.target.value)}
              placeholder="Nom"
              className="rounded-2xl bg-surface px-4 py-2.5 text-sm outline-none ring-1 ring-line"
            />
            <button className="rounded-2xl bg-brand px-4 py-2.5 text-sm font-bold text-white">
              Chercher
            </button>
          </form>

        <div className="overflow-hidden rounded-3xl bg-surface shadow-[0_10px_28px_rgba(12,40,56,0.06)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand-soft text-brand-deep">
              <tr>
                <th className="px-5 py-3 font-bold">Élève</th>
                <th className="px-5 py-3 font-bold">Classe</th>
                <th className="px-5 py-3 font-bold">Matricule</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="px-5 py-6 text-muted" colSpan={3}>
                    Aucun élève sur cette page.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="px-5 py-4 font-semibold">
                      <Link href={`/school/students/${row.id}`} className="hover:text-brand">
                        {row.lastName} {row.firstName}
                      </Link>
                    </td>
                    <td className="px-5 py-4 text-muted">{row.className}</td>
                    <td className="px-5 py-4">{row.number}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-sm text-muted">{rows.length} affichés</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={previous}
              disabled={Boolean(classRoster) || stack.length <= 1}
              className="rounded-2xl bg-surface px-4 py-2 text-sm font-bold text-brand-deep ring-1 ring-line disabled:opacity-40"
            >
              Précédent
            </button>
            <button
              type="button"
              onClick={next}
              disabled={Boolean(classRoster) || !page.next}
              className="rounded-2xl bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              Suivant
            </button>
          </div>
        </div>
      </div>
    </SchoolShell>
  );
}
