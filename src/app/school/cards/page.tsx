"use client";

import { FormEvent, useMemo, useState } from "react";

import { SchoolShell } from "@/components/school-shell";
import { useSchoolGate } from "@/lib/school-session";

type GateCard = {
  id: string;
  schoolId: string;
  name: string;
  className: string;
  number: string;
  matricule: string;
  nfcUid: string;
};

type Pass = {
  id: string;
  cardId: string;
  name: string;
  className: string;
  direction: "in" | "out";
  time: string;
};

const CARDS: GateCard[] = [
  { id: "naomie", schoolId: "sj-lushi", name: "Naomie Mutombo", className: "2e Maternelle", number: "SJ-PVC-1042", matricule: "SJ-1042", nfcUid: "04:A1:22:10:80" },
  { id: "joel", schoolId: "sj-lushi", name: "Joël Mutombo", className: "4e Primaire", number: "SJ-PVC-1043", matricule: "SJ-1043", nfcUid: "04:B2:33:21:91" },
  { id: "grace", schoolId: "sj-lushi", name: "Grâce Mutombo", className: "2e Secondaire A", number: "SJ-PVC-2001", matricule: "SJ-2001", nfcUid: "04:C3:44:32:02" },
  { id: "amina", schoolId: "mk-kamp", name: "Amina Ilunga", className: "3e Primaire", number: "MK-PVC-2201", matricule: "MK-2201", nfcUid: "04:D4:55:43:13" },
];

function nowLabel() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export default function CardsPage() {
  const { school, ready } = useSchoolGate();
  const schoolId = school?.id ?? "";
  const [uid, setUid] = useState("");
  const [passes, setPasses] = useState<Pass[]>([]);
  const [notice, setNotice] = useState("Approchez la carte PVC du lecteur.");
  const [trace, setTrace] = useState<string[]>([]);

  const cards = useMemo(
    () => CARDS.filter((card) => card.schoolId === schoolId),
    [schoolId]
  );

  function readCard(card: GateCard) {
    if (card.schoolId !== schoolId) {
      setTrace([]);
      setNotice("Cette carte n’appartient pas à cette école.");
      return;
    }
    setPasses((prev) => {
      const last = prev.find((item) => item.cardId === card.id);
      const direction = last?.direction === "in" ? "out" : "in";
      const pass: Pass = {
        id: `${card.id}-${Date.now()}`,
        cardId: card.id,
        name: card.name,
        className: card.className,
        direction,
        time: nowLabel(),
      };
      setNotice(
        direction === "in"
          ? `Arrivée de ${card.name} à ${pass.time} · ${card.className}`
          : `Départ de ${card.name} à ${pass.time} · ${card.className}`
      );
      setTrace([
        `1. Lecteur RFID : puce ${card.nfcUid} identifiée.`,
        `2. Matricule retrouvé : ${card.matricule}.`,
        `3. Présence enregistrée pour ${card.name}, ${card.className}.`,
        `4. Heure ${direction === "in" ? "d’arrivée" : "de départ"} sauvegardée : ${pass.time}.`,
        "5. Notification prête pour les parents de cet élève.",
      ]);
      return [pass, ...prev];
    });
  }

  function submitUid(event: FormEvent) {
    event.preventDefault();
    const needle = uid.trim().toUpperCase();
    const card = CARDS.find((item) => item.nfcUid.toUpperCase() === needle);
    if (!card) {
      setTrace([]);
      setNotice("Puce inconnue.");
      return;
    }
    readCard(card);
    setUid("");
  }

  if (!ready || !school) return null;

  return (
    <SchoolShell
      school={school}
      title="Cartes FUNZA"
      subtitle="Cartes PVC RFID sécurisées. Le lecteur enregistre l’arrivée, puis le départ."
      active="cards"
    >
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-4">
          <div className="rounded-3xl bg-brand-deep p-6 text-white">
            <p className="text-xs font-bold tracking-[0.16em] text-white/70">LECTEUR RFID</p>
            <p className="mt-3 font-[family-name:var(--font-fraunces)] text-3xl">{notice}</p>
          </div>
          <ol className="space-y-2 rounded-3xl bg-white p-5 text-sm ring-1 ring-line">
            {(trace.length ? trace : [
              "1. Le lecteur RFID identifie la carte.",
              "2. Le système retrouve le matricule.",
              "3. La présence est enregistrée.",
              "4. L’heure d’arrivée est sauvegardée.",
              "5. Les parents peuvent recevoir une notification.",
            ]).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <form onSubmit={submitUid} className="flex gap-2">
            <input
              value={uid}
              onChange={(event) => setUid(event.target.value)}
              placeholder="UID de la puce, ex. 04:A1:22:10:80"
              className="w-full rounded-2xl bg-surface px-4 py-3 text-sm outline-none ring-1 ring-line"
            />
            <button className="rounded-2xl bg-brand px-4 py-3 text-sm font-bold text-white">
              Lire
            </button>
          </form>
          <div className="grid gap-3">
            {cards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => readCard(card)}
                className="rounded-3xl bg-surface p-4 text-left shadow-[0_10px_28px_rgba(12,40,56,0.06)]"
              >
                <p className="text-xs font-bold tracking-wide text-brand">PVC · NFC</p>
                <p className="mt-1 text-lg font-bold">{card.name}</p>
                <p className="text-sm text-muted">
                  Classe {card.className} · {card.number}
                </p>
                <p className="mt-1 text-xs font-semibold text-muted">Puce {card.nfcUid}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-3xl bg-surface p-5 shadow-[0_10px_28px_rgba(12,40,56,0.06)]">
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">Passages</h2>
          <ul className="mt-4 space-y-3">
            {passes.length === 0 ? (
              <li className="text-sm text-muted">Aucun passage pour le moment.</li>
            ) : (
              passes.map((pass) => (
                <li key={pass.id} className="border-b border-line pb-3 text-sm last:border-0">
                  <p className="font-bold">
                    {pass.direction === "in" ? "Arrivée" : "Départ"} · {pass.time}
                  </p>
                  <p className="text-muted">
                    {pass.name} · {pass.className}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </SchoolShell>
  );
}
