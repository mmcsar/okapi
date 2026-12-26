"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { StudioFileId } from "@/components/okapi-studio";
import { useOkapiPreviewBridge } from "@/hooks/use-okapi-preview-bridge";
import {
  OKAPI_PREVIEW_SANDBOX,
  injectOkapiRuntime,
  resolveOkapiCloudStatus,
} from "@/lib/okapi-runtime";

const OkapiStudio = dynamic(
  () =>
    import("@/components/okapi-studio").then((m) => m.OkapiStudio),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[320px] items-center justify-center okapi-studio-shell text-sm text-[var(--okapi-studio-muted)]">
        Ouverture Okapi Studio…
      </div>
    ),
  },
);

export type WorkspaceTab =
  | "preview"
  | "studio"
  | "code"
  | "sql"
  | "api"
  | "docs";

type WorkspacePanelProps = {
  title: string;
  html: string | null;
  react: string | null;
  reactNative: string | null;
  nextjs: string | null;
  packageJson?: string | null;
  sql: string | null;
  api: string | null;
  python: string | null;
  requirements?: string | null;
  flutter: string | null;
  pubspec?: string | null;
  readme: string | null;
  sending: boolean;
  device: "mobile" | "desktop";
  onDeviceChange: (device: "mobile" | "desktop") => void;
  shareBusy: boolean;
  shareUrl: string | null;
  onShare: () => void;
  onExportHtml: () => void;
  onExportSql: () => void;
  onExportApi: () => void;
  onExportReadme: () => void;
  onExportZip?: () => void;
  onChangeArtifact: (id: StudioFileId, value: string) => void;
  onSaveCloud?: (opts?: { silent?: boolean }) => void | Promise<boolean>;
  onStudioCommitted?: (fileId: StudioFileId, content: string) => void;
  cloudStatus?: string | null;
  engine?: string;
  /** Secteur Accueil pour agents métier Studio */
  sector?: string;
  /** Projet cloud — active Preview données réelles */
  projectId?: string | null;
  accessToken?: string | null;
  /** Bump when a new generation finishes to focus Preview */
  focusPreviewKey?: number;
  /** Bump to open Studio (mode Dev) */
  focusStudioKey?: number;
  /** Seed Agent Studio after Accueil generate */
  studioSeedKey?: number;
  studioSeedMessages?: { role: "user" | "assistant"; content: string }[];
  /** Mode Studio immersif : full-bleed, chrome minimal */
  immersive?: boolean;
  /** Quitter le mode Studio (retour Agent Accueil) */
  onLeaveStudio?: () => void;
  /** Nouveau projet vide (reste en Studio) */
  onNewProject?: () => void;
};

const TABS: { id: WorkspaceTab; label: string }[] = [
  { id: "preview", label: "Preview" },
  { id: "studio", label: "Studio" },
  { id: "code", label: "Code" },
  { id: "sql", label: "SQL" },
  { id: "api", label: "API" },
  { id: "docs", label: "Docs" },
];

/** Accueil Agent : Preview/Code — pas d’IDE Studio (réservé à #studio). */
const AGENT_TABS = TABS.filter((t) => t.id !== "studio");

