"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { AccountAvatar } from "@/components/ai/account-avatar";
import { clearAccount, funzaIsOpen, useFunzaAccount } from "@/lib/ai/account";

const MAIN_NAV = [
  { href: "/ai", label: "Mon Espace", icon: "cap", roles: ["student", "teacher", "parent", "director"] },
  { href: "/ai/tutor", label: "FUNZA Tuteur", hint: "(Élève)", icon: "tutor", roles: ["student", "teacher", "parent", "director"] },
  { href: "/ai/teacher", label: "FUNZA Enseignant", hint: "(Professeur)", icon: "teacher", roles: ["teacher", "director"] },
  { href: "/ai/exam", label: "FUNZA Examens", hint: "(Préparation)", icon: "exam", roles: ["student", "teacher", "parent", "director"] },
];

const SIDE_NAV = [
  { href: "/ai/profile", label: "Mon Profil", icon: "user" },
  { href: "/ai/settings", label: "Paramètres", icon: "gear" },
  { href: "/ai/help", label: "Aide", icon: "help" },
  { href: "/ai/signup", label: "Déconnexion", icon: "logout" },
];

export function AiShell({
  children,
  flush = false,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  flush?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, ready } = useFunzaAccount();

  useEffect(() => {
    if (ready && !account) router.replace("/ai/signup");
    if (ready && account && !funzaIsOpen(account)) router.replace("/ai/attente");
  }, [account, ready, router]);

  if (!ready || !funzaIsOpen(account)) {
    return (
      <div className="funza-splash">
        <div className="funza-splash-card">
          <img src="/ai/logo.png" alt="FUNZA AI" className="funza-logo-float mx-auto h-16 w-auto object-contain" />
          <p className="mt-4 text-sm font-semibold text-[#16325c]">FUNZA prépare ton espace…</p>
        </div>
      </div>
    );
  }

  const roleLabel =
    account.role === "teacher"
      ? "Enseignant"
      : account.role === "director"
        ? "Direction"
        : account.role === "parent"
          ? "Parent"
          : "Élève";
  const identity = { name: account.fullName, role: `${roleLabel} · ${account.grade}` };
  const mainNav = MAIN_NAV.filter((item) => item.roles.includes(account.role));
  const dockCols =
    mainNav.length >= 4 ? "grid-cols-4" : mainNav.length === 3 ? "grid-cols-3" : "grid-cols-2";

  return (
    <div className="funza-app flex h-dvh max-h-dvh flex-col overflow-hidden pb-[calc(4.75rem+var(--pwa-safe-bottom))] text-[#16325c] lg:pb-0">
      <div className="funza-aurora" aria-hidden>
        <span />
        <span />
        <span />
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 gap-3 overflow-hidden p-3">
        <aside className="funza-aside hidden min-h-0 w-[248px] shrink-0 flex-col overflow-y-auto rounded-[28px] px-3 py-5 text-white lg:flex">
          <div className="px-2 pb-5 text-center">
            <img src="/ai/logo.png" alt="FUNZA AI" className="funza-logo-float mx-auto h-auto w-[176px] object-contain" />
          </div>

          <nav className="space-y-1">
            {mainNav.map((item) => {
              const active = pathname === item.href || (item.href === "/ai" && pathname === "/ai/tutor");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`funza-nav-item flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                    active ? "funza-nav-item--active" : ""
                  }`}
                >
                  <NavIcon name={item.icon} />
                  <span>
                    <span className="block text-[13px] font-semibold leading-tight">{item.label}</span>
                    {item.hint ? <span className="block text-[11px] text-white/70">{item.hint}</span> : null}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="my-4 h-px bg-white/10" />

          <nav className="space-y-1">
            {SIDE_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.label === "Déconnexion") void clearAccount();
                }}
                className="funza-nav-item flex items-center gap-3 rounded-2xl px-3 py-2 text-[13px] text-white/85"
              >
                <NavIcon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-auto px-2 pt-5">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-lg">🇨🇩</span>
              <p className="text-[12px] leading-snug text-white/80">Une éducation intelligente pour une RDC plus forte.</p>
            </div>
            <p className="mt-4 text-center text-sm font-black tracking-[0.18em] text-[#4da3ff]">MMC SARL</p>
            {account.role === "director" ? (
              <Link href="/#dashboard" className="mt-3 block text-center text-[11px] text-white/70 hover:text-white">
                Tableau de bord Okapi
              </Link>
            ) : null}
            <Link href="/#funza" className="mt-3 block text-center text-[11px] text-white/50 hover:text-white">
              Retour à Okapi
            </Link>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="funza-header mb-3 flex shrink-0 items-center justify-between gap-2 rounded-[22px] px-3 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Link href="/ai" className="flex items-center gap-2 text-sm font-semibold text-[#1d6bff]">
                <img src="/ai/logo.png" alt="FUNZA AI" className="h-10 w-auto object-contain lg:hidden" />
                <span className="hidden items-center gap-2 lg:flex">
                  <HomeIcon />
                  Accueil
                </span>
              </Link>
              <button type="button" className="flex max-w-[46vw] items-center gap-2 truncate rounded-full bg-[#f4f7fd] px-3 py-1.5 text-sm font-semibold text-[#16325c] ring-1 ring-[#e1e8f5]">
                <SchoolIcon />
                <span className="truncate">{account.schoolName}</span>
                <span className="text-[#8aa0c2]">▾</span>
              </button>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" className="funza-btn relative grid h-10 w-10 place-items-center rounded-full bg-[#f4f7fd] text-[#1d6bff]">
                <span className="funza-bell">
                  <BellIcon />
                </span>
                <span className="funza-badge absolute -right-0.5 -top-0.5 grid place-items-center rounded-full bg-[#ef4444] font-bold text-white">
                  3
                </span>
              </button>
              <div className="flex items-center gap-2">
                <AccountAvatar account={account} className="h-10 w-10 rounded-full object-cover" />
                <div className="hidden sm:block">
                  <p className="text-sm font-bold leading-tight">{identity.name}</p>
                  <p className="text-[11px] text-[#6d82a6]">{identity.role}</p>
                </div>
                <span className="text-[#8aa0c2]">▾</span>
              </div>
            </div>
          </header>

          <div className={flush ? "funza-stage h-full min-h-0 flex-1 overflow-hidden" : "funza-stage funza-card min-h-0 flex-1 overflow-y-auto rounded-[24px] p-4"}>
            {children}
          </div>
        </div>
      </div>

      <nav className="funza-dock fixed inset-x-0 bottom-0 z-30 border-t border-white/10 px-2 pb-[var(--pwa-safe-bottom)] pt-2 text-white lg:hidden">
        <div className={`mx-auto grid max-w-lg ${dockCols} gap-1`}>
          {mainNav.map((item) => {
            const active = pathname === item.href || (item.href === "/ai" && pathname === "/ai/tutor");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[13px] font-semibold ${
                  active ? "funza-nav-item--active" : "text-white/80"
                }`}
              >
                <NavIcon name={item.icon} />
                <span className="truncate">{item.label.replace("FUNZA ", "").replace("Mon Espace", "Espace")}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function NavIcon({ name }: { name: string }) {
  const common = "h-5 w-5 shrink-0";
  if (name === "cap") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 10 12 5l9 5-9 5-9-5Z" />
        <path d="M7 12.5v4.2c0 .8 2.2 2.3 5 2.3s5-1.5 5-2.3v-4.2" />
      </svg>
    );
  }
  if (name === "tutor") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="8" r="3" />
        <path d="M5 19a7 7 0 0 1 14 0" />
        <path d="M16.5 7.5 19 6" />
      </svg>
    );
  }
  if (name === "teacher") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="8" r="3" />
        <path d="M5 19a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  if (name === "exam") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M7 4h8l4 4v12H7z" />
        <path d="M15 4v4h4M9 12h6M9 16h4" />
      </svg>
    );
  }
  if (name === "chart") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M5 19V9M10 19V5M15 19v-7M20 19V8" />
      </svg>
    );
  }
  if (name === "gear") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
      </svg>
    );
  }
  if (name === "help") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="8" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.8.4-1.4 1-1.4 1.9V14" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  if (name === "logout") {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M10 7V5a2 2 0 0 1 2-2h7v18h-7a2 2 0 0 1-2-2v-2" />
        <path d="M4 12h10M7 9l-3 3 3 3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={common} fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3" />
      <path d="M5 19a7 7 0 0 1 14 0" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <path d="M12 4 4 10.5V20h5v-6h6v6h5v-9.5L12 4Z" />
    </svg>
  );
}

function SchoolIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#1d6bff]" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 10 12 4l9 6" />
      <path d="M5 10v8h14v-8" />
      <path d="M10 18v-4h4v4" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 16h12l-1.2-2.2a6 6 0 0 1-.8-3V10a4 4 0 1 0-8 0v.8c0 1.1-.3 2.1-.8 3L6 16Z" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </svg>
  );
}
