"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type AccessStatus = "pending" | "active" | "refused" | "suspended";
type SchoolStatus = "pending" | "active" | "suspended";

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
    schools: {
      id: string;
      accounts: number;
      pendingAccounts: number;
      conversations: number;
    }[];
    learning: {
      learners: number;
      avgProgress: number;
      lessons: number;
      examAttempts: number;
    };
    usage: { conversations: number; preps: number };
  };
};

const ROLE_LABEL: Record<string, string> = {
  student: "Élève",
  teacher: "Enseignant",
  parent: "Parent",
  director: "Direction",
};

const STATUS_LABEL: Record<AccessStatus, string> = {
  pending: "En attente",
  active: "Accès accordé",
  refused: "Refusé",
  suspended: "Suspendu",
};

function fmtDate(iso: string | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function schoolStatusLabel(status: SchoolStatus) {
  if (status === "active") return "Active";
  if (status === "pending") return "À valider";
  return "Suspendue";
}

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "ok" | "wait" | "stop" | "mute";
}) {
  const cls =
    tone === "ok"
      ? "bg-okapi-forest/15 text-okapi-forest"
      : tone === "wait"
        ? "bg-okapi-amber/15 text-okapi-amber-deep"
        : tone === "stop"
          ? "bg-red-50 text-red-800"
          : "bg-okapi-mist text-okapi-ink/50";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${cls}`}>
      {label}
    </span>
  );
}

export function AdminFunzaDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [plan, setPlan] = useState("Standard");

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/funza");
      const data = (await res.json()) as Overview & { error?: string };
      if (!res.ok) {
        setOverview(null);
        setError(data.error ?? "Tableau FUNZA indisponible.");
        return;
      }
      setOverview(data);
    } catch {
      setOverview(null);
      setError("Tableau FUNZA indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const pendingRequests = useMemo(
    () => overview?.requests.filter((item) => item.status === "pending") ?? [],
    [overview],
  );
  const otherRequests = useMemo(
    () => overview?.requests.filter((item) => item.status !== "pending") ?? [],
    [overview],
  );
  const pendingSchools = useMemo(
    () => overview?.schools.filter((item) => item.status === "pending") ?? [],
    [overview],
  );

  async function decide(id: string, status: AccessStatus) {
    setBusyId(id);
    setError(null);
    setFlash(null);
    try {
      const res = await fetch("/api/admin/funza/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json()) as { error?: string; account?: { fullName?: string } };
      if (!res.ok) {
        setError(data.error ?? "Décision impossible.");
        return;
      }
      setFlash(
        status === "active"
          ? `Accès accordé${data.account?.fullName ? ` à ${data.account.fullName}` : ""}.`
          : status === "refused"
            ? "Demande refusée."
            : "Compte mis à jour.",
      );
      await load();
    } catch {
      setError("Décision impossible.");
    } finally {
      setBusyId(null);
    }
  }

  async function setSchool(id: string, status: SchoolStatus) {
    setBusyId(id);
    setError(null);
    setFlash(null);
    try {
      const res = await fetch("/api/admin/funza/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json()) as { error?: string; school?: { name?: string } };
      if (!res.ok) {
        setError(data.error ?? "École impossible à mettre à jour.");
        return;
      }
      setFlash(
        status === "active"
          ? `École validée${data.school?.name ? ` : ${data.school.name}` : ""}.`
          : "École mise à jour.",
      );
      await load();
    } catch {
      setError("École impossible à mettre à jour.");
    } finally {
      setBusyId(null);
    }
  }

  async function addSchool(event: FormEvent) {
    event.preventDefault();
    setBusyId("new-school");
    setError(null);
    setFlash(null);
    try {
      const res = await fetch("/api/admin/funza/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, city, plan }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "École impossible à créer.");
        return;
      }
      setName("");
      setCity("");
      setFlash("École ajoutée. Elle reste en attente jusqu’à validation.");
      await load();
    } catch {
      setError("École impossible à créer.");
    } finally {
      setBusyId(null);
    }
  }

  const counts = overview?.counts;
  const analytics = overview?.analytics;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-okapi-amber-deep">
            FUNZA · MMC
          </p>
          <h2 className="font-[family-name:var(--font-syne)] text-2xl font-bold">
            Tableau de bord FUNZA
          </h2>
          <p className="mt-1 text-sm text-okapi-ink/55">
            Valide les comptes et les écoles. Un accès FUNZA reste fermé tant que MMC n’a pas accordé l’entrée.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-xl border border-[var(--okapi-stroke)] bg-white/80 px-3 py-1.5 text-xs font-semibold"
        >
          Rafraîchir
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Accès à valider", value: counts?.pendingAccess ?? 0 },
          { label: "Accès accordés", value: counts?.grantedAccess ?? 0 },
          { label: "Écoles à valider", value: counts?.pendingSchools ?? 0 },
          { label: "Écoles actives", value: counts?.activeSchools ?? 0 },
        ].map((card) => (
          <article
            key={card.label}
            className="rounded-3xl border border-[var(--okapi-stroke)] bg-white/75 p-5"
          >
            <p className="text-xs uppercase tracking-[0.12em] text-okapi-ink/40">{card.label}</p>
            <p className="mt-2 font-[family-name:var(--font-syne)] text-3xl font-bold">
              {loading ? "…" : card.value}
            </p>
          </article>
        ))}
      </div>

      {flash ? (
        <p className="rounded-2xl border border-okapi-forest/25 bg-okapi-forest/10 px-4 py-2 text-sm text-okapi-forest">
          {flash}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>
      ) : null}

      <section className="rounded-[28px] border border-okapi-amber/25 bg-okapi-amber/5 p-5">
        <h3 className="font-[family-name:var(--font-syne)] text-lg font-bold">
          File d’accès ({pendingRequests.length})
        </h3>
        {loading ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Chargement…</p>
        ) : pendingRequests.length === 0 ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Aucune demande d’accès en attente.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pendingRequests.map((row) => (
              <li
                key={row.id}
                className="rounded-2xl border border-[var(--okapi-stroke)] bg-white/90 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{row.fullName}</p>
                    <p className="text-xs text-okapi-ink/50">
                      {ROLE_LABEL[row.role] || row.role} · {row.grade || "Niveau non précisé"} · {row.schoolName}
                    </p>
                    <p className="mt-1 text-[11px] text-okapi-ink/40">Demandé {fmtDate(row.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row.id, "active")}
                      className="rounded-xl bg-okapi-forest px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Accorder l’accès
                    </button>
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row.id, "refused")}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 disabled:opacity-50"
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[28px] border border-okapi-amber/25 bg-okapi-amber/5 p-5">
        <h3 className="font-[family-name:var(--font-syne)] text-lg font-bold">
          Écoles à valider ({pendingSchools.length})
        </h3>
        {loading ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Chargement…</p>
        ) : pendingSchools.length === 0 ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Aucune école en attente.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pendingSchools.map((school) => (
              <li
                key={school.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--okapi-stroke)] bg-white/90 p-4"
              >
                <div>
                  <p className="font-semibold">{school.name}</p>
                  <p className="text-xs text-okapi-ink/50">
                    {school.city} · {school.plan}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === school.id}
                  onClick={() => void setSchool(school.id, "active")}
                  className="rounded-xl bg-okapi-forest px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Valider l’école
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-[28px] border border-[var(--okapi-stroke)] bg-white/75 p-5">
          <h3 className="font-[family-name:var(--font-syne)] text-lg font-bold">Toutes les écoles</h3>
          <p className="mt-1 text-sm text-okapi-ink/55">
            Une école en attente n’apparaît pas encore à l’inscription FUNZA.
          </p>
          {loading ? (
            <p className="mt-3 text-sm text-okapi-ink/45">Chargement…</p>
          ) : (overview?.schools.length ?? 0) === 0 ? (
            <p className="mt-3 text-sm text-okapi-ink/45">Aucune école enregistrée.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {(overview?.schools ?? []).map((school) => {
                const stats = analytics?.schools.find((item) => item.id === school.id);
                return (
                  <li
                    key={school.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--okapi-stroke)] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{school.name}</p>
                      <p className="text-xs text-okapi-ink/50">
                        {school.city} · {school.plan} · {stats?.accounts ?? 0} comptes · {stats?.conversations ?? 0} conversations
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        label={schoolStatusLabel(school.status)}
                        tone={school.status === "active" ? "ok" : school.status === "pending" ? "wait" : "mute"}
                      />
                      {school.status !== "active" ? (
                        <button
                          type="button"
                          disabled={busyId === school.id}
                          onClick={() => void setSchool(school.id, "active")}
                          className="rounded-xl bg-okapi-forest px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Valider
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === school.id}
                          onClick={() => void setSchool(school.id, "suspended")}
                          className="rounded-xl border border-[var(--okapi-stroke)] bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          Suspendre
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form
          onSubmit={(event) => void addSchool(event)}
          className="rounded-[28px] border border-[var(--okapi-stroke)] bg-white/75 p-5"
        >
          <h3 className="font-[family-name:var(--font-syne)] text-lg font-bold">Nouvelle école</h3>
          <p className="mt-1 text-sm text-okapi-ink/55">L’école arrive en attente. Tu la valides ensuite.</p>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nom de l’école"
            className="mt-4 w-full rounded-2xl border border-[var(--okapi-stroke)] bg-white px-4 py-3 text-sm outline-none focus:border-okapi-leaf/40"
          />
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Ville"
            className="mt-2 w-full rounded-2xl border border-[var(--okapi-stroke)] bg-white px-4 py-3 text-sm outline-none focus:border-okapi-leaf/40"
          />
          <select
            value={plan}
            onChange={(event) => setPlan(event.target.value)}
            className="mt-2 w-full rounded-2xl border border-[var(--okapi-stroke)] bg-white px-4 py-3 text-sm outline-none focus:border-okapi-leaf/40"
          >
            <option>Starter</option>
            <option>Standard</option>
            <option>Premium</option>
          </select>
          <button
            type="submit"
            disabled={busyId === "new-school"}
            className="mt-4 w-full rounded-2xl bg-okapi-forest px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            Ajouter l’école
          </button>
        </form>
      </section>

      <section className="rounded-[28px] border border-[var(--okapi-stroke)] bg-white/75 p-5">
        <h3 className="font-[family-name:var(--font-syne)] text-lg font-bold">Comptes déjà traités</h3>
        {loading ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Chargement…</p>
        ) : otherRequests.length === 0 ? (
          <p className="mt-3 text-sm text-okapi-ink/45">Aucun compte traité pour le moment.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {otherRequests.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--okapi-stroke)] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{row.fullName}</p>
                  <p className="text-xs text-okapi-ink/50">
                    {ROLE_LABEL[row.role] || row.role} · {row.schoolName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill
                    label={STATUS_LABEL[row.status]}
                    tone={
                      row.status === "active" ? "ok" : row.status === "refused" ? "stop" : "mute"
                    }
                  />
                  {row.status === "active" ? (
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row.id, "suspended")}
                      className="rounded-xl border border-[var(--okapi-stroke)] bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    >
                      Suspendre
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row.id, "active")}
                      className="rounded-xl bg-okapi-forest px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Accorder l’accès
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Apprenants actifs", value: analytics?.learning.learners ?? 0 },
          {
            label: "Progression moyenne",
            value: analytics ? `${analytics.learning.avgProgress} %` : "—",
          },
          { label: "Conversations", value: analytics?.usage.conversations ?? 0 },
          { label: "Préparations", value: analytics?.usage.preps ?? 0 },
        ].map((card) => (
          <article
            key={card.label}
            className="rounded-3xl border border-[var(--okapi-stroke)] bg-white/75 p-5"
          >
            <p className="text-xs uppercase tracking-[0.12em] text-okapi-ink/40">{card.label}</p>
            <p className="mt-2 font-[family-name:var(--font-syne)] text-3xl font-bold">
              {loading ? "…" : card.value}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
