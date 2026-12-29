"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";

type NavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  hint?: string;
};

const createItems: NavItem[] = [
  {
    id: "dashboard",
    label: "Tableau de bord",
    hint: "Vue",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />
      </svg>
    ),
  },
  {
    id: "home",
    label: "Agent",
    hint: "2 modes",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 19c1.6-3.2 4-4.8 7-4.8s5.4 1.6 7 4.8" />
      </svg>
    ),
  },
  {
    id: "studio",
    label: "Studio",
    hint: "Builders",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 5h7v14H4zM13 5h7v6h-7zM13 13h7v6h-7z" />
      </svg>
    ),
  },
  {
    id: "documents",
    label: "Documents",
    hint: "Coffre",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M7 4h7l5 5v11H7z" />
        <path d="M14 4v5h5" />
      </svg>
    ),
  },
  {
    id: "projects",
    label: "Projets",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 7h16v12H4z" />
        <path d="M8 7V5h8v2" />
      </svg>
    ),
  },
  {
    id: "automations",
    label: "Automatisations",
    hint: "Tâches",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l2.5 1.5" />
      </svg>
    ),
  },
];

const educationItems: NavItem[] = [
  {
    id: "funza",
    label: "FUNZA",
    hint: "École",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 19V7l8-4 8 4v12" />
        <path d="M4 19l8-4 8 4" />
        <path d="M12 7v8" />
      </svg>
    ),
  },
];

const accountItems: NavItem[] = [
  {
    id: "billing",
    label: "Abonnement",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M3 10h18M7 14h3" />
      </svg>
    ),
  },
  {
    id: "settings",
    label: "Paramètres",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
      </svg>
    ),
  },
];

type SidebarProps = {
  activeNav: string;
  onNavChange: (id: string) => void;
  onNewProject?: () => void;
  userLabel?: string;
  loggedIn?: boolean;
  /** Mode Studio — rail plus étroit, coins moins soft. */
  compact?: boolean;
};

export function Sidebar({
  activeNav,
  onNavChange,
  onNewProject,
  userLabel = "Invité",
  loggedIn = false,
  compact = false,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function onResize() {
      if (window.matchMedia("(min-width: 768px)").matches) {
        setMobileOpen(false);
      }
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function go(id: string) {
    onNavChange(id);
    setMobileOpen(false);
  }

  function newChat() {
    onNewProject?.();
    setMobileOpen(false);
  }

  function renderNav(items: NavItem[]) {
    return items.map((item) => {
      const active = activeNav === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => go(item.id)}
          aria-current={active ? "page" : undefined}
          className={`okapi-nav-item flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left text-sm font-medium ${
            active
              ? "okapi-nav-item--active"
              : item.id === "funza"
                ? "okapi-nav-item--funza text-okapi-ink/80 hover:text-okapi-ink"
                : "text-okapi-ink/70 hover:text-okapi-ink"
          }`}
        >
          <span className="okapi-nav-icon">{item.icon}</span>
          <span className={`min-w-0 flex-1 ${compact ? "truncate" : "leading-snug"}`}>
            {item.label}
          </span>
          {item.hint ? <span className="okapi-nav-hint">{item.hint}</span> : null}
        </button>
      );
    });
  }

  const content = (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`flex items-center gap-3 px-1 ${compact ? "px-0.5" : ""}`}>
        <div
          className={`okapi-nav-brand-mark relative overflow-hidden ${
            compact ? "h-9 w-9 rounded-xl" : "h-12 w-12 rounded-2xl"
          }`}
        >
          <Image
            src="/okapi-logo.png"
            alt="Logo Okapi"
            fill
            sizes="48px"
            className="object-cover object-[48%_28%]"
            priority
          />
        </div>
        <div className={compact ? "min-w-0" : undefined}>
          <p
            className={`font-[family-name:var(--font-fraunces)] font-medium italic leading-none tracking-tight ${
              compact ? "text-base" : "text-[1.45rem]"
            }`}
          >
            Okapi
          </p>
          {!compact ? (
            <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-okapi-gold-deep">
              MMC SARL
            </p>
          ) : (
            <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-okapi-gold-deep">
              Studio
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={newChat}
        className={`okapi-nav-new mt-4 flex w-full items-center justify-center gap-2 text-sm font-semibold ${
          compact
            ? "rounded-xl px-3 py-2.5"
            : "mt-5 rounded-2xl px-4 py-3"
        }`}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#14261c]/12 text-sm leading-none">
          +
        </span>
        {compact ? "Nouveau" : "Nouvelle conversation"}
      </button>

      <nav
        className={`scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto ${compact ? "mt-3" : "mt-5 space-y-4"}`}
        aria-label="Navigation Okapi"
      >
        <div className="space-y-1">
          {!compact ? <p className="okapi-nav-section">Créer</p> : null}
          {renderNav(createItems)}
        </div>
        <div className="space-y-1">
          {!compact ? <p className="okapi-nav-section">Éducation</p> : null}
          {renderNav(educationItems)}
        </div>
        <div className="space-y-1">
          {!compact ? <p className="okapi-nav-section">Compte</p> : null}
          {renderNav(accountItems)}
        </div>
      </nav>

      <button
        type="button"
        onClick={() => go("login")}
        className={`okapi-nav-user mt-auto flex w-full items-center gap-3 text-left ${
          compact ? "rounded-xl p-2" : "rounded-[1.35rem] p-2.5"
        }`}
      >
        <span className="okapi-nav-avatar">
          {(userLabel || "?").slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-[family-name:var(--font-fraunces)] text-[1.05rem] italic leading-none">
            {userLabel}
          </span>
          <span className="mt-1 block truncate text-[11px] font-semibold text-okapi-gold-deep">
            {loggedIn ? "Compte MMC" : "Se connecter"}
          </span>
          {!compact ? (
            <span className="mt-0.5 block truncate text-[10px] uppercase tracking-[0.14em] text-okapi-ink/35">
              Plateforme IA · MMC SARL
            </span>
          ) : null}
        </span>
      </button>
    </div>
  );

  return (
    <>
      {!mobileOpen ? (
        <button
          type="button"
          aria-expanded={false}
          aria-controls="okapi-mobile-menu"
          className={`okapi-nav-menu-btn fixed z-[90] rounded-xl px-3 py-2 text-sm font-semibold md:hidden ${
            compact ? "left-3 top-3" : "left-4 top-4"
          }`}
          onClick={() => setMobileOpen(true)}
        >
          Menu
        </button>
      ) : null}

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-[80] bg-okapi-ink/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={`okapi-nav-shell relative z-[40] hidden shrink-0 overflow-hidden md:flex md:flex-col ${
          compact
            ? "okapi-nav-shell--compact w-[200px] rounded-none border-y-0 border-l-0 p-2.5"
            : "w-[260px] md:rounded-[28px] md:p-3.5"
        }`}
      >
        {content}
      </aside>

      <aside
        id="okapi-mobile-menu"
        className={`okapi-nav-shell fixed inset-y-3 left-3 z-[90] flex w-[min(86vw,280px)] flex-col overflow-hidden rounded-[28px] p-3.5 transition-transform md:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-[130%]"
        }`}
      >
        {content}
      </aside>
    </>
  );
}
