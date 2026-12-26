"use client";

import { SchoolShell, type Active } from "@/components/school-shell";
import { appDesk } from "@/lib/app-sync";
import { presenceEvents } from "@/lib/presence";
import { useSchoolGate } from "@/lib/school-session";

export type DeskKind = "maternelle" | "presence" | "homework" | "messages" | "timetable" | "reports";

const titles: Record<DeskKind, { title: string; subtitle: string }> = {
  maternelle: {
    title: "Maternelle",
    subtitle: "Arrivée, départ et classe, les mêmes que dans l’application parent.",
  },
  presence: {
    title: "Présences",
    subtitle: "Suivi des présences RFID de cette école.",
  },
  homework: {
    title: "Devoirs",
    subtitle: "Le travail à rendre que les parents voient dans l’application.",
  },
  messages: {
    title: "Messages",
    subtitle: "L’échange entre l’enseignant et le parent.",
  },
  timetable: {
    title: "Emploi du temps",
    subtitle: "Les cours du jour affichés dans l’application.",
  },
  reports: {
    title: "Bulletins",
    subtitle: "Le bulletin que la famille consulte dans l’application.",
  },
};

const menuActive: Record<DeskKind, Active> = {
  maternelle: "presence",
  presence: "presence",
  homework: "exams",
  messages: "communication",
  timetable: "classes",
  reports: "bulletins",
};

export function SchoolDesk({ kind }: { kind: DeskKind }) {
  const { school, ready } = useSchoolGate();

  if (!ready || !school) return null;
  const desk = appDesk(school.id);
  const copy = titles[kind];

  return (
    <SchoolShell school={school} title={copy.title} subtitle={copy.subtitle} active={menuActive[kind]}>
      {kind === "maternelle" ? <Kinder desk={desk} /> : null}
      {kind === "presence" ? <Presence schoolId={school.id} dayLabel={desk.dayLabel} /> : null}
      {kind === "homework" ? <Homework items={desk.homework} /> : null}
      {kind === "messages" ? <Messages items={desk.messages} /> : null}
      {kind === "timetable" ? <Timetable slots={desk.timetable} /> : null}
      {kind === "reports" ? <Bulletin desk={desk} /> : null}
    </SchoolShell>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-3xl bg-white px-6 py-8 text-sm text-muted ring-1 ring-line">{text}</p>;
}

function Kinder({ desk }: { desk: ReturnType<typeof appDesk> }) {
  if (!desk.kinder.length) {
    return <Empty text="Cette école n’a pas d’élève en maternelle sur les comptes reliés à l’application." />;
  }
  return (
    <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <p className="border-b border-line px-6 py-4 font-[family-name:var(--font-fraunces)] text-xl">
        {desk.kinderChild} · {desk.kinderClass}
      </p>
      <ul>
        {desk.kinder.map((day) => (
          <li key={day.id} className="grid gap-1 border-t border-line px-4 py-3 sm:grid-cols-[140px_1fr]">
            <p className="text-sm font-bold">
              {day.dayLabel} · {day.dateLabel}
            </p>
            <p className="text-sm text-muted">
              {day.status === "absent"
                ? "Absent"
                : `Arrivée ${day.arrivedAt} · ${day.droppedBy} · Départ ${day.leftAt} · ${day.pickedBy}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Presence({ schoolId, dayLabel }: { schoolId: string; dayLabel: string }) {
  const events = presenceEvents(schoolId);
  if (!events.length) return <Empty text="Aucune carte lue pour cette école." />;
  return (
    <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <p className="border-b border-line px-6 py-4 font-[family-name:var(--font-fraunces)] text-xl">{dayLabel}</p>
      <ul>
        {events.map((event) => (
          <li key={event.id} className="border-t border-line px-4 py-3">
            <p className="text-sm font-bold">
              {event.direction === "in" ? "Arrivée" : "Départ"} · {event.time}
            </p>
            <p className="text-sm text-muted">
              {event.name} · {event.className}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Homework({ items }: { items: ReturnType<typeof appDesk>["homework"] }) {
  if (!items.length) {
    return <Empty text="Aucun devoir de cette école n’est envoyé dans l’application." />;
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
          <p className="text-xs font-bold uppercase tracking-wide text-[#3b6fd4]">{item.subject}</p>
          <p className="mt-1 text-sm font-bold">{item.title}</p>
          <p className="mt-1 text-sm text-muted">
            {item.student} · {item.className} · {item.due} · {item.done ? "Terminé" : "À rendre"}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Messages({ items }: { items: ReturnType<typeof appDesk>["messages"] }) {
  if (!items.length) {
    return <Empty text="Aucun message entre cette école et les parents." />;
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
          <p className="text-sm font-bold">
            {item.from} · {item.time}
          </p>
          <p className="mt-1 text-sm">{item.text}</p>
          <p className="mt-1 text-xs text-muted">Au sujet de {item.about}</p>
        </li>
      ))}
    </ul>
  );
}

function Timetable({ slots }: { slots: ReturnType<typeof appDesk>["timetable"] }) {
  if (!slots.length) {
    return <Empty text="Aucun cours du jour n’est publié pour cette école dans l’application." />;
  }
  return (
    <ul className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      {slots.map((slot) => (
        <li key={slot.id} className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 first:border-0">
          <div>
            <p className="text-sm font-bold">
              {slot.subject}
              {slot.now ? " · en cours" : ""}
            </p>
            <p className="text-sm text-muted">
              {slot.teacher} · {slot.room} · {slot.className}
            </p>
          </div>
          <p className="text-sm font-semibold text-brand-deep">
            {slot.start}–{slot.end}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Bulletin({ desk }: { desk: ReturnType<typeof appDesk> }) {
  if (!desk.bulletin) {
    return <Empty text="Le bulletin de cette école ne contient pas d’élève du secondaire." />;
  }
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white px-6 py-6 ring-1 ring-line">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">1er trimestre</p>
        <p className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl">{desk.bulletin.name}</p>
        <p className="text-sm text-muted">{desk.bulletin.className}</p>
        <p className="mt-4 font-[family-name:var(--font-fraunces)] text-5xl tracking-tight text-brand-deep">{desk.bulletin.score}</p>
        <p className="text-sm text-muted">
          Total interne {desk.markTotal} / {desk.markMax}
        </p>
      </div>
      <ul className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
        {desk.marks.map((row) => (
          <li key={row.label} className="flex items-center justify-between border-t border-line px-4 py-3 first:border-0">
            <p className="text-sm font-bold">{row.label}</p>
            <p className="text-sm text-muted">
              {row.score} / {row.weight}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
