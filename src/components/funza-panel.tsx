"use client";

import { FUNZA_MODULES, funzaUrl } from "@/lib/funza";

type FunzaPanelProps = {
  onBack?: () => void;
};

function openFunza(path: string) {
  window.location.assign(funzaUrl(path));
}

export function FunzaPanel({ onBack }: FunzaPanelProps) {
  return (
    <main className="app-shell ml-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:ml-3">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--okapi-stroke)] px-4 py-4 lg:px-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-okapi-gold-deep">
            Éducation · MMC SARL · Verrouillé
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-syne)] text-2xl font-bold tracking-tight">
            <span className="okapi-gold-text">FUNZA</span>
          </h1>
          <p className="mt-1 max-w-xl text-sm text-okapi-ink/50">
            Un enseignant <span className="okapi-gold-text font-semibold">augmenté</span>, un élève accompagné, une école intelligente.
            L’espace scolaire reste fermé tant que MMC n’a pas accordé l’accès.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="rounded-2xl border border-[var(--okapi-stroke)] bg-white/70 px-4 py-2 text-sm font-medium text-okapi-ink/70"
            >
              Retour
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openFunza("/ai")}
            className="okapi-gold-button rounded-2xl px-4 py-2 text-sm font-semibold"
          >
            Ouvrir FUNZA
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-2">
          {FUNZA_MODULES.map((module) => (
            <button
              key={module.id}
              type="button"
              onClick={() => openFunza(module.path)}
              className="rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 p-5 text-left transition hover:border-okapi-forest/30 hover:bg-white"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-okapi-gold-deep">
                {module.role}
              </p>
              <h2 className="mt-2 font-[family-name:var(--font-syne)] text-xl font-bold">
                {module.title}
              </h2>
              <p className="mt-1 text-sm text-okapi-ink/55">{module.text}</p>
            </button>
          ))}
          <button
            type="button"
            onClick={() => window.location.assign("/#dashboard")}
            className="rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 p-5 text-left transition hover:border-okapi-forest/30 hover:bg-white"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-okapi-gold-deep">
              Direction · MMC
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-syne)] text-xl font-bold">
              Tableau FUNZA
            </h2>
            <p className="mt-1 text-sm text-okapi-ink/55">
              Les indicateurs de l&apos;école sont dans le tableau de bord Okapi.
            </p>
          </button>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <div className="rounded-[24px] border border-[var(--okapi-stroke)] bg-okapi-mist/80 p-5">
            <h2 className="font-[family-name:var(--font-syne)] text-lg font-bold">
              Compte élève ou enseignant
            </h2>
            <p className="mt-1 text-sm text-okapi-ink/55">
              Pas de SMS. Tu crées le compte, MMC valide depuis le tableau de bord.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openFunza("/ai/login")}
                className="okapi-gold-button rounded-2xl px-4 py-2 text-sm font-semibold"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => openFunza("/ai/signup")}
                className="rounded-2xl border border-[var(--okapi-stroke)] bg-white px-4 py-2 text-sm font-semibold text-okapi-ink/80"
              >
                Demander l’accès
              </button>
            </div>
          </div>
          <div className="rounded-[24px] border border-[var(--okapi-stroke)] bg-okapi-mist/80 p-5">
            <h2 className="font-[family-name:var(--font-syne)] text-lg font-bold">
              Espace école
            </h2>
            <p className="mt-1 text-sm text-okapi-ink/55">
              Direction et enseignants, après validation MMC. Pas de code SMS.
            </p>
            <button
              type="button"
              onClick={() => openFunza("/school/login")}
              className="mt-4 rounded-2xl border border-[var(--okapi-stroke)] bg-white px-4 py-2 text-sm font-semibold text-okapi-ink/80"
            >
              Connexion école
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
