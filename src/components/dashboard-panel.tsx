"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth-provider";
import { UserMenu } from "@/components/user-menu";
import { FunzaPilotageBoard } from "@/components/funza-pilotage-board";
import { funzaUrl } from "@/lib/funza";
import type { OkapiProject } from "@/lib/supabase";

type DashboardPanelProps = {
  onNavigate: (id: string) => void;
  onOpenProject?: (project: OkapiProject) => void;
};

function greetingFromHour(hour: number) {
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

function formatWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DashboardPanel({
  onNavigate,
  onOpenProject,
}: DashboardPanelProps) {
  const { user, displayName, ready, authFetch, signOut } = useAuth();
  const greeting = useSyncExternalStore(
    () => () => undefined,
    () => greetingFromHour(new Date().getHours()),
    () => "Bonjour",
  );
  const [projects, setProjects] = useState<OkapiProject[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    await Promise.resolve();
    if (!user) {
      setProjects([]);
      return;
    }
    setLoading(true);
    try {
      const res = await authFetch("/api/projects");
      const data = (await res.json().catch(() => null)) as {
        projects?: OkapiProject[];
      } | null;
      setProjects(data?.projects ?? []);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, [authFetch, user]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ready, load]);

  const name = user ? displayName : "Invité";
  const recent = projects.slice(0, 4);
  const readyCount = projects.filter((item) => item.html?.trim()).length;

  const stats = [
    {
      label: "Projets",
      value: user ? String(projects.length) : "—",
      hint: user
        ? readyCount
          ? `${readyCount} avec preview`
          : loading
            ? "Chargement…"
            : "Aucun encore"
        : "Connecte-toi pour les voir",
    },
    {
      label: "Agent",
      value: "Super",
      hint: "Raisonne, vérifie, puis répond",
    },
    {
      label: "FUNZA",
      value: "Verrouillé",
      hint: "Compte école requis",
    },
    {
      label: "Studio",
      value: "Prêt",
      hint: "Builders HTML & code",
    },
  ] as const;

  return (
    <main className="app-shell ml-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:ml-3">
      <header className="okapi-topbar flex items-center justify-between gap-4 px-4 py-3 lg:px-8">
        <div>
          <p className="okapi-hero-kicker">Vue générale · MMC SARL</p>
          <h1 className="mt-2 font-[family-name:var(--font-fraunces)] text-2xl font-light italic tracking-tight sm:text-3xl">
            {greeting},{" "}
            <span className="okapi-gold-text font-normal not-italic">{name}</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className="okapi-gold-button hidden rounded-2xl px-4 py-2 text-sm font-semibold sm:inline"
          >
            Ouvrir l’Agent
          </button>
          <UserMenu
            onNavigate={onNavigate}
            loggedIn={Boolean(user)}
            onAuthToggle={() => {
              if (user) void signOut();
              else onNavigate("login");
            }}
            userLabel={name}
          />
        </div>
      </header>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-4 py-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <article
                key={stat.label}
                className="rounded-[24px] border border-[rgba(245,197,66,0.28)] bg-white/70 p-5 shadow-[0_12px_28px_rgba(7,20,15,0.06)]"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-okapi-gold-deep">
                  {stat.label}
                </p>
                <p className="mt-2 font-[family-name:var(--font-fraunces)] text-3xl italic tracking-tight">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-okapi-ink/45">{stat.hint}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { id: "home", label: "Parler à l’Agent", hint: "Conseil ou création" },
              { id: "studio", label: "Ouvrir Studio", hint: "Code & preview" },
              { id: "projects", label: "Mes projets", hint: user ? `${projects.length} enregistré${projects.length > 1 ? "s" : ""}` : "Connexion requise" },
              { id: "funza", label: "FUNZA école", hint: "Espace verrouillé" },
            ].map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className="rounded-[24px] border border-[rgba(245,197,66,0.28)] bg-white/75 p-5 text-left transition hover:border-[rgba(245,197,66,0.5)] hover:bg-white"
              >
                <p className="font-[family-name:var(--font-syne)] text-base font-bold">
                  {action.label}
                </p>
                <p className="mt-1 text-sm text-okapi-ink/50">{action.hint}</p>
              </button>
            ))}
          </section>

          <FunzaPilotageBoard />

          <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            <div className="rounded-[28px] border border-[rgba(245,197,66,0.28)] bg-white/70 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-[family-name:var(--font-syne)] text-lg font-bold">
                  Projets récents
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("projects")}
                  className="text-sm font-semibold text-okapi-gold-deep"
                >
                  Tout voir
                </button>
              </div>

              {!user ? (
                <div className="mt-5 rounded-2xl bg-okapi-mist/70 px-4 py-5 text-center">
                  <p className="text-sm text-okapi-ink/60">
                    Connecte-toi pour retrouver tes projets cloud.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate("login")}
                    className="okapi-gold-button mt-3 rounded-2xl px-4 py-2 text-sm font-semibold"
                  >
                    Se connecter
                  </button>
                </div>
              ) : loading ? (
                <p className="mt-5 text-sm text-okapi-ink/45">Chargement…</p>
              ) : recent.length === 0 ? (
                <div className="mt-5 rounded-2xl bg-okapi-mist/70 px-4 py-5 text-center">
                  <p className="text-sm text-okapi-ink/60">Aucun projet encore.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate("studio")}
                    className="okapi-gold-button mt-3 rounded-2xl px-4 py-2 text-sm font-semibold"
                  >
                    Créer dans Studio
                  </button>
                </div>
              ) : (
                <ul className="mt-4 space-y-2">
                  {recent.map((project) => (
                    <li key={project.id}>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProject
                            ? onOpenProject(project)
                            : onNavigate("studio")
                        }
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--okapi-stroke)] bg-white/80 px-4 py-3 text-left transition hover:border-[rgba(245,197,66,0.45)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {project.title || "Sans titre"}
                          </p>
                          <p className="mt-0.5 text-xs text-okapi-ink/45">
                            {project.sector || "Projet"} · {formatWhen(project.updated_at)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-okapi-forest/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-okapi-forest">
                          {project.html?.trim() ? "Preview" : "Brouillon"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-5">
              <div className="rounded-[28px] border border-[rgba(245,197,66,0.4)] bg-[linear-gradient(165deg,rgba(255,252,244,0.96),rgba(255,236,196,0.78))] p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-okapi-gold-deep">
                  Éducation · verrouillé
                </p>
                <h2 className="mt-2 font-[family-name:var(--font-fraunces)] text-2xl italic">
                  FUNZA
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-okapi-ink/60">
                  Pas de SMS. Tu demandes l’accès, MMC valide depuis le
                  tableau de bord.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("funza")}
                    className="okapi-gold-button rounded-2xl px-4 py-2 text-sm font-semibold"
                  >
                    Demander l’accès
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.assign(funzaUrl("/school/login"))}
                    className="rounded-2xl border border-[rgba(245,197,66,0.35)] bg-white/80 px-4 py-2 text-sm font-semibold text-okapi-ink/75"
                  >
                    Connexion école
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-[28px] border border-[rgba(245,197,66,0.28)] bg-white/70 p-5">
                <div className="flex items-center gap-3">
                  <div className="relative h-11 w-11 overflow-hidden rounded-2xl ring-2 ring-[rgba(245,197,66,0.42)]">
                    <Image
                      src="/okapi-logo.png"
                      alt=""
                      fill
                      sizes="44px"
                      className="object-cover object-[48%_26%]"
                    />
                  </div>
                  <div>
                    <h2 className="font-[family-name:var(--font-syne)] text-lg font-bold">
                      Okapi
                    </h2>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-okapi-gold-deep">
                      Plateforme IA · MMC SARL
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-okapi-ink/60">
                  Intelligence MMC : l’Agent raisonne en profondeur, vérifie,
                  puis répond. FUNZA reste l’école, verrouillée et protégée.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
