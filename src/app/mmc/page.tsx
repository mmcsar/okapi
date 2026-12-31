"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { AreaChart, BarChart, DonutChart, HBarChart } from "@/components/mmc/charts";

type AccessStatus = "pending" | "active" | "refused" | "suspended";
type SchoolStatus = "pending" | "active" | "suspended";
type Section = "vue" | "acces" | "ecoles" | "analytics" | "visiteurs" | "securite";

type AccessRequest = {
  id: string;
  fullName: string;
  role: string;
  schoolName: string;
  grade: string;
  status: AccessStatus;
  createdAt?: string;
};

type SchoolRow = {
  id: string;
  name: string;
  city: string;
  plan: string;
  status: SchoolStatus;
};

type NamedCount = { key: string; label: string; value: number };

type Overview = {
  schools: SchoolRow[];
  requests: AccessRequest[];
  counts: {
    pendingAccess: number;
    grantedAccess: number;
    pendingSchools: number;
    activeSchools: number;
    suspendedSchools: number;
  };
  analytics: {
    access: { pending: number; active: number; refused: number; suspended: number; total: number; grantRate: number };
    roles: NamedCount[];
    grades: NamedCount[];
    plans: NamedCount[];
    schools: {
      id: string;
      name: string;
      city: string;
      plan: string;
      status: SchoolStatus;
      accounts: number;
      activeAccounts: number;
      pendingAccounts: number;
      conversations: number;
      lessons: number;
      preps: number;
    }[];
    subjects: { name: string; conversations: number; seen: number; score: number }[];
    activity: { day: string; label: string; conversations: number; progress: number; preps: number; total: number }[];
    learning: {
      lessons: number;
      exercises: number;
      corrections: number;
      examAttempts: number;
      learners: number;
      avgProgress: number;
    };
    usage: { conversations: number; messages: number; preps: number; validatedPreps: number };
  };
  visits: {
    today: number;
    uniqueToday: number;
    signedInToday: number;
    total: number;
    pages: { path: string; value: number }[];
    activity: { day: string; label: string; visits: number; visitors: number }[];
    people: {
      id: string;
      name: string;
      role: string;
      schoolName: string;
      visits: number;
      lastAt: string;
      lastPath: string;
      signedIn: boolean;
    }[];
    recent: {
      id: string;
      name: string;
      role: string;
      schoolName: string;
      path: string;
      device: string;
      at: string;
      signedIn: boolean;
    }[];
  };
  security: {
    failedLogins24h: number;
    blocked24h: number;
    events: { id: string; kind: string; at: string; ip: string; detail: string }[];
    protections: { id: string; label: string; ok: boolean; detail: string }[];
  };
};

const ROLE_LABEL: Record<string, string> = {
  student: "Élève",
  teacher: "Enseignant",
  parent: "Parent",
  director: "Direction",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "En attente",
  active: "Accès accordé",
  refused: "Refusé",
  suspended: "Suspendu",
};

const NAV: { id: Section; label: string }[] = [
  { id: "vue", label: "Vue d'ensemble" },
  { id: "acces", label: "Accès" },
  { id: "ecoles", label: "Écoles" },
  { id: "analytics", label: "Statistiques" },
  { id: "visiteurs", label: "Visiteurs" },
  { id: "securite", label: "Cybersécurité" },
];

const ROLE_VISIT: Record<string, string> = {
  student: "Élève",
  teacher: "Enseignant",
  parent: "Parent",
  director: "Direction",
  MMC: "MMC",
  Visiteur: "Visiteur",
};

const AUDIT_LABEL: Record<string, string> = {
  mmc_login_ok: "Connexion MMC",
  mmc_login_fail: "Clé MMC refusée",
  mmc_login_blocked: "Connexion bloquée",
  mmc_logout: "Déconnexion MMC",
  account_decision: "Décision d'accès",
  school_decision: "Décision d'école",
  school_created: "École ajoutée",
  signup_blocked: "Inscription bloquée",
  visit_blocked: "Visites bloquées",
};