function CodeView({
  value,
  empty,
  languageLabel,
  dark = false,
}: {
  value: string | null;
  empty: string;
  languageLabel: string;
  dark?: boolean;
}) {
  if (!value) {
    return (
      <div className="flex h-full min-h-[280px] flex-col items-center justify-center px-6 text-center">
        <p
          className={`font-[family-name:var(--font-syne)] text-base font-bold ${
            dark ? "text-[#c8ddd2]/70" : "text-okapi-ink/45"
          }`}
        >
          Pas encore de {languageLabel}
        </p>
        <p
          className={`mt-2 max-w-sm text-sm ${
            dark ? "text-[#8aa89a]" : "text-okapi-ink/40"
          }`}
        >
          {empty}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={`flex items-center justify-between border-b px-3 py-1.5 ${
          dark ? "border-white/10" : "border-[var(--okapi-stroke)]"
        }`}
      >
        <span
          className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
            dark ? "text-[#8aa89a]" : "text-okapi-ink/35"
          }`}
        >
          {languageLabel}
        </span>
        <span className={`text-[10px] ${dark ? "text-[#5f766a]" : "text-okapi-ink/30"}`}>
          {value.length.toLocaleString("fr-FR")} car.
        </span>
      </div>
      <pre className="okapi-studio-code min-h-0 flex-1 overflow-auto p-4 text-[12px] leading-relaxed">
        <code className="whitespace-pre-wrap break-words font-mono">{value}</code>
      </pre>
    </div>
  );
}

export function WorkspacePanel({
  title,
  html,
  react,
  reactNative,
  nextjs,
  packageJson = null,
  sql,
  api,
  python,
  requirements = null,
  flutter,
  pubspec = null,
  readme,
  sending,
  device,
  onDeviceChange,
  shareBusy,
  shareUrl,
  onShare,
  onExportHtml,
  onExportSql,
  onExportApi,
  onExportReadme,
  onExportZip,
  onChangeArtifact,
  onSaveCloud,
  onStudioCommitted,
  cloudStatus = null,
  engine = "flash",
  sector,
  projectId = null,
  accessToken = null,
  focusPreviewKey = 0,
  focusStudioKey = 0,
  studioSeedKey = 0,
  studioSeedMessages,
  immersive = false,
  onLeaveStudio,
  onNewProject,
}: WorkspacePanelProps) {
  const [tab, setTab] = useState<WorkspaceTab>(immersive ? "studio" : "preview");
  const [prevFocusPreviewKey, setPrevFocusPreviewKey] = useState(focusPreviewKey);
  const [prevFocusStudioKey, setPrevFocusStudioKey] = useState(focusStudioKey);
  const [prevImmersive, setPrevImmersive] = useState(immersive);
  const [previewKey, setPreviewKey] = useState(0);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  useOkapiPreviewBridge(previewIframeRef, projectId);

  const liveHtml = useMemo(() => {
    if (!html) return html;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return injectOkapiRuntime(html, {
      projectId: projectId ?? null,
      parentOrigin: origin,
    });
  }, [html, projectId]);

  const prevProjectIdRef = useRef(projectId);
  useEffect(() => {
    const prev = prevProjectIdRef.current;
    prevProjectIdRef.current = projectId;
    if (projectId && projectId !== prev) {
      setPreviewKey((k) => k + 1);
    }
  }, [projectId]);

  const previewCloud = useMemo(
    () =>
      resolveOkapiCloudStatus({
        projectId,
        accessToken,
      }),
    [projectId, accessToken],
  );

  if (focusPreviewKey !== prevFocusPreviewKey) {
    setPrevFocusPreviewKey(focusPreviewKey);
    if (focusPreviewKey > 0) setTab("preview");
  }

  if (focusStudioKey !== prevFocusStudioKey) {
    setPrevFocusStudioKey(focusStudioKey);
    // Sur Accueil Agent, ignore les kicks Studio — reste en Preview
    if (immersive && focusStudioKey > 0) setTab("studio");
  }

  if (immersive !== prevImmersive) {
    setPrevImmersive(immersive);
    if (immersive) setTab("studio");
    else if (tab === "studio") setTab("preview");
  }

  const exportForTab = () => {
    if (tab === "preview" || tab === "code" || tab === "studio") onExportHtml();
    else if (tab === "sql") onExportSql();
    else if (tab === "api") onExportApi();
    else onExportReadme();
  };

  const canExport = Boolean(
    html ||
      react ||
      reactNative ||
      nextjs ||
      sql ||
      api ||
      python ||
      flutter ||
      readme,
  );

  const exportLabel =
    tab === "sql"
      ? "Exporter SQL"
      : tab === "api"
        ? "Exporter API"
        : tab === "docs"
          ? "Exporter Docs"
          : "Exporter HTML";

  const studioBleed = immersive;

  return (
    <section
      className={`flex min-h-0 flex-1 flex-col lg:min-h-0 ${
        studioBleed
          ? "okapi-studio-shell h-full min-h-0"
          : "min-h-0 flex-1 bg-[linear-gradient(180deg,rgba(223,230,225,0.85),rgba(232,238,233,0.9))] lg:min-h-[48vh]"
      }`}
    >
      {studioBleed ? (
        <div className="okapi-studio-chrome flex h-10 shrink-0 items-center justify-between gap-2 border-b px-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            <span className="mr-2 hidden max-w-[140px] shrink-0 truncate font-[family-name:var(--font-syne)] text-[12px] font-bold tracking-tight text-[#eef6f1] sm:inline">
              {title || "Okapi Studio"}
            </span>
            {(
              [
                ["studio", "Studio"],
                ["preview", "Preview"],
                ["sql", "SQL"],
                ["api", "API"],
                ["docs", "Docs"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`okapi-studio-tab shrink-0 px-2.5 py-1 text-[11px] font-medium ${
                  tab === id
                    ? "okapi-studio-tab--active"
                    : "text-[#7d9588]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onNewProject ? (
              <button
                type="button"
                onClick={onNewProject}
                className="okapi-studio-tab hidden px-2 py-1 text-[11px] font-medium text-[#9bb0a4] sm:inline"
                title="Effacer les fichiers et démarrer un projet vide"
              >
                Nouveau
              </button>
            ) : null}
            {!accessToken ? (
              <span
                className="hidden max-w-[140px] truncate text-[10px] text-[#7d9588] sm:inline"
                title="Génération et Preview locale sans compte. Connexion pour sauver."
              >
                Invité
              </span>
            ) : null}
            {onSaveCloud ? (
              <button
                type="button"
                onClick={() => void onSaveCloud()}
                className="okapi-studio-btn-amber px-2.5 py-1 text-[11px]"
                title={
                  accessToken
                    ? "Sauvegarder le projet sur ton compte (Ctrl+S)"
                    : "Connexion requise pour sauver — tu peux déjà générer sans compte"
                }
              >
                Sauver
              </button>
            ) : null}
            {cloudStatus ? (
              <span className="hidden max-w-[88px] truncate text-[10px] text-[#7d9588] sm:inline">
                {cloudStatus}
              </span>
            ) : null}
            {onLeaveStudio ? (
              <button
                type="button"
                onClick={onLeaveStudio}
                className="okapi-studio-tab px-2 py-1 text-[11px] font-medium text-[#9bb0a4]"
                title="Retour Agent Accueil"
              >
                ← Agent
              </button>
            ) : null}
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--okapi-stroke)] px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {AGENT_TABS.map((item) => {
            const active = tab === item.id;
            const badge =
              item.id === "sql"
                ? sql
                : item.id === "api"
                  ? api
                  : item.id === "docs"
                    ? readme
                    : item.id === "code"
                      ? html || react || reactNative || nextjs
                      : true;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-okapi-forest text-white"
                    : "text-okapi-ink/50 hover:bg-white/70 hover:text-okapi-ink"
                }`}
              >
                {item.label}
                {badge && item.id !== "preview" ? (
                  <span
                    className={`ml-1 inline-block h-1.5 w-1.5 rounded-full ${
                      active ? "bg-okapi-amber" : "bg-okapi-leaf"
                    }`}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onNewProject ? (
            <button
              type="button"
              onClick={onNewProject}
              className="rounded-xl border border-[var(--okapi-stroke)] bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-okapi-ink/70 hover:bg-white"
              title="Effacer les fichiers et démarrer un projet vide"
            >
              Nouveau projet
            </button>
          ) : null}
          {onSaveCloud ? (
            <button
              type="button"
              onClick={() => void onSaveCloud()}
              className="rounded-xl bg-okapi-forest px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-okapi-leaf"
              title="Sauvegarder tous les fichiers sur ton compte"
            >
              Sauvegarder
            </button>
          ) : null}
          {cloudStatus ? (
            <span className="max-w-[140px] truncate text-[10px] font-medium text-okapi-ink/45">
              {cloudStatus}
            </span>
          ) : null}
          {canExport && onExportZip ? (
            <button
              type="button"
              onClick={onExportZip}
              className="rounded-xl border border-okapi-forest/30 bg-okapi-forest/10 px-3 py-1.5 text-[11px] font-semibold text-okapi-forest hover:bg-okapi-forest/15"
            >
              ZIP projet
            </button>
          ) : null}
          {canExport ? (
            <button
              type="button"
              onClick={exportForTab}
              className="rounded-xl border border-[var(--okapi-stroke)] bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-okapi-ink/70 hover:bg-white"
            >
              {exportLabel}
            </button>
          ) : null}

          {html ? (
            <button
              type="button"
              onClick={onShare}
              disabled={shareBusy}
              className="rounded-xl bg-okapi-forest px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
            >
              {shareBusy ? "…" : shareUrl ? "Lien prêt" : "Partager"}
            </button>
          ) : null}

          {tab === "preview" ? (
            <div className="flex rounded-full border border-[var(--okapi-stroke)] bg-white/70 p-0.5 sm:hidden">
              <button
                type="button"
                onClick={() => onDeviceChange("mobile")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  device === "mobile"
                    ? "bg-okapi-forest text-white"
                    : "text-okapi-ink/50"
                }`}
              >
                Mobile
              </button>
              <button
                type="button"
                onClick={() => onDeviceChange("desktop")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  device === "desktop"
                    ? "bg-okapi-forest text-white"
                    : "text-okapi-ink/50"
                }`}
              >
                Desktop
              </button>
            </div>
          ) : null}

          <p className="hidden text-[11px] text-okapi-ink/35 sm:block">
            {sending
              ? "En cours…"
              : tab === "studio"
                ? "Studio Dev"
                : title.slice(0, 28)}
          </p>
        </div>
      </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "studio" && immersive ? (
          <OkapiStudio
            title={title}
            html={html}
            react={react}
            reactNative={reactNative}
            nextjs={nextjs}
            packageJson={packageJson}
            sql={sql}
            api={api}
            python={python}
            requirements={requirements}
            flutter={flutter}
            pubspec={pubspec}
            readme={readme}
            showPreview
            engine={engine}
            sector={sector}
            projectId={projectId}
            accessToken={accessToken}
            seedKey={studioSeedKey}
            seedMessages={studioSeedMessages}
            onChangeFile={onChangeArtifact}
            onCommitted={onStudioCommitted}
            onSaveCloud={onSaveCloud}
            onNewProject={onNewProject}
          />
        ) : null}

        {tab === "preview" ? (
          <div className="flex flex-1 items-center justify-center overflow-auto p-4 lg:p-6">
            {sending && !html ? (
              <div
                className={`preview-shimmer flex flex-col items-center justify-center rounded-[28px] border border-[var(--okapi-stroke)] ${
                  device === "mobile"
                    ? "h-[640px] w-full max-w-[360px]"
                    : "h-[min(720px,100%)] w-full max-w-4xl"
                }`}
              >
                <p className="font-[family-name:var(--font-syne)] text-lg font-bold text-okapi-ink/50">
                  Okapi construit…
                </p>
                <p className="mt-2 text-sm text-okapi-ink/35">
                  Preview · Studio · Code · SQL
                </p>
              </div>
            ) : html ? (
              <div
                className={
                  device === "mobile"
                    ? "phone-frame h-[min(720px,100%)] w-full max-w-[360px]"
                    : "h-full w-full max-w-5xl overflow-hidden rounded-[24px] border border-[var(--okapi-stroke)] bg-white"
                }
              >
                <div
                  className={`flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[10px] ${
                    immersive
                      ? "border-white/10 bg-[#0a1410] text-[#8aa89a]"
                      : "border-[var(--okapi-stroke)] bg-okapi-mist/80 text-okapi-ink/55"
                  }`}
                >
                  <span className="font-semibold uppercase tracking-wide">
                    Preview · HTML
                  </span>
                  <span
                    title={previewCloud.hint}
                    className={
                      previewCloud.tone === "ok"
                        ? "font-semibold text-emerald-700"
                        : "font-semibold text-amber-700"
                    }
                  >
                    {previewCloud.label}
                  </span>
                </div>
                <iframe
                  key={previewKey}
                  ref={previewIframeRef}
                  title={title}
                  srcDoc={liveHtml || ""}
                  sandbox={OKAPI_PREVIEW_SANDBOX}
                  referrerPolicy="no-referrer"
                  className={`w-full bg-white ${
                    device === "mobile"
                      ? "h-[640px] pt-6"
                      : "h-[calc(100%-28px)] min-h-[530px]"
                  }`}
                />
              </div>
            ) : (
              <p
                className={`text-sm ${
                  immersive ? "text-[#8aa89a]" : "text-okapi-ink/40"
                }`}
              >
                La preview apparaîtra ici.
              </p>
            )}
          </div>
        ) : null}

        {tab === "code" ? (
          <CodeView
            value={html}
            languageLabel="HTML"
            empty="Génère une app pour voir le code source ici."
            dark={immersive}
          />
        ) : null}

        {tab === "sql" ? (
          <CodeView
            value={sql}
            languageLabel="Schéma SQL"
            empty="Demande un projet fullstack (auth, base, CRUD…) pour générer le schéma."
            dark={immersive}
          />
        ) : null}

        {tab === "api" ? (
          <CodeView
            value={api}
            languageLabel="API TypeScript"
            empty="Les routes API apparaissent en mode fullstack."
            dark={immersive}
          />
        ) : null}

        {tab === "docs" ? (
          <CodeView
            value={readme}
            languageLabel="README"
            empty="Le guide d’installation apparaît avec un projet fullstack."
            dark={immersive}
          />
        ) : null}
      </div>
    </section>
  );
}
