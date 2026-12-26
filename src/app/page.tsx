"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/components/auth-provider";
import { BillingPanel } from "@/components/billing-panel";
import { HomeDashboard } from "@/components/home-dashboard";
import { LoginPanel } from "@/components/login-panel";
import { ProjectsPanel } from "@/components/projects-panel";
import { ScheduledTasksPanel } from "@/components/scheduled-tasks-panel";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { VisitPing } from "@/components/visit-ping";
import { SettingsPanel } from "@/components/settings-panel";
import { FunzaPanel } from "@/components/funza-panel";
import { DashboardPanel } from "@/components/dashboard-panel";
import { Sidebar } from "@/components/sidebar";
import type { OkapiProject } from "@/lib/supabase";

type NavId =
  | "home"
  | "dashboard"
  | "studio"
  | "projects"
  | "automations"
  | "funza"
  | "settings"
  | "login"
  | "billing";

function parseHash(): NavId {
  if (typeof window === "undefined") return "home";
  const raw = window.location.hash.replace(/^#/, "").trim().toLowerCase();
  if (raw === "dashboard" || raw === "tableau" || raw === "vue") return "dashboard";
  if (raw === "studio" || raw === "dev") return "studio";
  if (raw === "projects" || raw === "projets") return "projects";
  if (
    raw === "automations" ||
    raw === "automatisations" ||
    raw === "tasks" ||
    raw === "taches" ||
    raw === "tâches"
  ) {
    return "automations";
  }
  if (raw === "settings" || raw === "parametres" || raw === "paramètres")
    return "settings";
  if (raw === "billing" || raw === "abonnement" || raw === "pay")
    return "billing";
  if (raw === "login" || raw === "connexion") return "login";
  if (
    raw === "funza" ||
    raw === "ecole" ||
    raw === "école" ||
    raw === "education" ||
    raw === "éducation"
  ) {
    return "funza";
  }
  return "home";
}

function hashFor(id: NavId) {
  if (id === "dashboard") return "#dashboard";
  if (id === "studio") return "#studio";
  if (id === "projects") return "#projects";
  if (id === "automations") return "#automations";
  if (id === "settings") return "#settings";
  if (id === "billing") return "#billing";
  if (id === "login") return "#login";
  if (id === "funza") return "#funza";
  return "#home";
}

function HomeApp() {
  const { user, displayName, signOut, ready, accessToken } = useAuth();
  // Toujours "home" au 1er render (SSR = client) — le hash est appliqué dans useEffect.
  const [activeNav, setActiveNav] = useState<NavId>("home");
  const [resetKey, setResetKey] = useState(0);
  const [studioKick, setStudioKick] = useState(0);
  const [openProject, setOpenProject] = useState<OkapiProject | null>(null);
  const [openInStudio, setOpenInStudio] = useState(false);

  useEffect(() => {
    const apply = () => {
      const nav = parseHash();
      setActiveNav(nav);
      if (nav === "studio") {
        setOpenInStudio(true);
        setStudioKick((k) => k + 1);
      } else {
        setOpenInStudio(false);
      }
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  const setNav = useCallback((id: NavId) => {
    setActiveNav(id);
    const next = hashFor(id);
    if (window.location.hash !== next) {
      window.location.hash = next;
    }
  }, []);

  const navigate = useCallback(
    (id: string) => {
      if (id === "auth-login" || id === "login") {
        setNav("login");
        return;
      }
      if (id === "logout") {
        void signOut();
        setNav("login");
        return;
      }
      if (id === "dashboard" || id === "tableau") {
        setOpenInStudio(false);
        setNav("dashboard");
        return;
      }
      if (id === "build" || id === "home" || id === "agents" || id === "website") {
        // Keep openProject so Agent Preview survives Studio ↔ Accueil.
        // Clear only via startNewProject (+ Nouveau).
        setOpenInStudio(false);
        setNav("home");
        return;
      }
      if (id === "studio" || id === "dev") {
        setOpenInStudio(true);
        setStudioKick((k) => k + 1);
        setNav("studio");
        return;
      }
      if (id === "projects") {
        setNav("projects");
        return;
      }
      if (
        id === "automations" ||
        id === "automatisations" ||
        id === "tasks" ||
        id === "taches"
      ) {
        setNav("automations");
        return;
      }
      if (id === "settings") {
        setNav("settings");
        return;
      }
      if (id === "billing" || id === "abonnement") {
        setNav("billing");
        return;
      }
      if (
        id === "funza" ||
        id === "ecole" ||
        id === "école" ||
        id === "education" ||
        id === "éducation"
      ) {
        setNav("funza");
        return;
      }
      setNav("home");
    },
    [setNav, signOut],
  );

  const startNewProject = useCallback(() => {
    setOpenProject(null);
    setOpenInStudio(false);
    setResetKey((k) => k + 1);
    setNav("home");
  }, [setNav]);

  const handleOpenProject = useCallback(
    (project: OkapiProject) => {
      setOpenProject(project);
      setOpenInStudio(true);
      setResetKey((k) => k + 1);
      setNav("studio");
    },
    [setNav],
  );

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-sm font-medium text-[#f5c542]">Chargement Okapi…</p>
      </div>
    );
  }

  const sidebarActive =
    activeNav === "projects" ||
    activeNav === "automations" ||
    activeNav === "funza" ||
    activeNav === "settings" ||
    activeNav === "billing" ||
    activeNav === "studio" ||
    activeNav === "dashboard"
      ? activeNav
      : "home";

  const showAgentWorkspace =
    activeNav === "home" || activeNav === "studio";
  const studioLayout = activeNav === "studio";

  return (
    <div
      className={`relative z-10 flex min-h-screen w-full flex-col md:flex-row ${
        studioLayout
          ? "h-dvh max-h-dvh gap-0 overflow-hidden p-0"
          : "gap-3 p-3 md:gap-3 md:p-5"
      }`}
    >
      <VisitPing path={activeNav} token={accessToken} />
      <Sidebar
        activeNav={sidebarActive}
        onNavChange={navigate}
        onNewProject={startNewProject}
        userLabel={user ? displayName : "Invité"}
        loggedIn={Boolean(user)}
        compact={studioLayout}
      />

      <div
        className={`relative z-0 flex min-h-0 min-w-0 flex-1 flex-col ${
          studioLayout ? "gap-0 pt-12 md:pt-0" : "gap-2 pt-12 md:pt-0"
        }`}
      >
        {!studioLayout ? (
        <div className="flex flex-wrap items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={startNewProject}
            className="okapi-gold-button rounded-xl px-3 py-2 text-xs font-semibold"
          >
            + Nouveau
          </button>
          <button
            type="button"
            onClick={() => navigate("dashboard")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              activeNav === "dashboard"
                ? "bg-okapi-forest text-white"
                : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
            }`}
          >
            Tableau
          </button>
          <button
            type="button"
            onClick={() => navigate("home")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              activeNav === "home"
                ? "bg-okapi-forest text-white"
                : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
            }`}
          >
            Agent
          </button>
          <button
            type="button"
            onClick={() => navigate("studio")}
            className="rounded-xl border border-[var(--okapi-stroke)] bg-white/80 px-3 py-2 text-xs font-semibold text-okapi-ink/70"
          >
            Studio
          </button>
          <button
            type="button"
            onClick={() => navigate("funza")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              activeNav === "funza"
                ? "bg-okapi-forest text-white"
                : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
            }`}
          >
            FUNZA
          </button>
          <button
            type="button"
            onClick={() => navigate("settings")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              activeNav === "settings"
                ? "bg-okapi-forest text-white"
                : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
            }`}
          >
            Paramètres
          </button>
        </div>
        ) : null}

        {activeNav === "dashboard" ? (
          <DashboardPanel
            onNavigate={navigate}
            onOpenProject={handleOpenProject}
          />
        ) : activeNav === "funza" ? (
          <FunzaPanel onBack={() => navigate("home")} />
        ) : activeNav === "settings" ? (
          <SettingsPanel
            onBack={() => navigate("home")}
            onOpenBilling={() => navigate("billing")}
            onNavigate={navigate}
          />
        ) : activeNav === "billing" ? (
          <BillingPanel
            onBack={() => navigate("home")}
            onNeedLogin={() => navigate("login")}
          />
        ) : activeNav === "login" ? (
          <LoginPanel
            onBack={() => navigate("home")}
            onSuccess={() => navigate("home")}
          />
        ) : activeNav === "automations" ? (
          <ScheduledTasksPanel
            onBack={() => navigate("home")}
            onNeedLogin={() => navigate("login")}
          />
        ) : activeNav === "projects" ? (
          <ProjectsPanel
            onBack={() => navigate("home")}
            onOpenProject={handleOpenProject}
            onCreateNew={startNewProject}
            onNeedLogin={() => navigate("login")}
          />
        ) : showAgentWorkspace ? (
          <HomeDashboard
            section="dashboard"
            resetKey={resetKey}
            studioKick={studioKick}
            initialProject={openProject}
            openInStudio={openInStudio || activeNav === "studio"}
            onGoHome={() => navigate("home")}
            onNavigate={navigate}
          />
        ) : null}
      </div>

      <PwaInstallBanner
        hidden={
          studioLayout ||
          activeNav === "settings" ||
          activeNav === "login" ||
          activeNav === "billing" ||
          activeNav === "funza"
        }
      />
    </div>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <HomeApp />
    </AuthProvider>
  );
}