function when(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lubumbashi",
  });
}

function StatusPill({ status, kind = "account" }: { status: string; kind?: "account" | "school" }) {
  const tone =
    status === "active"
      ? "bg-emerald-50 text-emerald-700"
      : status === "pending"
        ? "bg-amber-50 text-amber-700"
        : status === "suspended"
          ? "bg-slate-100 text-slate-600"
          : "bg-rose-50 text-rose-700";
  const label =
    kind === "school"
      ? status === "active"
        ? "Active"
        : status === "pending"
          ? "À valider"
          : "Suspendue"
      : STATUS_LABEL[status] || status;
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{label}</span>;
}

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [section, setSection] = useState<Section>("vue");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [plan, setPlan] = useState("Standard");

  async function loadOverview() {
    const response = await fetch("/api/mmc/overview", { credentials: "include" });
    if (response.status === 401) {
      setAuthed(false);
      setOverview(null);
      return;
    }
    const data = (await response.json()) as Overview & { error?: string };
    if (!response.ok) {
      setError(data.error || "Tableau MMC indisponible.");
      return;
    }
    setAuthed(true);
    setOverview(data);
  }

  useEffect(() => {
    void (async () => {
      try {
        await loadOverview();
      } catch {
        setError("Tableau MMC indisponible.");
      } finally {
        setReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!authed) return;
    void (async () => {
      try {
        await loadOverview();
      } catch {
        setError("Tableau MMC indisponible.");
      }
    })();
  }, [section, authed]);

  async function login(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/mmc/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Clé MMC incorrecte.");
        return;
      }
      setSecret("");
      await loadOverview();
    } catch {
      setError("Connexion MMC impossible.");
    }
  }

  async function decide(id: string, status: AccessStatus) {
    setError("");
    const response = await fetch("/api/mmc/accounts", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "Décision impossible.");
      return;
    }
    await loadOverview();
  }

  async function setSchool(id: string, status: SchoolStatus) {
    setError("");
    const response = await fetch("/api/mmc/schools", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "École impossible à mettre à jour.");
      return;
    }
    await loadOverview();
  }

  async function addSchool(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/mmc/schools", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, city, plan }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "École impossible à créer.");
      return;
    }
    setName("");
    setCity("");
    await loadOverview();
  }

  const pendingRequests = useMemo(
    () => overview?.requests.filter((item) => item.status === "pending") ?? [],
    [overview],
  );
  const otherRequests = useMemo(
    () => overview?.requests.filter((item) => item.status !== "pending") ?? [],
    [overview],
  );

  if (!ready) {
    return <div className="min-h-screen bg-[#071536]" />;
  }

  if (!authed) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#071536] px-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(12,124,140,0.35),transparent_36%),radial-gradient(circle_at_80%_80%,rgba(29,107,255,0.22),transparent_32%)]" />
        <form onSubmit={login} className="relative w-full max-w-md rounded-[32px] bg-white p-8 shadow-[0_30px_80px_rgba(0,0,0,0.28)]">
          <p className="text-[12px] font-semibold tracking-[0.22em] text-brand">MMC SARL</p>
          <h1 className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-navy">Espace MMC</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            Accorde les accès FUNZA, valide les écoles et suis l&apos;activité réelle de la plateforme.
          </p>
          <input
            type="password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="Clé MMC"
            className="mt-6 w-full rounded-2xl bg-[#f4f7f8] px-4 py-3 text-sm outline-none ring-1 ring-transparent focus:ring-brand"
          />
          {error ? <p className="mt-3 text-sm font-semibold text-red-600">{error}</p> : null}
          <button type="submit" className="mt-4 w-full rounded-2xl bg-navy py-3 text-sm font-bold text-white">Entrer dans le tableau</button>
          <Link href="/" className="mt-4 block text-center text-sm font-semibold text-muted">
            Retour à l&apos;accueil
          </Link>
        </form>
      </div>
    );
  }

  const counts = overview?.counts;
  const analytics = overview?.analytics;
  const visits = overview?.visits;
  const security = overview?.security;
  const today = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Lubumbashi",
  });

  return (
    <div className="min-h-screen bg-[#eef3f6] text-foreground lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="bg-[#071536] text-white lg:min-h-screen">
        <div className="flex items-center justify-between px-6 py-6 lg:block">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-[#7ad0d8]">MMC SARL</p>
            <h1 className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl">FUNZA MMC</h1>
            <p className="mt-2 hidden text-sm text-white/60 lg:block">Accès, visites et cybersécurité</p>
          </div>
          <button
            type="button"
            className="text-sm font-semibold text-white/70 lg:hidden"
            onClick={async () => {
              await fetch("/api/mmc/logout", { method: "POST", credentials: "include" });
              setAuthed(false);
              setOverview(null);
            }}
          >
            Quitter
          </button>
        </div>
        <nav className="flex flex-wrap gap-2 px-4 pb-4 lg:block lg:space-y-1 lg:px-4">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`whitespace-nowrap rounded-2xl px-4 py-3 text-left text-sm font-semibold lg:w-full ${
                section === item.id ? "bg-white text-navy" : "text-white/70 hover:bg-white/10"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="hidden px-6 pb-8 lg:block">
          <div className="rounded-3xl bg-white/8 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-white/50">File du jour</p>
            <p className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl">{counts?.pendingAccess ?? 0}</p>
            <p className="text-sm text-white/60">demandes d&apos;accès en attente</p>
          </div>
          <Link href="/ministere" className="mt-6 block text-sm font-semibold text-[#7ad0d8]">
            Voir le ministère
          </Link>
          <button
            type="button"
            className="mt-3 text-sm font-semibold text-white/60"
            onClick={async () => {
              await fetch("/api/mmc/logout", { method: "POST", credentials: "include" });
              setAuthed(false);
              setOverview(null);
            }}
          >
            Quitter l&apos;espace MMC
          </button>
        </div>
      </aside>

      <main className="px-4 py-6 sm:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm capitalize text-muted">{today}</p>
            <h2 className="mt-1 font-[family-name:var(--font-fraunces)] text-4xl text-navy">
              {section === "vue"
                ? "Tableau de bord"
                : section === "acces"
                  ? "Accorder les accès"
                  : section === "ecoles"
                  ? "Valider les écoles"
                  : section === "analytics"
                    ? "Analytics FUNZA"
                    : section === "visiteurs"
                      ? "Qui visite la plateforme"
                      : "Cybersécurité"}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-muted">
            Les chiffres viennent des comptes, visites, journaux et progressions enregistrés. Aucune donnée fictive.
          </p>
        </header>

        {error ? <p className="mb-4 text-sm font-semibold text-red-600">{error}</p> : null}

        {section === "vue" ? (
          <section className="mb-6 grid gap-4 sm:grid-cols-3">
            {[
              [
                "Visiteurs aujourd'hui",
                visits?.uniqueToday ?? 0,
                `${visits?.signedInToday ?? 0} compte${(visits?.signedInToday ?? 0) > 1 ? "s" : ""} reconnu${(visits?.signedInToday ?? 0) > 1 ? "s" : ""}`,
              ],
              ["Pages vues", visits?.today ?? 0, `${visits?.total ?? 0} visites enregistrées`],
              ["Alertes sécurité", (security?.failedLogins24h ?? 0) + (security?.blocked24h ?? 0), "sur les dernières 24 heures"],
            ].map(([label, value, hint]) => (
              <article key={String(label)} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
                <p className="mt-3 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{value}</p>
                <p className="mt-2 text-sm text-muted">{hint}</p>
              </article>
            ))}
          </section>
        ) : null}

        {section === "vue" || section === "analytics" ? (
          <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Accès en attente", counts?.pendingAccess ?? 0, "À traiter maintenant", "#d97706"],
              ["Accès accordés", counts?.grantedAccess ?? 0, `${analytics?.access.grantRate ?? 0} % des comptes`, "#0c7c8c"],
              ["Écoles actives", counts?.activeSchools ?? 0, `${counts?.pendingSchools ?? 0} à valider`, "#1d6bff"],
              ["Apprenants actifs", analytics?.learning.learners ?? 0, `${analytics?.learning.avgProgress ?? 0} % de progression moyenne`, "#0b1f4d"],
            ].map(([label, value, hint, color]) => (
              <article key={String(label)} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: String(color) }} />
                </div>
                <p className="mt-3 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{value}</p>
                <p className="mt-2 text-sm text-muted">{hint}</p>
              </article>
            ))}
          </section>
        ) : null}

        {section === "vue" ? (
          <div className="space-y-6">
            <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Activité des 7 jours</h3>
                <p className="mt-1 text-sm text-muted">Conversations, progressions et préparations réellement enregistrées.</p>
                <div className="mt-4">
                  <AreaChart
                    labels={analytics?.activity.map((item) => item.label) ?? []}
                    series={[
                      { key: "conversations", label: "Conversations", color: "#0c7c8c", values: analytics?.activity.map((item) => item.conversations) ?? [] },
                      { key: "progress", label: "Progressions", color: "#1d6bff", values: analytics?.activity.map((item) => item.progress) ?? [] },
                      { key: "preps", label: "Préparations", color: "#d97706", values: analytics?.activity.map((item) => item.preps) ?? [] },
                    ]}
                  />
                </div>
              </article>
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Statut des accès</h3>
                <p className="mt-1 text-sm text-muted">Répartition actuelle des comptes FUNZA.</p>
                <div className="mt-4">
                  <DonutChart
                    center={`${analytics?.access.grantRate ?? 0}%`}
                    caption="accordés"
                    slices={[
                      { label: "Accordés", value: analytics?.access.active ?? 0, color: "#0c7c8c" },
                      { label: "En attente", value: analytics?.access.pending ?? 0, color: "#d97706" },
                      { label: "Suspendus", value: analytics?.access.suspended ?? 0, color: "#64748b" },
                      { label: "Refusés", value: analytics?.access.refused ?? 0, color: "#e11d48" },
                    ]}
                  />
                </div>
              </article>
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Comptes par école</h3>
                <div className="mt-5">
                  <BarChart items={(analytics?.schools ?? []).map((school) => ({ label: school.name.replace("École ", "").replace("Collège ", "").replace("Institut ", ""), value: school.accounts }))} />
                </div>
              </article>
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Matières travaillées</h3>
                <div className="mt-5">
                  <HBarChart
                    items={(analytics?.subjects ?? [])
                      .filter((item) => item.conversations || item.seen)
                      .slice(0, 6)
                      .map((item) => ({
                        label: item.name,
                        value: item.conversations + item.seen,
                        hint: item.score ? `${item.score} %` : undefined,
                      }))}
                  />
                </div>
              </article>
            </section>
          </div>
        ) : null}

        {section === "acces" || section === "vue" ? (
          <section className="mt-6 overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
            <div className="flex flex-wrap items-end justify-between gap-3 px-6 py-5">
              <div>
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Demandes d&apos;accès</h3>
                <p className="mt-1 text-sm text-muted">Un compte reste fermé tant que MMC n&apos;a pas accordé l&apos;accès.</p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                {pendingRequests.length} en attente
              </span>
            </div>
            {pendingRequests.length ? (
              <div className="divide-y divide-line">
                {pendingRequests.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div>
                      <p className="font-semibold text-navy">{item.fullName}</p>
                      <p className="text-sm text-muted">
                        {ROLE_LABEL[item.role] || item.role} · {item.grade} · {item.schoolName}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => decide(item.id, "active")}
                        className="rounded-full bg-navy px-4 py-2 text-xs font-bold text-white"
                      >
                        Accorder l&apos;accès
                      </button>
                      <button
                        type="button"
                        onClick={() => decide(item.id, "refused")}
                        className="rounded-full bg-[#f4f7f8] px-4 py-2 text-xs font-bold"
                      >
                        Refuser
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-6 pb-6 text-sm text-muted">Aucune demande en attente.</p>
            )}
          </section>
        ) : null}

        {section === "acces" ? (
          <section className="mt-6 overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
            <div className="px-6 py-5">
              <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Comptes déjà traités</h3>
            </div>
            {otherRequests.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-6 py-2 font-medium">Nom</th>
                      <th className="px-6 py-2 font-medium">École</th>
                      <th className="px-6 py-2 font-medium">Statut</th>
                      <th className="px-6 py-2 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {otherRequests.map((item) => (
                      <tr key={item.id} className="border-t border-line">
                        <td className="px-6 py-4 font-semibold text-navy">{item.fullName}</td>
                        <td className="px-6 py-4 text-muted">{item.schoolName}</td>
                        <td className="px-6 py-4">
                          <StatusPill status={item.status} />
                        </td>
                        <td className="px-6 py-4">
                          {item.status === "active" ? (
                            <button type="button" onClick={() => decide(item.id, "suspended")} className="text-xs font-bold text-brand">
                              Suspendre
                            </button>
                          ) : (
                            <button type="button" onClick={() => decide(item.id, "active")} className="text-xs font-bold text-brand">
                              Accorder l&apos;accès
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-6 pb-6 text-sm text-muted">Aucun compte traité pour le moment.</p>
            )}
          </section>
        ) : null}

        {section === "ecoles" || section === "vue" ? (
          <section className="mt-6 grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
              <div className="px-6 py-5">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Écoles</h3>
                <p className="mt-1 text-sm text-muted">Une école en attente n&apos;apparaît pas encore à l&apos;inscription.</p>
              </div>
              <div className="divide-y divide-line">
                {(overview?.schools ?? []).map((school) => {
                  const stats = analytics?.schools.find((item) => item.id === school.id);
                  return (
                    <div key={school.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                      <div>
                        <p className="font-semibold text-navy">{school.name}</p>
                        <p className="text-sm text-muted">
                          {school.city} · {school.plan} · {stats?.accounts ?? 0} comptes · {stats?.conversations ?? 0} conversations
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={school.status} kind="school" />
                        {school.status !== "active" ? (
                          <button
                            type="button"
                            onClick={() => setSchool(school.id, "active")}
                            className="rounded-full bg-navy px-4 py-2 text-xs font-bold text-white"
                          >
                            Valider
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSchool(school.id, "suspended")}
                            className="rounded-full bg-[#f4f7f8] px-4 py-2 text-xs font-bold"
                          >
                            Suspendre
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <form onSubmit={addSchool} className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
              <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Nouvelle école</h3>
              <p className="mt-2 text-sm text-muted">L&apos;école arrive en attente. MMC la valide ensuite.</p>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Nom de l'école"
                className="mt-4 w-full rounded-2xl bg-[#f4f7f8] px-4 py-3 text-sm outline-none"
              />
              <input
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Ville"
                className="mt-2 w-full rounded-2xl bg-[#f4f7f8] px-4 py-3 text-sm outline-none"
              />
              <select
                value={plan}
                onChange={(event) => setPlan(event.target.value)}
                className="mt-2 w-full rounded-2xl bg-[#f4f7f8] px-4 py-3 text-sm outline-none"
              >
                <option>Starter</option>
                <option>Standard</option>
                <option>Premium</option>
              </select>
              <button className="mt-4 w-full rounded-2xl bg-navy py-3 text-sm font-bold text-white">Ajouter l&apos;école</button>
            </form>
          </section>
        ) : null}

        {section === "analytics" ? (
          <div className="space-y-6">
            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[
                ["Conversations", analytics?.usage.conversations ?? 0],
                ["Messages", analytics?.usage.messages ?? 0],
                ["Leçons vues", analytics?.learning.lessons ?? 0],
                ["Préparations", analytics?.usage.preps ?? 0],
              ].map(([label, value]) => (
                <article key={String(label)} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
                  <p className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{value}</p>
                </article>
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Rôles</h3>
                <div className="mt-5">
                  <HBarChart items={(analytics?.roles ?? []).map((item) => ({ label: item.label, value: item.value, color: "#1d6bff" }))} />
                </div>
              </article>
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Niveaux</h3>
                <div className="mt-5">
                  <HBarChart items={(analytics?.grades ?? []).map((item) => ({ label: item.label, value: item.value }))} />
                </div>
              </article>
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Activité par école</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th className="py-2 font-medium">École</th>
                        <th className="py-2 font-medium">Comptes</th>
                        <th className="py-2 font-medium">Conversations</th>
                        <th className="py-2 font-medium">Leçons</th>
                        <th className="py-2 font-medium">Préparations</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics?.schools ?? []).map((school) => (
                        <tr key={school.id} className="border-t border-line">
                          <td className="py-3 font-semibold text-navy">{school.name}</td>
                          <td className="py-3">{school.accounts}</td>
                          <td className="py-3">{school.conversations}</td>
                          <td className="py-3">{school.lessons}</td>
                          <td className="py-3">{school.preps}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Apprentissage</h3>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {[
                    ["Exercices", analytics?.learning.exercises ?? 0],
                    ["Corrections", analytics?.learning.corrections ?? 0],
                    ["Examens", analytics?.learning.examAttempts ?? 0],
                    ["Prépas validées", analytics?.usage.validatedPreps ?? 0],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-2xl bg-[#f4f7f8] p-4">
                      <p className="text-xs text-muted">{label}</p>
                      <p className="mt-1 font-[family-name:var(--font-fraunces)] text-3xl text-navy">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5">
                  <p className="mb-3 text-sm font-semibold text-navy">Plans des écoles</p>
                  <HBarChart items={(analytics?.plans ?? []).map((item) => ({ label: item.label, value: item.value, color: "#0b1f4d" }))} />
                </div>
              </article>
            </section>
          </div>
        ) : null}

        {section === "visiteurs" ? (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Visiteurs aujourd'hui", visits?.uniqueToday ?? 0],
                ["Pages vues aujourd'hui", visits?.today ?? 0],
                ["Comptes reconnus", visits?.signedInToday ?? 0],
                ["Visites enregistrées", visits?.total ?? 0],
              ].map(([label, value]) => (
                <article key={String(label)} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
                  <p className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{value}</p>
                </article>
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Visites des 7 jours</h3>
                <p className="mt-1 text-sm text-muted">Chaque ouverture de page FUNZA est comptée, une fois toutes les 20 secondes.</p>
                <div className="mt-4">
                  <AreaChart
                    labels={visits?.activity.map((item) => item.label) ?? []}
                    series={[
                      { key: "visits", label: "Pages vues", color: "#0c7c8c", values: visits?.activity.map((item) => item.visits) ?? [] },
                      { key: "visitors", label: "Visiteurs", color: "#1d6bff", values: visits?.activity.map((item) => item.visitors) ?? [] },
                    ]}
                  />
                </div>
              </article>
              <article className="rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Pages les plus vues</h3>
                <div className="mt-5">
                  {(visits?.pages ?? []).length ? (
                    <HBarChart items={(visits?.pages ?? []).map((item) => ({ label: item.path, value: item.value }))} />
                  ) : (
                    <p className="text-sm text-muted">Aucune visite enregistrée pour le moment.</p>
                  )}
                </div>
              </article>
            </section>

            <section className="overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
              <div className="px-6 py-5">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Personnes vues</h3>
                <p className="mt-1 text-sm text-muted">Un compte connecté apparaît avec son nom. Sinon, FUNZA indique un visiteur.</p>
              </div>
              {(visits?.people ?? []).length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th className="px-6 py-2 font-medium">Qui</th>
                        <th className="px-6 py-2 font-medium">Rôle</th>
                        <th className="px-6 py-2 font-medium">École</th>
                        <th className="px-6 py-2 font-medium">Visites</th>
                        <th className="px-6 py-2 font-medium">Dernière page</th>
                        <th className="px-6 py-2 font-medium">Vu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(visits?.people ?? []).map((person) => (
                        <tr key={person.id} className="border-t border-line">
                          <td className="px-6 py-4 font-semibold text-navy">{person.name}</td>
                          <td className="px-6 py-4 text-muted">{ROLE_VISIT[person.role] || person.role}</td>
                          <td className="px-6 py-4">{person.schoolName}</td>
                          <td className="px-6 py-4">{person.visits}</td>
                          <td className="px-6 py-4 text-muted">{person.lastPath}</td>
                          <td className="px-6 py-4 text-muted">{when(person.lastAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-6 pb-6 text-sm text-muted">Personne n&apos;a encore été vu sur la plateforme.</p>
              )}
            </section>

            <section className="overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
              <div className="px-6 py-5">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Dernières visites</h3>
              </div>
              {(visits?.recent ?? []).length ? (
                <div className="divide-y divide-line">
                  {(visits?.recent ?? []).map((visit) => (
                    <div key={visit.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                      <div>
                        <p className="font-semibold text-navy">{visit.name}</p>
                        <p className="text-sm text-muted">
                          {ROLE_VISIT[visit.role] || visit.role} · {visit.schoolName} · {visit.path} · {visit.device}
                        </p>
                      </div>
                      <p className="text-sm text-muted">{when(visit.at)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="px-6 pb-6 text-sm text-muted">Aucune visite récente.</p>
              )}
            </section>
          </div>
        ) : null}

        {section === "securite" ? (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-3">
              {[
                ["Protections actives", security?.protections.filter((item) => item.ok).length ?? 0],
                ["Clés MMC refusées", security?.failedLogins24h ?? 0],
                ["Blocages 24 h", security?.blocked24h ?? 0],
              ].map(([label, value]) => (
                <article key={String(label)} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
                  <p className="mt-2 font-[family-name:var(--font-fraunces)] text-4xl text-navy">{value}</p>
                </article>
              ))}
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              {(security?.protections ?? []).map((item) => (
                <article key={item.id} className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold text-navy">{item.label}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${item.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                      {item.ok ? "En place" : "À renforcer"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">{item.detail}</p>
                </article>
              ))}
            </section>

            <section className="overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_rgba(11,31,77,0.05)]">
              <div className="px-6 py-5">
                <h3 className="font-[family-name:var(--font-fraunces)] text-2xl text-navy">Journal de sécurité</h3>
                <p className="mt-1 text-sm text-muted">Connexions MMC, décisions d&apos;accès et tentatives bloquées.</p>
              </div>
              {(security?.events ?? []).length ? (
                <div className="divide-y divide-line">
                  {(security?.events ?? []).map((event) => (
                    <div key={event.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                      <div>
                        <p className="font-semibold text-navy">{AUDIT_LABEL[event.kind] || event.kind}</p>
                        <p className="text-sm text-muted">
                          {event.detail} · {event.ip}
                        </p>
                      </div>
                      <p className="text-sm text-muted">{when(event.at)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="px-6 pb-6 text-sm text-muted">Aucun événement de sécurité pour le moment.</p>
              )}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
