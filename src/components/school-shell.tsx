"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useFunzaSchoolGate } from "@/lib/school-access";
import type { SchoolSession } from "@/lib/school-session";

export type Active =
  | "overview"
  | "establishments"
  | "students"
  | "teachers"
  | "classes"
  | "presence"
  | "finance"
  | "exams"
  | "bulletins"
  | "cards"
  | "parents"
  | "communication"
  | "analytics"
  | "teacher-ai"
  | "settings";

const items: Array<{ href: string; label: string; active: Active; icon: ReactNode }> = [
  { href: "/school/dashboard", label: "Vue générale", active: "overview", icon: <House /> },
  { href: "/school/establishments", label: "Établissements", active: "establishments", icon: <School /> },
  { href: "/school/students", label: "Élèves", active: "students", icon: <Users /> },
  { href: "/school/teachers", label: "Enseignants", active: "teachers", icon: <Person /> },
  { href: "/school/classes", label: "Classes & cours", active: "classes", icon: <Book /> },
  { href: "/school/presence", label: "Présences", active: "presence", icon: <Calendar /> },
  { href: "/school/finance", label: "Finances", active: "finance", icon: <Card /> },
  { href: "/school/exams", label: "Examens", active: "exams", icon: <Pen /> },
  { href: "/school/reports", label: "Bulletins", active: "bulletins", icon: <Chart /> },
  { href: "/school/cards", label: "Cartes FUNZA", active: "cards", icon: <Badge /> },
  { href: "/school/parents", label: "Parents", active: "parents", icon: <Family /> },
  { href: "/school/communication", label: "Communication", active: "communication", icon: <Megaphone /> },
  { href: "/school/analytics", label: "FUNZA Pilotage", active: "analytics", icon: <Trend /> },
  { href: "/ai/teacher", label: "FUNZA Enseignant", active: "teacher-ai", icon: <Book /> },
  { href: "/school/settings", label: "Paramètres", active: "settings", icon: <Gear /> },
];

export function SchoolShell({
  school,
  title,
  subtitle,
  active,
  children,
}: {
  school: SchoolSession;
  title: string;
  subtitle?: string;
  active: Active;
  children: ReactNode;
}) {
  const { allowed } = useFunzaSchoolGate();
  if (!allowed) return null;

  return (
    <div className="min-h-screen bg-[#f5f6f7] text-foreground lg:grid lg:grid-cols-[272px_1fr]">
      <aside className="flex flex-col border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="px-5 pb-4 pt-6">
          <img src="/ai/logo.png" alt="FUNZA AI" className="h-14 w-auto object-contain" />
          <p className="mt-3 font-[family-name:var(--font-fraunces)] text-xl leading-tight">{school.name}</p>
          <p className="mt-1 text-sm text-muted">{school.city}</p>
        </div>
        <nav className="flex-1 px-3 pb-4">
          {items.map((item) => {
            const current = item.active === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`mb-0.5 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${
                  current
                    ? "bg-brand-soft font-semibold text-brand-deep"
                    : "font-medium text-foreground/80 hover:bg-[#f5f6f7]"
                }`}
              >
                <span className={current ? "text-brand" : "text-muted"}>{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line px-3 py-3">
          <Link
            href="/school/login"
            className="block rounded-xl px-3 py-2 text-sm font-medium text-muted hover:bg-[#f5f6f7]"
          >
            Quitter
          </Link>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="px-6 pb-2 pt-8 sm:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">Espace direction</p>
          <h1 className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">{subtitle}</p> : null}
        </header>
        <div className="space-y-8 px-6 py-6 sm:px-10 sm:pb-12">{children}</div>
      </div>
    </div>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

function House() {
  return (
    <Glyph>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
    </Glyph>
  );
}
function School() {
  return (
    <Glyph>
      <path d="M3 10 12 4l9 6" />
      <path d="M5 10v8h14v-8" />
      <path d="M10 18v-4h4v4" />
    </Glyph>
  );
}
function Users() {
  return (
    <Glyph>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M16 19a4.5 4.5 0 0 1 4.5-4" />
    </Glyph>
  );
}
function Person() {
  return (
    <Glyph>
      <circle cx="12" cy="8" r="3" />
      <path d="M5 19a7 7 0 0 1 14 0" />
    </Glyph>
  );
}
function Book() {
  return (
    <Glyph>
      <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H20v16H7.5A2.5 2.5 0 0 0 5 21.5z" />
      <path d="M5 5.5V21" />
    </Glyph>
  );
}
function Calendar() {
  return (
    <Glyph>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </Glyph>
  );
}
function Card() {
  return (
    <Glyph>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18" />
    </Glyph>
  );
}
function Pen() {
  return (
    <Glyph>
      <path d="M4 20h4l11-11-4-4L4 16z" />
      <path d="m13 7 4 4" />
    </Glyph>
  );
}
function Chart() {
  return (
    <Glyph>
      <path d="M5 19V5" />
      <path d="M5 19h14" />
      <path d="M9 15v-4M13 15V8M17 15v-6" />
    </Glyph>
  );
}
function Badge() {
  return (
    <Glyph>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="8" cy="12" r="1.6" />
      <path d="M12 10h6M12 14h4" />
    </Glyph>
  );
}
function Family() {
  return (
    <Glyph>
      <circle cx="8" cy="8" r="2.2" />
      <circle cx="16" cy="8" r="2.2" />
      <circle cx="12" cy="12" r="2" />
      <path d="M3.5 19a4.5 4.5 0 0 1 8-2.6M12.5 16.4a4.5 4.5 0 0 1 8 2.6" />
    </Glyph>
  );
}
function Megaphone() {
  return (
    <Glyph>
      <path d="M4 10v4h3l7 4V6L7 10z" />
      <path d="M16 9.5a3 3 0 0 1 0 5" />
    </Glyph>
  );
}
function Trend() {
  return (
    <Glyph>
      <path d="M4 16l5-5 3 3 7-7" />
      <path d="M14 7h5v5" />
    </Glyph>
  );
}
function Gear() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
    </Glyph>
  );
}
