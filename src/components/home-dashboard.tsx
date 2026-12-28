"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import {
  assistantDisplayText,
  dedupeRepeatedAssistantText,
  dropUnclosedChatMarkers,
  polishAssistantProse,
  stripChatMarkdown,
  stripModelSafetyFooter,
} from "@/lib/llm-errors";
import {
  extractSvgFromAssistant,
  svgToDataUrl,
} from "@/lib/chat-diagram";
import {
  extractCalendarFromAssistant,
  formatCalendarAnswer,
  shouldServeCalendar,
  type CalendarPayload,
} from "@/lib/chat-calendar";
import { ChatYearCalendar } from "@/components/chat-year-calendar";
import { UserMenu } from "@/components/user-menu";
import { useOkapiAudio } from "@/hooks/use-okapi-audio";
import {
  downloadDataUrl,
  downloadImageUrl,
  fileToAttachedImage,
  imageFileFromClipboard,
  type AttachedImage,
} from "@/lib/image";
import {
  fileToChatDocument,
  fileToPdfAttachment,
  isChatDocumentFile,
  isPdfFile,
  type AttachedChatDocument,
} from "@/lib/chat-document";
import { downloadTextFile, downloadProjectZip, slugifyFilename } from "@/lib/export";
import {
  getStoredLanguage,
  speechLocaleFor,
  subscribeStoredLanguage,
  ttsLocaleFor,
  type OkapiLangCode,
} from "@/lib/i18n";
import {
  wantsAppBuild,
  wantsDebug,
  wantsImageGen,
  wantsVideoGen,
  extractImagePrompt,
  extractVideoPrompt,
  chatDeniedBuilder,
  getStoredAgentLane,
  setStoredAgentLane,
  subscribeStoredAgentLane,
} from "@/lib/intent";
import { stripUnsolicitedProof, wantsProof } from "@/lib/okapi-reasoning";
import { resolveGenerateMode, wantsLargeProject } from "@/lib/fullstack";
import {
  engineRequiresPaid,
  engineShortLabel,
  getStoredEngine,
  OKAPI_ENGINES,
  setStoredEngine,
  subscribeStoredEngine,
} from "@/lib/okapi-engine";
import type { OkapiProject } from "@/lib/supabase";
import type { OkapiArtifacts } from "@/lib/project-artifacts";
import {
  artifactsFromSnap,
  ensureReadmeArtifact,
  keepOrReplace,
  listFilledArtifactLabels,
} from "@/lib/project-artifacts";
import { parseGenerateStreamLine } from "@/lib/generate-stream";
import { stripOkapiRuntime } from "@/lib/okapi-runtime";
import {
  clearGuestDraft,
  readGuestDraft,
  writeGuestDraft,
} from "@/lib/guest-draft";
import {
  clearSessionMemory,
  formatSessionRecall,
  readSessionMemory,
  visibleHtmlHint,
  writeSessionMemory,
  type SessionArtifact,
} from "@/lib/session-memory";
import { WorkspacePanel } from "@/components/workspace-panel";
import {
  studioFileIdToArtifactKey,
  studioZipEntries,
  type StudioFileId,
} from "@/lib/studio-files";
import { coachNextStep } from "@/lib/okapi-intelligence";

type ChatSource = { title: string; url: string };

function askedProofBefore(
  list: { role: "user" | "assistant"; content: string }[],
  assistantIndex: number,
) {
  for (let j = assistantIndex - 1; j >= 0; j -= 1) {
    if (list[j]?.role === "user") return wantsProof(list[j].content);
  }
  return false;
}

function parseChatSources(header: string | null): ChatSource[] {
  if (!header) return [];
  try {
    const parsed = JSON.parse(decodeURIComponent(header)) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const title = String((item as { title?: unknown }).title ?? "").trim();
        const url = String((item as { url?: unknown }).url ?? "").trim();
        if (!title || !/^https?:\/\//i.test(url)) return null;
        return { title: title.slice(0, 120), url };
      })
      .filter((item): item is ChatSource => Boolean(item))
      .slice(0, 5);
  } catch {
    return [];
  }
}

function ChatCopy({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <div className="okapi-chat-copy">
      {parts.map((part, index) => {
        if (!/^https?:\/\//.test(part)) return <span key={index}>{part}</span>;
        const href = part.replace(/[),.;:!?]+$/g, "");
        const trail = part.slice(href.length);
        return (
          <span key={index}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="okapi-chat-link"
            >
              {href}
            </a>
            {trail}
          </span>
        );
      })}
    </div>
  );
}

type HomeDashboardProps = {
  section: string;
  resetKey?: number;
  /** Incrémente à chaque clic sidebar Studio pour forcer l’ouverture. */
  studioKick?: number;
  initialProject?: OkapiProject | null;
  /** Ouvre directement Okapi Studio (mode Dev). */
  openInStudio?: boolean;
  onGoHome?: () => void;
  onNavigate?: (id: string) => void;
};

function greetingFromHour(hour: number, lang: OkapiLangCode = "fr") {
  if (lang === "ln") {
    if (hour < 12) return "Mbote na tongo";
    if (hour < 18) return "Mbote";
    return "Mbote na mpokwa";
  }
  if (lang === "sw") {
    if (hour < 12) return "Habari za asubuhi";
    if (hour < 18) return "Habari za mchana";
    return "Habari za jioni";
  }
  if (lang === "en") {
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

const OKAPI_STARTERS = [
  {
    id: "ask",
    label: "Conseil métier",
    prompt:
      "Donne-moi 5 conseils concrets pour vendre au marché de Lubumbashi, en CDF et Mobile Money.",
    lane: "conseil" as const,
  },
  {
    id: "app",
    label: "Créer une app",
    prompt:
      "Crée une app pour une boutique à Gombe : catalogue, panier et paiement Mobile Money.",
    lane: "creer" as const,
  },
  {
    id: "funza",
    label: "FUNZA école",
    prompt: "",
    lane: "conseil" as const,
  },
] as const;

function composerFollowUp(status: string): "retry" | "quota" | null {
  if (/limite gratuite du jour|limite du jour|okapi_quota/i.test(status)) {
    return "quota";
  }
  if (/^en pause/i.test(status)) return null;
  if (
    /réessaie|indisponible|n[’']a pas pu|sollicité|crédit ia|trop de requ/i.test(
      status,
    )
  ) {
    return "retry";
  }
  return null;
}

export function HomeDashboard({
  section,
  resetKey = 0,
  studioKick = 0,
  initialProject = null,
  openInStudio = false,
  onGoHome,
  onNavigate,
}: HomeDashboardProps) {
  const { user, displayName, authFetch, signOut, accessToken } = useAuth();
  const [prompt, setPrompt] = useState("");
  const [sector, setSector] = useState<string>("Général");
  const [status, setStatus] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    {
      role: "user" | "assistant";
      content: string;
      imageUrl?: string;
      imageFallbacks?: string[];
      videoUrl?: string;
      calendar?: CalendarPayload;
      sources?: ChatSource[];
    }[]
  >([]);
  const [sending, setSending] = useState(false);
  /** Vrai seulement pendant une génération d’app — pas pour une réponse Agent. */
  const [buildingPreview, setBuildingPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewReact, setPreviewReact] = useState<string | null>(null);
  const [previewReactNative, setPreviewReactNative] = useState<string | null>(
    null,
  );
  const [previewNext, setPreviewNext] = useState<string | null>(null);
  const [previewPackageJson, setPreviewPackageJson] = useState<string | null>(
    null,
  );
  const [previewSql, setPreviewSql] = useState<string | null>(null);
  const [previewApi, setPreviewApi] = useState<string | null>(null);
  const [previewPython, setPreviewPython] = useState<string | null>(null);
  const [previewRequirements, setPreviewRequirements] = useState<string | null>(
    null,
  );
  const [previewFlutter, setPreviewFlutter] = useState<string | null>(null);
  const [previewPubspec, setPreviewPubspec] = useState<string | null>(null);
  const [previewReadme, setPreviewReadme] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState("Preview");
  const [workspaceFocusKey, setWorkspaceFocusKey] = useState(0);
  const [studioFocusKey, setStudioFocusKey] = useState(0);
  const [studioSeedKey, setStudioSeedKey] = useState(0);
  const [studioSeedMessages, setStudioSeedMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [studioHandoffReady, setStudioHandoffReady] = useState(false);
  const [debugArmed, setDebugArmed] = useState(false);
  const [devMode, setDevMode] = useState(false);
  const engine = useSyncExternalStore(
    subscribeStoredEngine,
    getStoredEngine,
    () => "flash" as const,
  );
  const [engineOpen, setEngineOpen] = useState(false);
  /** Abonnement actif → Pro autorisé. Invité / free → Flash seulement. */
  const [paidAccess, setPaidAccess] = useState(false);
  /** conseil = savoir/contenu (pas Studio) · creer = apps + handoff Studio */
  const agentLane = useSyncExternalStore(
    subscribeStoredAgentLane,
    getStoredAgentLane,
    () => "conseil" as const,
  );
  const [projectId, setProjectId] = useState<string | null>(null);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [voiceOut, setVoiceOut] = useState(false);
  const [draftVoice, setDraftVoice] = useState("");
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<AttachedChatDocument | null>(
    null,
  );
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const language = useSyncExternalStore(
    subscribeStoredLanguage,
    getStoredLanguage,
    () => "auto" as const,
  );
  // Stable on SSR + first paint to avoid hydration mismatch (Date differs server/client).
  const greeting = useSyncExternalStore(
    () => () => undefined,
    () => greetingFromHour(new Date().getHours(), language),
    () => "Bonjour",
  );
  const [copiedMsgKey, setCopiedMsgKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const pinningChatRef = useRef(false);
  const projectIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const devModeRef = useRef(false);
  const snapRef = useRef({
    html: null as string | null,
    react: null as string | null,
    reactNative: null as string | null,
    nextjs: null as string | null,
    packageJson: null as string | null,
    sql: null as string | null,
    api: null as string | null,
    python: null as string | null,
    requirements: null as string | null,
    flutter: null as string | null,
    pubspec: null as string | null,
    readme: null as string | null,
    title: "Preview",
    sector: "Général",
  });
  const saveBusyRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const saveDebounceRef = useRef<number | null>(null);
  const memoryReadyRef = useRef(false);

  useEffect(() => {
    snapRef.current = {
      html: previewHtml,
      react: previewReact,
      reactNative: previewReactNative,
      nextjs: previewNext,
      packageJson: previewPackageJson,
      sql: previewSql,
      api: previewApi,
      python: previewPython,
      requirements: previewRequirements,
      flutter: previewFlutter,
      pubspec: previewPubspec,
      readme: previewReadme,
      title: previewTitle,
      sector,
    };
  }, [
    previewHtml,
    previewReact,
    previewReactNative,
    previewNext,
    previewPackageJson,
    previewSql,
    previewApi,
    previewPython,
    previewRequirements,
    previewFlutter,
    previewPubspec,
    previewReadme,
    previewTitle,
    sector,
  ]);

  const promptRef = useRef("");
  const dictateBaseRef = useRef<string | null>(null);
  const pendingDictationSend = useRef(false);
  /** Cette réponse doit être dite : micro, ou bouton Voix. */
  const replyAloudRef = useRef(false);
  const sendingLock = useRef(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const stopKindRef = useRef<"pause" | "edit" | null>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const attachFileRef = useRef<(file: File) => void>(() => {});

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const file = imageFileFromClipboard(e.clipboardData);
      if (!file) return;
      const target = e.target as HTMLElement | null;
      const inComposer = Boolean(
        target && composerFormRef.current?.contains(target),
      );
      if (
        !inComposer &&
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      attachFileRef.current(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);
  const voiceOutRef = useRef(voiceOut);
  voiceOutRef.current = voiceOut;

  const onTranscript = useCallback((text: string, isFinal: boolean) => {
    const clean = text.trim();
    if (!clean) return;
    const base = (dictateBaseRef.current ?? "").trim();
    const full = base ? `${base} ${clean}` : clean;
    promptRef.current = full;
    setPrompt(full);
    setDraftVoice("");
    if (isFinal && !sendingLock.current) {
      dictateBaseRef.current = null;
      pendingDictationSend.current = true;
      replyAloudRef.current = true;
      queueMicrotask(() => {
        if (!pendingDictationSend.current || sendingLock.current) return;
        if (!promptRef.current.trim()) return;
        pendingDictationSend.current = false;
        composerFormRef.current?.requestSubmit();
      });
    }
  }, []);

  const listenLocale =
    language === "auto"
      ? (typeof navigator !== "undefined" && navigator.language) || "fr-FR"
      : speechLocaleFor(language);
  const speakLocale = language === "auto" ? null : ttsLocaleFor(language);
  const audio = useOkapiAudio(onTranscript, listenLocale, speakLocale);
  const {
    listening,
    speaking,
    supportedListen,
    supportedSpeak,
    audioError,
    toggleListen,
    stopListen,
    stopSpeak,
    toggleSpeak,
    speak,
    primeVoice,
  } = audio;
  useEffect(() => {
    promptRef.current = prompt;
  }, [prompt]);

  useEffect(() => {
    if (!user) {
      void Promise.resolve().then(() => setPaidAccess(false));
      const stored = getStoredEngine();
      if (engineRequiresPaid(stored)) {
        void Promise.resolve().then(() => {
          setStoredEngine("flash");
        });
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await authFetch("/api/billing/me");
        const data = (await res.json().catch(() => null)) as {
          subscription?: { active?: boolean };
        } | null;
        if (cancelled) return;
        const paid = Boolean(data?.subscription?.active);
        setPaidAccess(paid);
        if (!paid) {
          const stored = getStoredEngine();
          if (engineRequiresPaid(stored)) {
            setStoredEngine("flash");
          }
        }
      } catch {
        if (!cancelled) {
          setPaidAccess(false);
          const stored = getStoredEngine();
          if (engineRequiresPaid(stored)) {
            setStoredEngine("flash");
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, authFetch]);

  useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  // Après connexion : remonter le brouillon invité vers le cloud
  const guestRestoreRef = useRef(false);
  useEffect(() => {
    if (!user || guestRestoreRef.current) return;
    const draft = readGuestDraft();
    if (!draft) return;
    guestRestoreRef.current = true;

    void (async () => {
      try {
        setCloudStatus("Restauration brouillon…");
        setPreviewHtml(draft.html || null);
        setSector(draft.sector || "Général");
        snapRef.current = {
          ...snapRef.current,
          title: draft.title || "Projet Okapi",
          sector: draft.sector || "Général",
          html: draft.html || "",
          react: draft.artifacts.react ?? null,
          reactNative: draft.artifacts.reactNative ?? null,
          nextjs: draft.artifacts.nextjs ?? null,
          packageJson: draft.artifacts.packageJson ?? null,
          sql: draft.artifacts.sql ?? null,
          api: draft.artifacts.api ?? null,
          python: draft.artifacts.python ?? null,
          requirements: draft.artifacts.requirements ?? null,
          flutter: draft.artifacts.flutter ?? null,
          pubspec: draft.artifacts.pubspec ?? null,
          readme: draft.artifacts.readme ?? null,
        };
        const err = await persistProject({
          title: draft.title || "Projet Okapi",
          sector: draft.sector || "Général",
          html: draft.html || "",
          summary: draft.summary || "Brouillon invité restauré",
          artifacts: draft.artifacts,
        });
        if (err) {
          setCloudStatus("Brouillon local");
          setStatus(err);
          guestRestoreRef.current = false;
          return;
        }
        clearGuestDraft();
        setCloudStatus("Cloud · brouillon sauvé");
        setStatus("Ton brouillon invité a été sauvegardé sur ton compte.");
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              "✓ Brouillon récupéré après connexion — projet sauvé dans Mes projets.",
          },
        ]);
        onNavigate?.("studio");
      } catch {
        guestRestoreRef.current = false;
      }
    })();
    // persistProject est une fonction du composant ; on ne relance qu’au login
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    devModeRef.current = devMode;
  }, [devMode]);

  const openInStudioRef = useRef(openInStudio);
  useEffect(() => {
    openInStudioRef.current = openInStudio;
  }, [openInStudio]);

  useEffect(() => {
    void Promise.resolve().then(() => {
    setPrompt("");
    setStatus(null);
    setSending(false);
    setDraftVoice("");
    setAttachedImage(null);
    setAttachedDoc(null);
    setShareUrl(null);
    stopListen();
    stopSpeak();
    setMessages([]);
    const goStudio = openInStudioRef.current;
    if (initialProject) {
      setSector(initialProject.sector || "Général");
      setPreviewHtml(initialProject.html || null);
      setPreviewReact(initialProject.artifacts?.react ?? null);
      setPreviewReactNative(initialProject.artifacts?.reactNative ?? null);
      setPreviewNext(initialProject.artifacts?.nextjs ?? null);
      setPreviewPackageJson(initialProject.artifacts?.packageJson ?? null);
      setPreviewSql(
        initialProject.artifacts?.sql ??
          initialProject.backend_sql ??
          null,
      );
      setPreviewApi(
        initialProject.artifacts?.api ??
          initialProject.backend_api ??
          null,
      );
      setPreviewPython(initialProject.artifacts?.python ?? null);
      setPreviewRequirements(initialProject.artifacts?.requirements ?? null);
      setPreviewFlutter(initialProject.artifacts?.flutter ?? null);
      setPreviewPubspec(initialProject.artifacts?.pubspec ?? null);
      setPreviewReadme(
        initialProject.artifacts?.readme ??
          initialProject.backend_readme ??
          null,
      );
      setPreviewTitle(initialProject.title || "Preview");
      setCloudStatus("Cloud · projet ouvert");
      setProjectId(initialProject.id);
      projectIdRef.current = initialProject.id;
      setShareUrl(
        initialProject.is_public && initialProject.share_slug
          ? `/p/${initialProject.share_slug}`
          : null,
      );
      setDevMode(goStudio);
      setDebugArmed(false);
      if (goStudio) {
        setStudioFocusKey((k) => k + 1);
        setMessages([
          {
            role: "assistant",
            content: `Studio ouvert : ${initialProject.title}. Chat = conseils · Studio = code Okapi.`,
          },
        ]);
      } else {
        setWorkspaceFocusKey((k) => k + 1);
        setMessages([
          {
            role: "assistant",
            content: `Projet ouvert : ${initialProject.title}. Dis-moi ce dont tu as besoin.`,
          },
        ]);
      }
    } else {
      const remembered = resetKey === 0 ? readSessionMemory() : null;
      if (resetKey !== 0) clearSessionMemory();
      const art = remembered?.artifact;
      const hasArtifact = Boolean(
        art && (art.html?.trim() || art.files.length || art.readme?.trim()),
      );
      if (hasArtifact && art) {
        setSector(art.sector || "Général");
        setPreviewHtml(art.html || null);
        setPreviewReact(art.react ?? null);
        setPreviewReactNative(art.reactNative ?? null);
        setPreviewNext(art.nextjs ?? null);
        setPreviewPackageJson(art.packageJson ?? null);
        setPreviewSql(art.sql ?? null);
        setPreviewApi(art.api ?? null);
        setPreviewPython(art.python ?? null);
        setPreviewRequirements(art.requirements ?? null);
        setPreviewFlutter(art.flutter ?? null);
        setPreviewPubspec(art.pubspec ?? null);
        setPreviewReadme(art.readme ?? null);
        setPreviewTitle(art.title || "Preview");
        setCloudStatus("Artifact repris");
      } else {
        setSector("Général");
        setPreviewHtml(null);
        setPreviewReact(null);
        setPreviewReactNative(null);
        setPreviewNext(null);
        setPreviewPackageJson(null);
        setPreviewSql(null);
        setPreviewApi(null);
        setPreviewPython(null);
        setPreviewRequirements(null);
        setPreviewFlutter(null);
        setPreviewPubspec(null);
        setPreviewReadme(null);
        setPreviewTitle("Preview");
        setCloudStatus(null);
      }
      setProjectId(null);
      projectIdRef.current = null;
      setDevMode(goStudio);
      setDebugArmed(false);
      const prior = (remembered?.events ?? [])
        .filter((event) => event.text.trim())
        .map((event) => ({
          role: event.role,
          content: event.text,
          ...(event.calendar ? { calendar: event.calendar } : {}),
          ...(event.sources?.length ? { sources: event.sources } : {}),
        }));
      if (goStudio) {
        setStudioFocusKey((k) => k + 1);
        setMessages(
          prior.length
            ? prior
            : [
                {
                  role: "assistant",
                  content:
                    "Studio Okapi ouvert — tu peux générer sans compte. Connexion + Sauver pour garder le projet. Accepte pour appliquer les fichiers.",
                },
              ],
        );
      } else if (prior.length) {
        setMessages(prior);
      }
    }
    memoryReadyRef.current = true;
    });
    // openInStudio lu via ref : ne pas le mettre en deps (sinon ça efface la preview au clic Studio)
  }, [resetKey, initialProject, stopListen, stopSpeak]);

  useEffect(() => {
    if (!memoryReadyRef.current || sending) return;
    const snap = snapRef.current;
    const files = listFilledArtifactLabels(artifactsFromSnap(snap), snap.html);
    const note = [visibleHtmlHint(snap.html), (snap.readme ?? "").slice(0, 400)]
      .filter(Boolean)
      .join(" ")
      .slice(0, 900);
    const artifact: SessionArtifact | null = files.length
      ? {
          title: snap.title || previewTitle,
          sector: snap.sector || sector,
          files,
          note,
          html: snap.html || undefined,
          react: snap.react || undefined,
          reactNative: snap.reactNative || undefined,
          nextjs: snap.nextjs || undefined,
          packageJson: snap.packageJson || undefined,
          sql: snap.sql || undefined,
          api: snap.api || undefined,
          python: snap.python || undefined,
          requirements: snap.requirements || undefined,
          flutter: snap.flutter || undefined,
          pubspec: snap.pubspec || undefined,
          readme: snap.readme || undefined,
        }
      : null;
    const events = messages
      .filter((message) => message.content?.trim())
      .slice(-16)
      .map((message) => ({
        role: message.role,
        text: message.content,
        ...(message.calendar ? { calendar: message.calendar } : {}),
        ...(message.sources?.length ? { sources: message.sources } : {}),
      }));
    if (!events.length && !artifact) return;
    writeSessionMemory({ events, artifact });
  }, [
    messages,
    sending,
    previewHtml,
    previewReact,
    previewReactNative,
    previewNext,
    previewPackageJson,
    previewSql,
    previewApi,
    previewPython,
    previewRequirements,
    previewFlutter,
    previewPubspec,
    previewReadme,
    previewTitle,
    sector,
  ]);

  // Accueil Agent = jamais Studio immersif. Studio uniquement si openInStudio (#studio).
  useEffect(() => {
    void Promise.resolve().then(() => {
      if (!openInStudio) {
        setDevMode(false);
        return;
      }
      setDevMode(true);
      setDebugArmed(false);
      setStudioFocusKey((k) => k + 1);
    });
  }, [openInStudio, studioKick]);

  function onChatScroll() {
    if (pinningChatRef.current) return;
    const el = chatScrollRef.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = gap < 72;
  }

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    pinningChatRef.current = true;
    el.scrollTop = el.scrollHeight;
    const frame = window.requestAnimationFrame(() => {
      pinningChatRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, sending]);

  const isHome = section === "dashboard";
  const immersiveStudio = devMode;
  const split =
    Boolean(
      previewHtml ||
        previewReact ||
        previewReactNative ||
        previewNext ||
        previewPackageJson ||
        previewSql ||
        previewApi ||
        previewPython ||
        previewRequirements ||
        previewFlutter ||
        previewPubspec ||
        previewReadme,
    ) ||
    buildingPreview ||
    immersiveStudio;

  function leaveStudio() {
    setDevMode(false);
    onNavigate?.("home");
  }

  /** Efface workspace + conversation ; reste en Studio si déjà ouvert. */
  function startFreshProject(opts?: { stayInStudio?: boolean }) {
    const stay = opts?.stayInStudio ?? immersiveStudio;
    clearSessionMemory();
    stopSpeak();
    stopListen();
    setPreviewHtml(null);
    setPreviewReact(null);
    setPreviewReactNative(null);
    setPreviewNext(null);
    setPreviewPackageJson(null);
    setPreviewSql(null);
    setPreviewApi(null);
    setPreviewPython(null);
    setPreviewRequirements(null);
    setPreviewFlutter(null);
    setPreviewPubspec(null);
    setPreviewReadme(null);
    setPreviewTitle("Preview");
    setProjectId(null);
    projectIdRef.current = null;
    setCloudStatus(null);
    setDebugArmed(false);
    setStatus(null);
    setPrompt("");
    setSector("Général");
    setDevMode(stay);
    if (stay) {
      setStudioFocusKey((k) => k + 1);
      const welcome = {
        role: "assistant" as const,
        content:
          "Nouveau projet. Décris l’app à créer — Okapi génère les fichiers ici.",
      };
      setMessages([welcome]);
      setStudioSeedMessages([welcome]);
      setStudioSeedKey((k) => k + 1);
      onNavigate?.("studio");
    } else {
      setMessages([]);
      setStudioSeedMessages([]);
      setStudioSeedKey((k) => k + 1);
      onNavigate?.("home");
    }
  }

  function continueInStudio() {
    setDevMode(true);
    setDebugArmed(false);
    setStudioFocusKey((k) => k + 1);
    setStudioHandoffReady(false);
    onNavigate?.("studio");
  }

  async function persistProject(payload: {
    title: string;
    sector: string;
    html: string;
    summary?: string;
    artifacts?: OkapiArtifacts;
  }) {
    if (!user) {
      return "Connecte-toi pour sauvegarder en cloud (menu Connexion).";
    }

    try {
      const snap = snapRef.current;
      const artifacts = ensureReadmeArtifact(
        artifactsFromSnap({
          react: keepOrReplace(payload.artifacts?.react, snap.react),
          reactNative: keepOrReplace(
            payload.artifacts?.reactNative,
            snap.reactNative,
          ),
          nextjs: keepOrReplace(payload.artifacts?.nextjs, snap.nextjs),
          packageJson: keepOrReplace(
            payload.artifacts?.packageJson,
            snap.packageJson,
          ),
          sql: keepOrReplace(payload.artifacts?.sql, snap.sql),
          api: keepOrReplace(payload.artifacts?.api, snap.api),
          python: keepOrReplace(payload.artifacts?.python, snap.python),
          requirements: keepOrReplace(
            payload.artifacts?.requirements,
            snap.requirements,
          ),
          flutter: keepOrReplace(payload.artifacts?.flutter, snap.flutter),
          pubspec: keepOrReplace(payload.artifacts?.pubspec, snap.pubspec),
          readme: keepOrReplace(payload.artifacts?.readme, snap.readme),
          images: payload.artifacts?.images,
        }),
        { title: payload.title, hasHtml: Boolean(payload.html?.trim()) },
      );

      // Keep UI in sync if we synthesized a README
      if (artifacts.readme && artifacts.readme !== snap.readme) {
        snapRef.current = { ...snapRef.current, readme: artifacts.readme };
        setPreviewReadme(artifacts.readme);
      }

      const body = {
        title: payload.title,
        sector: payload.sector,
        html: stripOkapiRuntime(payload.html || ""),
        summary: payload.summary,
        // Full explicit bundle — server merges only present keys; we send all.
        artifacts: {
          react: artifacts.react ?? null,
          reactNative: artifacts.reactNative ?? null,
          nextjs: artifacts.nextjs ?? null,
          packageJson: artifacts.packageJson ?? null,
          sql: artifacts.sql ?? null,
          api: artifacts.api ?? null,
          python: artifacts.python ?? null,
          requirements: artifacts.requirements ?? null,
          flutter: artifacts.flutter ?? null,
          pubspec: artifacts.pubspec ?? null,
          readme: artifacts.readme ?? null,
          ...(artifacts.images?.length ? { images: artifacts.images } : {}),
        },
        sql: artifacts.sql ?? null,
        api: artifacts.api ?? null,
        readme: artifacts.readme ?? null,
      };

      const currentId = projectIdRef.current;
      if (currentId) {
        const res = await authFetch(`/api/projects/${currentId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as { error?: string; project?: OkapiProject };
        if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
        return null;
      }

      const res = await authFetch("/api/projects", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string; project?: OkapiProject };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? `Erreur ${res.status}`);
      }
      setProjectId(data.project.id);
      projectIdRef.current = data.project.id;
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Sauvegarde impossible";
    }
  }

  function applyStudioCommit(fileId: StudioFileId, content: string) {
    const key = studioFileIdToArtifactKey(fileId);
    const safe =
      fileId === "app.html" ? stripOkapiRuntime(content || "") : content;
    const next = safe || null;
    snapRef.current = { ...snapRef.current, [key]: next };
    onChangeArtifact(fileId, safe);
    scheduleCloudSave();
  }

  function scheduleCloudSave() {
    if (saveDebounceRef.current) {
      window.clearTimeout(saveDebounceRef.current);
    }
    saveDebounceRef.current = window.setTimeout(() => {
      saveDebounceRef.current = null;
      void saveCloudNow({ silent: true });
    }, 280);
  }

  async function saveCloudNow(opts?: { silent?: boolean }): Promise<boolean> {
    const snap = snapRef.current;
    if (
      !snap.html &&
      !snap.react &&
      !snap.reactNative &&
      !snap.nextjs &&
      !snap.packageJson &&
      !snap.sql &&
      !snap.api &&
      !snap.python &&
      !snap.requirements &&
      !snap.flutter &&
      !snap.pubspec &&
      !snap.readme
    ) {
      setCloudStatus("Rien à sauver");
      if (!opts?.silent) {
        setStatus("Rien à sauvegarder — génère ou édite d’abord.");
      }
      return false;
    }
    if (!user) {
      const snap = snapRef.current;
      writeGuestDraft({
        title: snap.title || prompt || "Projet Okapi",
        sector: snap.sector || sector,
        html: snap.html || "",
        summary: "Brouillon invité Okapi",
        artifacts: artifactsFromSnap(snap),
      });
      setCloudStatus("Brouillon local");
      if (!opts?.silent) {
        setStatus(
          "Brouillon gardé sur cet appareil. Connecte-toi pour le pousser en cloud.",
        );
        onNavigate?.("login");
      }
      return false;
    }
    if (saveBusyRef.current) {
      saveQueuedRef.current = true;
      // Ne pas renvoyer false trop tôt : la file va relancer. Attendre un peu.
      await new Promise((r) => window.setTimeout(r, 400));
      if (saveBusyRef.current) return false;
      return saveCloudNow({ silent: true });
    }
    saveBusyRef.current = true;
    setSaveBusy(true);
    setCloudStatus("Sauvegarde…");
    const err = await persistProject({
      title: snap.title || "Projet Okapi",
      sector: snap.sector,
      html: snap.html || "",
      summary: "Sauvegarde Studio Okapi",
      artifacts: artifactsFromSnap(snap),
    });
    saveBusyRef.current = false;
    setSaveBusy(false);
    if (saveQueuedRef.current) {
      saveQueuedRef.current = false;
      return saveCloudNow({ silent: true });
    }
    if (err) {
      setCloudStatus("Échec cloud");
      if (!opts?.silent) setStatus(err);
      return false;
    }
    const labels = listFilledArtifactLabels(artifactsFromSnap(snap), snap.html);
    setCloudStatus(
      labels.length ? `Cloud · ${labels.length} fichier${labels.length > 1 ? "s" : ""}` : "Cloud · à jour",
    );
    if (!opts?.silent) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: labels.length
            ? `Projet sauvegardé (${labels.join(", ")}).`
            : "Projet sauvegardé sur ton compte Okapi.",
        },
      ]);
    }
    return true;
  }

  async function onPickAttachment(file: File | null) {
    if (!file) return;
    try {
      if (
        file.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name)
      ) {
        setStatus("Préparation de l’image…");
        const img = await fileToAttachedImage(file);
        setAttachedDoc(null);
        setAttachedImage(img);
        setStatus("Image prête — Okapi pourra la lire.");
        return;
      }
      if (isPdfFile(file)) {
        setStatus("Lecture du PDF…");
        const pdf = await fileToPdfAttachment(file);
        setAttachedImage(pdf.pageImage);
        setAttachedDoc(pdf.document);
        setStatus(
          pdf.pageImage
            ? "PDF scanné prêt — Okapi lira les pages."
            : "PDF prêt — Okapi pourra le lire.",
        );
        return;
      }
      if (isChatDocumentFile(file)) {
        setStatus("Lecture du document…");
        const doc = await fileToChatDocument(file);
        setAttachedImage(null);
        setAttachedDoc(doc);
        setStatus("Document prêt — Okapi pourra l’analyser.");
        return;
      }
      setStatus(
        "Formats : image, PDF, Excel (.xlsx, .xls), .txt, .csv, .md, .json.",
      );
    } catch (err) {
      setAttachedImage(null);
      setAttachedDoc(null);
      setStatus(err instanceof Error ? err.message : "Fichier invalide");
    }
  }

  attachFileRef.current = (file) => {
    void onPickAttachment(file);
  };

  function exportHtml() {
    if (!previewHtml) return;
    downloadTextFile(
      previewHtml,
      `${slugifyFilename(previewTitle)}.html`,
    );
    setStatus(null);
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `HTML téléchargé : ${slugifyFilename(previewTitle)}.html`,
      },
    ]);
  }

  function exportSql() {
    if (!previewSql) return;
    downloadTextFile(
      previewSql,
      `${slugifyFilename(previewTitle)}-schema.sql`,
    );
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Schéma base téléchargé : ${slugifyFilename(previewTitle)}-schema.sql`,
      },
    ]);
  }

  function exportApi() {
    if (!previewApi) return;
    downloadTextFile(
      previewApi,
      `${slugifyFilename(previewTitle)}-api.ts`,
    );
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Routes API téléchargées : ${slugifyFilename(previewTitle)}-api.ts`,
      },
    ]);
  }

  function exportReadme() {
    if (!previewReadme) return;
    downloadTextFile(
      previewReadme,
      `${slugifyFilename(previewTitle)}-README.md`,
    );
  }

  function exportZip() {
    const slug = slugifyFilename(previewTitle);
    const ok = downloadProjectZip(
      studioZipEntries({
        html: previewHtml,
        react: previewReact,
        reactNative: previewReactNative,
        nextjs: previewNext,
        packageJson: previewPackageJson,
        sql: previewSql,
        api: previewApi,
        python: previewPython,
        requirements: previewRequirements,
        flutter: previewFlutter,
        pubspec: previewPubspec,
        readme: previewReadme,
      }),
      `${slug}-okapi`,
    );
    if (!ok) {
      setStatus("Rien à exporter — génère ou édite d’abord des fichiers.");
      return;
    }
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `ZIP téléchargé : ${slug}-okapi.zip`,
      },
    ]);
  }

  function onChangeArtifact(id: StudioFileId, value: string) {
    const key = studioFileIdToArtifactKey(id);
    const next = value || null;
    if (key === "html") setPreviewHtml(next);
    else if (key === "react") setPreviewReact(next);
    else if (key === "reactNative") setPreviewReactNative(next);
    else if (key === "nextjs") setPreviewNext(next);
    else if (key === "packageJson") setPreviewPackageJson(next);
    else if (key === "sql") setPreviewSql(next);
    else if (key === "api") setPreviewApi(next);
    else if (key === "python") setPreviewPython(next);
    else if (key === "requirements") setPreviewRequirements(next);
    else if (key === "flutter") setPreviewFlutter(next);
    else if (key === "pubspec") setPreviewPubspec(next);
    else if (key === "readme") setPreviewReadme(next);
  }

  async function shareProject() {
    if (!previewHtml) return;
    if (!user) {
      setStatus("Connecte-toi pour partager un lien public.");
      onNavigate?.("login");
      return;
    }

    setShareBusy(true);
    setStatus(null);
    try {
      let id = projectIdRef.current;
      if (!id) {
        const err = await persistProject({
          title: previewTitle || "Projet Okapi",
          sector,
          html: previewHtml,
          summary: "Partage public Okapi",
        });
        if (err) throw new Error(err);
        id = projectIdRef.current;
      }
      if (!id) throw new Error("Projet non sauvegardé.");

      const res = await authFetch(`/api/projects/${id}/share`, {
        method: "POST",
        body: JSON.stringify({ enabled: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        url?: string;
        project?: OkapiProject;
      };
      if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);

      const path = data.url || (data.project?.share_slug ? `/p/${data.project.share_slug}` : null);
      if (!path) throw new Error("Lien non généré.");
      const absolute = `${window.location.origin}${path}`;
      setShareUrl(path);
      try {
        await navigator.clipboard.writeText(absolute);
      } catch {
        /* ignore */
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Lien public prêt (copié) : ${absolute}`,
        },
      ]);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Partage impossible");
    } finally {
      setShareBusy(false);
    }
  }

  async function copyMessage(text: string, key: string) {
    const value = text.trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMsgKey(key);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopiedMsgKey(null), 1600);
    } catch {
      setStatus("Impossible de copier.");
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = (promptRef.current || prompt).trim();
    if (
      (!trimmed && !attachedImage && !attachedDoc) ||
      sending ||
      sendingLock.current
    ) {
      if (!trimmed && !attachedImage && !attachedDoc) {
        setStatus("Écris ta demande ou joins une image / un document.");
      }
      return;
    }
    sendingLock.current = true;
    stickToBottomRef.current = true;
    replyAloudRef.current = voiceOutRef.current || replyAloudRef.current;

    const imagePayload = attachedImage;
    const docPayload = attachedDoc;
    // Image ou document → agent chat (pas le builder HTML).
    const activeLang = getStoredLanguage();
    const largeAsk =
      !imagePayload && !docPayload && wantsLargeProject(trimmed);
    const debug =
      debugArmed ||
      (!imagePayload && !docPayload && wantsDebug(trimmed));
    // Vidéo temporairement masquée (HeyGen) — retirer le `false &&` pour réactiver.
    const videoGen =
      false &&
      !imagePayload &&
      !docPayload &&
      Boolean(trimmed) &&
      wantsVideoGen(trimmed);
    const imageGen =
      !videoGen &&
      !imagePayload &&
      !docPayload &&
      Boolean(trimmed) &&
      wantsImageGen(trimmed);
    // Debug + Preview = corriger l’app (les 2 lanes) ; sinon build selon lane
    const build =
      !imagePayload &&
      !docPayload &&
      !imageGen &&
      !videoGen &&
      (wantsAppBuild(trimmed, Boolean(previewHtml), agentLane) ||
        (debug && Boolean(previewHtml)));
    const mode = build
      ? resolveGenerateMode(
          trimmed,
          previewSql || previewApi || largeAsk ? "fullstack" : "auto",
        )
      : null;
    const historyForChat = messages
      .filter((m) => m.content?.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));
    const snap = snapRef.current;
    const artifactFiles = listFilledArtifactLabels(
      artifactsFromSnap(snap),
      snap.html,
    );
    const recall =
      formatSessionRecall({
        events: historyForChat.map((turn) => ({
          role: turn.role,
          text: turn.content,
        })),
        artifact: artifactFiles.length
          ? {
              title: snap.title || previewTitle,
              sector: snap.sector || sector,
              files: artifactFiles,
              note: [visibleHtmlHint(snap.html), (snap.readme ?? "").slice(0, 400)]
                .filter(Boolean)
                .join(" ")
                .slice(0, 900),
            }
          : null,
      }) || undefined;

    const started = Date.now();
    stopListen();
    stopSpeak();
    setDraftVoice("");
    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        content:
          trimmed ||
          (imagePayload
            ? `Image : ${imagePayload.name}`
            : docPayload
              ? `Document : ${docPayload.name}`
              : ""),
        imageUrl: imagePayload?.dataUrl,
      },
      {
        role: "assistant",
        content: videoGen
          ? "Okapi génère la vidéo…"
          : imageGen
            ? "Okapi génère l’image IA…"
            : build
            ? debug
              ? "Okapi debug… correction en cours…"
              : largeAsk
                ? engine === "pro"
                  ? "Okapi Pro — grand projet en cours…"
                  : "Okapi Flash — grand projet en cours…"
                : mode === "fullstack"
                  ? previewHtml
                    ? "Mise à jour fullstack (UI + base)…"
                    : "Génération fullstack (UI + base)…"
                  : previewHtml
                    ? "Mise à jour de la preview…"
                    : "Génération de la preview…"
            : debug
              ? "Okapi analyse le bug…"
              : "Okapi réfléchit…",
      },
    ]);
    setPrompt("");
    promptRef.current = "";
    dictateBaseRef.current = null;
    setAttachedImage(null);
    setAttachedDoc(null);
    setDebugArmed(false);
    setStatus(null);
    setSending(true);
    setBuildingPreview(Boolean(build));

    const abort = new AbortController();
    chatAbortRef.current = abort;
    const signal = abort.signal;

    const setAssistant = (
      content: string,
      imageUrl?: string,
      imageFallbacks?: string[],
      opts?: { live?: boolean; sources?: ChatSource[] },
    ) => {
      if (opts?.live) {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          next[next.length - 1] = {
            role: "assistant",
            content,
            ...(last?.imageUrl ? { imageUrl: last.imageUrl } : {}),
            ...(last?.imageFallbacks?.length
              ? { imageFallbacks: last.imageFallbacks }
              : {}),
            ...(last?.calendar ? { calendar: last.calendar } : {}),
            ...(opts.sources?.length
              ? { sources: opts.sources }
              : last?.sources?.length
                ? { sources: last.sources }
                : {}),
          };
          return next;
        });
        return;
      }
      const { calendar, textWithoutCalendar } =
        extractCalendarFromAssistant(content);
      const forSvg = calendar ? textWithoutCalendar : content;
      const { svg, textWithoutSvg } = extractSvgFromAssistant(forSvg);
      // Ne pas afficher un faux calendrier SVG du LLM si on a déjà le widget
      const svgUrl =
        calendar || /calendrier\s+20\d{2}/i.test(content)
          ? ""
          : svg
            ? svgToDataUrl(svg)
            : "";
      const body = calendar
        ? textWithoutCalendar
        : svg
          ? textWithoutSvg
          : content;
      const finalUrl = imageUrl || (svgUrl || undefined);
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: "assistant",
          content: body,
          ...(finalUrl ? { imageUrl: finalUrl } : {}),
          ...(imageFallbacks?.length ? { imageFallbacks } : {}),
          ...(calendar ? { calendar } : {}),
          ...(opts?.sources?.length ? { sources: opts.sources } : {}),
        };
        return next;
      });
    };

    try {
      // Calendrier local (dates exactes + widget) — ne dépend pas du LLM / HMR API.
      if (
        !imagePayload &&
        !docPayload &&
        !videoGen &&
        !imageGen &&
        !build &&
        shouldServeCalendar(trimmed, historyForChat)
      ) {
        setAssistant(formatCalendarAnswer(trimmed, historyForChat));
        setStatus(null);
        return;
      }

      if (videoGen) {
        setStudioHandoffReady(false);
        setDevMode(false);
        const brief = extractVideoPrompt(trimmed);
        const startRes = await fetch("/api/heygen/video", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: brief }),
        });
        const started = (await startRes.json().catch(() => null)) as {
          error?: string;
          sessionId?: string;
          videoId?: string | null;
          videoUrl?: string | null;
          status?: string;
          progress?: number | null;
        } | null;
        if (!startRes.ok) {
          throw new Error(started?.error ?? `Vidéo impossible (${startRes.status})`);
        }

        const showVideo = (url: string) => {
          setMessages((prev) => {
            const next = [...prev];
            next[next.length - 1] = {
              role: "assistant",
              content: `Voici ta vidéo${brief ? ` : « ${brief.slice(0, 140)} »` : ""}.`,
              videoUrl: url,
            };
            return next;
          });
        };

        if (started?.videoUrl) {
          showVideo(started.videoUrl);
          setStatus(null);
          return;
        }
        if (!started?.sessionId) {
          throw new Error("La vidéo n’a pas démarré.");
        }

        const deadline = Date.now() + 3.5 * 60_000;
        let videoId = started.videoId || "";
        while (Date.now() < deadline) {
          await new Promise((resolve) => window.setTimeout(resolve, 5000));
          const qs = new URLSearchParams({ sessionId: started.sessionId });
          if (videoId) qs.set("videoId", videoId);
          const pollRes = await fetch(`/api/heygen/video?${qs.toString()}`);
          const poll = (await pollRes.json().catch(() => null)) as {
            error?: string;
            videoId?: string | null;
            videoUrl?: string | null;
            status?: string;
            progress?: number | null;
          } | null;
          if (!pollRes.ok) {
            throw new Error(poll?.error ?? `Suivi vidéo impossible (${pollRes.status})`);
          }
          if (poll?.videoId) videoId = poll.videoId;
          if (poll?.videoUrl) {
            showVideo(poll.videoUrl);
            setStatus(null);
            return;
          }
          const pct =
            typeof poll?.progress === "number" ? ` (${poll.progress}%)` : "…";
          setAssistant(`Okapi prépare ta vidéo${pct}`);
        }
        throw new Error(
          "La vidéo prend plus de temps que prévu. Réessaie dans un instant.",
        );
      }

      if (imageGen) {
        // Jamais Studio pour une image — reste sur Accueil Agent
        setStudioHandoffReady(false);
        setDevMode(false);
        const imgRes = await fetch("/api/image", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: extractImagePrompt(trimmed),
          }),
        });
        const imgData = (await imgRes.json().catch(() => null)) as {
          ok?: boolean;
          url?: string;
          prompt?: string;
          error?: string;
          mode?: string;
          note?: string;
          imageFallbacks?: string[];
        } | null;
        if (!imgRes.ok || !imgData?.url) {
          throw new Error(
            imgData?.error ?? `Génération image impossible (${imgRes.status})`,
          );
        }
        const caption = imgData.note?.includes("crédit IA image")
          ? `Voici un aperçu${imgData.prompt ? ` : « ${imgData.prompt} »` : ""}. ${imgData.note}`
          : `Voici ton image${imgData.prompt ? ` : « ${imgData.prompt} »` : ""}. Clique pour agrandir · télécharge si tu veux.`;
        setAssistant(caption, imgData.url, imgData.imageFallbacks);
        setStatus(null);
        return;
      }

      if (!build) {
        const res = await authFetch("/api/chat", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message:
              trimmed ||
              (imagePayload
                ? "Décris cette image clairement et dis ce qui est utile."
                : "Analyse ce document : résumé, points clés, risques ou prochaines actions."),
            sector,
            language: activeLang,
            history: historyForChat,
            recall,
            debug,
            engine,
            lane: agentLane,
            image: imagePayload
              ? {
                  mimeType: imagePayload.mimeType,
                  base64: imagePayload.base64,
                  name: imagePayload.name,
                }
              : undefined,
            document: docPayload
              ? {
                  name: docPayload.name,
                  mimeType: docPayload.mimeType,
                  text: docPayload.text,
                }
              : undefined,
          }),
        });

        if (!res.ok || !res.body) {
          const fail = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(fail?.error ?? `Erreur ${res.status}`);
        }

        const decoder = new TextDecoder();
        let answer = "";
        let sourceRes = res;
        for (let attempt = 0; attempt < 2; attempt++) {
          const attemptRes =
            attempt === 0
              ? res
              : await authFetch("/api/chat", {
                  method: "POST",
                  signal,
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    message:
                      trimmed ||
                      (imagePayload
                        ? "Décris cette image clairement et dis ce qui est utile."
                        : "Analyse ce document : résumé, points clés, risques ou prochaines actions."),
                    sector,
                    language: activeLang,
                    history: historyForChat,
                    recall,
                    debug,
                    engine,
                    lane: agentLane,
                    image: imagePayload
                      ? {
                          mimeType: imagePayload.mimeType,
                          base64: imagePayload.base64,
                          name: imagePayload.name,
                        }
                      : undefined,
                    document: docPayload
                      ? {
                          name: docPayload.name,
                          mimeType: docPayload.mimeType,
                          text: docPayload.text,
                        }
                      : undefined,
                  }),
                });
          if (!attemptRes.ok || !attemptRes.body) {
            if (attempt === 0) {
              const fail = (await attemptRes.json().catch(() => null)) as {
                error?: string;
              } | null;
              throw new Error(fail?.error ?? `Erreur ${attemptRes.status}`);
            }
            break;
          }
          sourceRes = attemptRes;
          const reader = attemptRes.body.getReader();
          answer = "";
          let pendingAnswer = "";
          let paintTimer = 0;
          let painted = false;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            if (!chunk) continue;
            if (answer && chunk.startsWith(answer)) {
              answer = chunk;
            } else if (!(answer && answer.endsWith(chunk))) {
              answer += chunk;
            }
            pendingAnswer = stripModelSafetyFooter(answer) || "…";
            if (!wantsProof(trimmed)) {
              pendingAnswer = stripUnsolicitedProof(pendingAnswer) || pendingAnswer;
            }
            if (!painted) {
              painted = true;
              setAssistant(pendingAnswer, undefined, undefined, { live: true });
            } else if (!paintTimer) {
              paintTimer = window.setTimeout(() => {
                paintTimer = 0;
                setAssistant(pendingAnswer, undefined, undefined, {
                  live: true,
                });
              }, 40);
            }
          }
          if (paintTimer) window.clearTimeout(paintTimer);
          if (stripModelSafetyFooter(answer)) break;
        }

        if (!stripModelSafetyFooter(answer)) {
          throw new Error("Réponse vide.");
        }
        let finalAnswer = polishAssistantProse(
          stripChatMarkdown(
            dedupeRepeatedAssistantText(stripModelSafetyFooter(answer)),
          ),
        );
        if (!wantsProof(trimmed)) {
          finalAnswer = stripUnsolicitedProof(finalAnswer);
        }
        if (
          /\[Erreur Okapi\]|no credits|platform\.openai|OPENAI_API_KEY|insufficient_quota|429 You/i.test(
            finalAnswer,
          )
        ) {
          finalAnswer =
            "Okapi est temporairement indisponible. Recharge la page et réessaie dans quelques minutes.";
        }

        // Jamais laisser le LLM parler du calendrier à la place du widget.
        if (shouldServeCalendar(trimmed, historyForChat)) {
          finalAnswer = formatCalendarAnswer(trimmed, historyForChat);
        }

        // Le chat a parfois inventé « constructeur indisponible » → relance le vrai builder (lane Créateur seulement).
        if (
          agentLane === "creer" &&
          chatDeniedBuilder(finalAnswer) &&
          trimmed.length >= 12
        ) {
          setAssistant(
            "Okapi lance le constructeur… (catalogue / stock / panier).",
          );
          const buildMessage = /^\s*cr[eé]e/i.test(trimmed)
            ? trimmed
            : `Crée une app : ${trimmed}`;
          const genRes = await authFetch("/api/generate", {
            method: "POST",
            signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: buildMessage,
              sector,
              language: activeLang,
              mode: resolveGenerateMode(
                buildMessage,
                previewSql || previewApi || wantsLargeProject(buildMessage)
                  ? "fullstack"
                  : "auto",
              ),
              engine,
              currentHtml: previewHtml ?? undefined,
              currentSql: previewSql ?? undefined,
              currentApi: previewApi ?? undefined,
              stream: true,
            }),
          });
          if (genRes.ok && genRes.body) {
            // Réutilise le flux generate ci-dessous via jump : on laisse tomber le chat
            // et on traite le stream comme un build normal.
            const reader2 = genRes.body.getReader();
            const decoder2 = new TextDecoder();
            let buffer2 = "";
            let gotDone2 = false;
            const started2 = Date.now();

            const handleEv = async (line: string) => {
              if (!line.trim()) return;
              const event = parseGenerateStreamLine(line);
              if (event.type === "status" && event.message) {
                setAssistant(event.message);
              } else if (event.type === "done" && event.html) {
                gotDone2 = true;
                const sec = Math.round((Date.now() - started2) / 1000);
                const title = event.title || "Preview Okapi";
                const nextReact = keepOrReplace(
                  event.react,
                  snapRef.current.react,
                );
                const nextRn = keepOrReplace(
                  event.reactNative,
                  snapRef.current.reactNative,
                );
                const nextNext = keepOrReplace(
                  event.nextjs,
                  snapRef.current.nextjs,
                );
                const nextSql = keepOrReplace(event.sql, snapRef.current.sql);
                const nextApi = keepOrReplace(event.api, snapRef.current.api);
                const nextReadme = keepOrReplace(
                  event.readme,
                  snapRef.current.readme,
                );
                setPreviewHtml(event.html);
                setPreviewReact(nextReact);
                setPreviewReactNative(nextRn);
                setPreviewNext(nextNext);
                setPreviewSql(nextSql);
                setPreviewApi(nextApi);
                setPreviewReadme(nextReadme);
                setPreviewTitle(title);
                setWorkspaceFocusKey((k) => k + 1);
                const offerStudio = agentLane === "creer";
                setStudioHandoffReady(offerStudio);
                setStudioSeedMessages([
                  { role: "user", content: buildMessage },
                  {
                    role: "assistant",
                    content: [
                      event.summary ?? `Preview « ${title} » prête.`,
                      offerStudio
                        ? "Projet prêt. Clique Continuer dans Studio pour éditer."
                        : "Preview prête — teste ici. Studio reste optionnel.",
                    ].join(" "),
                  },
                ]);
                setStudioSeedKey((k) => k + 1);
                snapRef.current = {
                  ...snapRef.current,
                  html: event.html,
                  react: nextReact,
                  reactNative: nextRn,
                  nextjs: nextNext,
                  sql: nextSql,
                  api: nextApi,
                  readme: nextReadme,
                  title,
                  sector,
                };
                const bundle = ensureReadmeArtifact(
                  artifactsFromSnap(snapRef.current),
                  { title, hasHtml: true },
                );
                if (bundle.readme && bundle.readme !== nextReadme) {
                  setPreviewReadme(bundle.readme);
                  snapRef.current = {
                    ...snapRef.current,
                    readme: bundle.readme,
                  };
                }
                const saveNote = await persistProject({
                  title,
                  sector,
                  html: event.html,
                  summary: event.summary,
                  artifacts: bundle,
                });
                const labels = listFilledArtifactLabels(bundle, event.html);
                if (!saveNote && user) {
                  setCloudStatus(
                    labels.length
                      ? `Cloud · ${labels.length} fichier${labels.length > 1 ? "s" : ""}`
                      : "Cloud · à jour",
                  );
                } else if (saveNote) setCloudStatus("Cloud · à connecter");
                setAssistant(
                  [
                    event.summary ?? "Preview prête.",
                    labels.length
                      ? `· Livrables : ${labels.join(" + ")}`
                      : "",
                    `(${sec}s)`,
                    saveNote
                      ? `· ${saveNote}`
                      : user
                        ? "· Sauvegardé cloud"
                        : "",
                    offerStudio
                      ? "· Studio prêt — continue l’édition là-bas."
                      : "· Preview prête — reste ici pour tester.",
                    `\n\n${coachNextStep({
                      hasHtml: Boolean(event.html),
                      hasSql: Boolean(nextSql || event.sql),
                      loggedIn: Boolean(user),
                      projectSaved: Boolean(user && !saveNote),
                      sector,
                      offerStudio,
                    })}`,
                  ]
                    .filter(Boolean)
                    .join(" "),
                );
                setStatus("Preview prête");
                if (replyAloudRef.current) {
                  speak(event.summary ?? "Preview prête.");
                }
              } else if (event.type === "error") {
                throw new Error(event.error || "Génération impossible.");
              }
            };

            while (true) {
              const { done, value } = await reader2.read();
              if (done) break;
              buffer2 += decoder2.decode(value, { stream: true });
              const lines = buffer2.split("\n");
              buffer2 = lines.pop() ?? "";
              for (const line of lines) await handleEv(line);
            }
            if (buffer2.trim()) await handleEv(buffer2);
            if (!gotDone2) {
              throw new Error(
                "Okapi n’a pas terminé la génération. Réessaie dans quelques secondes.",
              );
            }
            return;
          }
          // Si generate échoue, on montre un message clair au lieu du faux « indisponible »
          finalAnswer =
            "Le constructeur Okapi est prêt. Envoie : « Crée une app boutique Kinshasa : catalogue, stock, panier, WhatsApp + Mobile Money, prix CDF. »";
        }

        setAssistant(finalAnswer, undefined, undefined, {
          sources: parseChatSources(sourceRes.headers.get("X-Okapi-Sources")),
        });
        // Ne jamais remonter toute la réponse sous le composeur (doublon UI).
        setStatus(
          /temporairement indisponible\. Recharge la page|crédit IA Okapi est épuisé|très sollicité/i.test(
            finalAnswer,
          )
            ? "Réessaie dans un instant."
            : null,
        );
        if (replyAloudRef.current) speak(finalAnswer);
        return;
      }

      const res = await authFetch("/api/generate", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          sector,
          language: activeLang,
          mode: mode ?? "auto",
          debug,
          engine,
          currentHtml: previewHtml ?? undefined,
          currentSql: previewSql ?? undefined,
          currentApi: previewApi ?? undefined,
          stream: true,
        }),
      });

      if (!res.ok || !res.body) {
        const fail = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(fail?.error ?? `Erreur ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let gotDone = false;

      const handleGenerateEvent = async (line: string) => {
        if (!line.trim()) return;
        const event = parseGenerateStreamLine(line);

        if (event.type === "status" && event.message) {
          setAssistant(event.message);
        } else if (event.type === "done" && event.html) {
          gotDone = true;
          const sec = Math.round((Date.now() - started) / 1000);
          const title = event.title || "Preview Okapi";
          const nextReact = keepOrReplace(event.react, snapRef.current.react);
          const nextRn = keepOrReplace(
            event.reactNative,
            snapRef.current.reactNative,
          );
          const nextNext = keepOrReplace(event.nextjs, snapRef.current.nextjs);
          const nextSql = keepOrReplace(event.sql, snapRef.current.sql);
          const nextApi = keepOrReplace(event.api, snapRef.current.api);
          const nextReadme = keepOrReplace(
            event.readme,
            snapRef.current.readme,
          );

          setPreviewHtml(event.html);
          setPreviewReact(nextReact);
          setPreviewReactNative(nextRn);
          setPreviewNext(nextNext);
          setPreviewSql(nextSql);
          setPreviewApi(nextApi);
          setPreviewReadme(nextReadme);
          setPreviewTitle(title);
          // Preview d’abord — Studio seulement en lane Créateur
          setWorkspaceFocusKey((k) => k + 1);
          const offerStudio = agentLane === "creer";
          setStudioHandoffReady(offerStudio);
          setStudioSeedMessages([
            { role: "user", content: trimmed },
            {
              role: "assistant",
              content: [
                event.summary ?? `Preview « ${title} » prête.`,
                offerStudio
                  ? "Projet prêt. Clique Continuer dans Studio pour éditer, ou demande une modif ici."
                  : "Preview prête — teste ici. Passe en mode Créateur si tu veux Studio.",
              ].join(" "),
            },
          ]);
          setStudioSeedKey((k) => k + 1);

          snapRef.current = {
            ...snapRef.current,
            html: event.html,
            react: nextReact,
            reactNative: nextRn,
            nextjs: nextNext,
            sql: nextSql,
            api: nextApi,
            readme: nextReadme,
            title,
            sector,
          };

          const bundle = ensureReadmeArtifact(
            artifactsFromSnap(snapRef.current),
            { title, hasHtml: true },
          );
          if (bundle.readme && bundle.readme !== nextReadme) {
            setPreviewReadme(bundle.readme);
            snapRef.current = { ...snapRef.current, readme: bundle.readme };
          }

          const saveNote = await persistProject({
            title,
            sector,
            html: event.html,
            summary: event.summary,
            artifacts: bundle,
          });
          const labels = listFilledArtifactLabels(bundle, event.html);
          if (!saveNote && user) {
            setCloudStatus(
              labels.length
                ? `Cloud · ${labels.length} fichier${labels.length > 1 ? "s" : ""}`
                : "Cloud · à jour",
            );
          } else if (saveNote) setCloudStatus("Cloud · à connecter");

          setAssistant(
            [
              event.summary ?? "Preview prête.",
              labels.length ? `· Livrables : ${labels.join(" + ")}` : "",
              `(${sec}s)`,
              saveNote
                ? `· ${saveNote}`
                : user
                  ? "· Sauvegardé cloud"
                  : "",
              offerStudio
                ? "· Studio prêt — continue l’édition là-bas."
                : "· Preview prête — reste ici pour tester.",
              `\n\n${coachNextStep({
                hasHtml: Boolean(event.html),
                hasSql: Boolean(nextSql || event.sql),
                loggedIn: Boolean(user),
                projectSaved: Boolean(user && !saveNote),
                sector,
                offerStudio,
              })}`,
            ]
              .filter(Boolean)
              .join(" "),
          );
          if (replyAloudRef.current) {
            speak(event.summary ?? "Preview prête.");
          }
        } else if (event.type === "error") {
          throw new Error(event.error ?? "Erreur génération");
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          await handleGenerateEvent(line);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) await handleGenerateEvent(buffer);
      if (!gotDone) {
        throw new Error(
          "Okapi n’a pas terminé la génération. Réessaie dans quelques secondes.",
        );
      }
    } catch (err) {
      const aborted =
        stopKindRef.current !== null ||
        (err instanceof Error && err.name === "AbortError");
      if (aborted) {
        const kind = stopKindRef.current;
        stopKindRef.current = null;
        if (kind !== "edit") {
          setStatus("En pause.");
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role !== "assistant") return next;
            const kept = dropUnclosedChatMarkers(last.content).trim();
            const stillWaiting =
              !kept ||
              kept === "…" ||
              /réfléchit|analyse|debug|génère|Génération|Mise à jour|prépare|lance le constructeur|écriture|Okapi travaille/i.test(
                kept,
              );
            next[next.length - 1] = {
              ...last,
              content: stillWaiting
                ? "En pause. Tu peux modifier la demande et renvoyer."
                : kept,
            };
            return next;
          });
        }
        return;
      }
      const raw = (err instanceof Error ? err.message : "").trim();
      const soft = !raw
        ? "Okapi n’a pas pu répondre. Réessaie dans quelques secondes."
        : /trop de requ[eê]tes|rate.?limit|okapi_rate_limit/i.test(raw)
          ? "Trop de requêtes. Attends 20 secondes puis réessaie."
        : /limite gratuite du jour|limite du jour|okapi_quota/i.test(raw)
          ? raw
          : /très sollicité|okapi_busy|saturé/i.test(raw)
              ? "Okapi est très sollicité. Réessaie dans quelques secondes."
              : /crédit|credits|billing|402/i.test(raw)
                ? "Le crédit IA Okapi est épuisé. Réessaie plus tard."
                : /image|génération image|Génération image|timeout|Timeout|502|504|crédit image|fournisseur/i.test(
                      raw,
                    )
                  ? raw
                  : /^Okapi\b|^Le crédit\b|^Trop de\b|^Réponse Okapi\b/i.test(raw)
                    ? raw
                    : "Okapi n’a pas pu répondre. Réessaie dans quelques secondes.";
      setStatus(soft);
      setAssistant(soft);
    } finally {
      sendingLock.current = false;
      setSending(false);
      setBuildingPreview(false);
    }
  }

  function pauseRequest() {
    if (!sendingLock.current) return;
    stopKindRef.current = "pause";
    chatAbortRef.current?.abort();
  }

  function retryLast() {
    if (sendingLock.current) return;
    const last = messages[messages.length - 1];
    const user =
      last?.role === "assistant" ? messages[messages.length - 2] : last;
    const text = user?.role === "user" ? user.content.trim() : "";
    if (!text) return;
    setMessages((prev) => {
      const next = [...prev];
      if (next[next.length - 1]?.role === "assistant") next.pop();
      if (next[next.length - 1]?.role === "user") next.pop();
      return next;
    });
    promptRef.current = text;
    setPrompt(text);
    setStatus(null);
    queueMicrotask(() => composerFormRef.current?.requestSubmit());
  }

  function editUserMessage(index: number) {
    const text = messages[index]?.content?.trim() ?? "";
    if (!text) return;
    if (sendingLock.current) {
      stopKindRef.current = "edit";
      chatAbortRef.current?.abort();
    }
    promptRef.current = text;
    setPrompt(text);
    setDraftVoice("");
    setMessages((prev) => prev.slice(0, index));
    setStatus(null);
    queueMicrotask(() => {
      composerFormRef.current?.querySelector("textarea")?.focus();
    });
  }

  if (!isHome) {
    return (
      <main className="app-shell ml-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:ml-3">
        <div className="flex flex-1 items-center justify-center p-8 text-center">
          <div>
            <p className="text-sm text-okapi-ink/50">Section en préparation.</p>
            <button
              type="button"
              onClick={onGoHome}
              className="mt-4 rounded-2xl bg-okapi-forest px-5 py-2.5 text-sm font-semibold text-white"
            >
              Retour Accueil
            </button>
          </div>
        </div>
      </main>
    );
  }

  const workspacePanelProps = {
    title: previewTitle,
    html: previewHtml,
    react: previewReact,
    reactNative: previewReactNative,
    nextjs: previewNext,
    packageJson: previewPackageJson,
    sql: previewSql,
    api: previewApi,
    python: previewPython,
    requirements: previewRequirements,
    flutter: previewFlutter,
    pubspec: previewPubspec,
    readme: previewReadme,
    sending,
    device,
    onDeviceChange: setDevice,
    shareBusy,
    shareUrl,
    onShare: () => void shareProject(),
    onExportHtml: exportHtml,
    onExportSql: exportSql,
    onExportApi: exportApi,
    onExportReadme: exportReadme,
    onExportZip: exportZip,
    onChangeArtifact,
    onSaveCloud: (opts?: { silent?: boolean }) => saveCloudNow(opts),
    onStudioCommitted: applyStudioCommit,
    cloudStatus: saveBusy ? "Sauvegarde…" : cloudStatus,
    engine,
    sector,
    projectId,
    accessToken,
    focusPreviewKey: workspaceFocusKey,
    focusStudioKey: studioFocusKey,
    studioSeedKey,
    studioSeedMessages,
    onNewProject: () => startFreshProject({ stayInStudio: true }),
  };

  const lastUserIndex = messages.reduce(
    (found, msg, index) => (msg.role === "user" ? index : found),
    -1,
  );
  const lastAssistantSpeakText = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const msg = messages[i];
      if (msg?.role !== "assistant") continue;
      const text = assistantDisplayText(msg.content).trim();
      if (!text) continue;
      if (/^Okapi (réfléchit|analyse|debug|Flash|Pro|travaille)/i.test(text)) {
        continue;
      }
      return text;
    }
    return "";
  })();
  const canSpeakLast =
    supportedSpeak && Boolean(lastAssistantSpeakText) && !sending;

  const messageListBlock =
    messages.length > 0 ? (
      <div
        className={`okapi-chat-thread mx-auto flex w-full flex-col gap-7 text-left ${split ? "" : "max-w-[min(100%,48rem)]"}`}
      >
        {messages.map((msg, i) => {
          const isStreamingAssistant =
            sending &&
            msg.role === "assistant" &&
            i === messages.length - 1;
          const isPlaceholder =
            /^Okapi (réfléchit|analyse|debug|Flash|Pro|travaille)/i.test(
              msg.content,
            );
          const canSpeak =
            supportedSpeak &&
            msg.role === "assistant" &&
            !isStreamingAssistant &&
            msg.content.trim().length > 0 &&
            !isPlaceholder;
          const canCopy =
            !isStreamingAssistant &&
            msg.content.trim().length > 0 &&
            !isPlaceholder;
          const msgKey = `${msg.role}-${i}`;
          const isSvgVisual = Boolean(
            msg.imageUrl?.startsWith("data:image/svg+xml"),
          );
          return (
            <div
              key={`${msg.role}-${i}`}
              className={`okapi-chat-bubble whitespace-pre-wrap ${
                isStreamingAssistant
                  ? "okapi-chat-bubble--streaming"
                  : "okapi-chat-bubble--enter"
              } ${
                msg.role === "user"
                  ? "okapi-chat-bubble--user ml-auto max-w-[min(88%,32rem)] rounded-[22px] px-4 py-3 text-[15px] leading-relaxed"
                  : "okapi-chat-bubble--assistant max-w-full px-0.5 py-1 text-[16px] leading-7 sm:text-[17px] sm:leading-8"
              }`}
              style={{ animationDelay: `${Math.min(i, 8) * 0.04}s` }}
            >
              {msg.videoUrl ? (
                <div className="mb-2">
                  <video
                    src={msg.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[min(70vh,28rem)] w-full rounded-lg border border-[var(--okapi-stroke)] bg-black"
                  />
                  <a
                    href={msg.videoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-block text-[11px] font-semibold text-okapi-forest/80 underline-offset-2 hover:underline"
                  >
                    Ouvrir la vidéo
                  </a>
                </div>
              ) : null}
              {msg.calendar ? (
                <div className="mb-2">
                  <ChatYearCalendar
                    year={msg.calendar.year}
                    holidays={msg.calendar.holidays}
                  />
                </div>
              ) : null}
              {msg.imageUrl ? (
                <div className="mb-2">
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(msg.imageUrl!)}
                    className="group relative block w-full overflow-hidden rounded-lg text-left"
                    title="Agrandir l’image"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={msg.imageUrl}
                      alt={
                        msg.role === "assistant"
                          ? "Image générée par Okapi"
                          : "Pièce jointe"
                      }
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        e.currentTarget.style.opacity = "1";
                      }}
                      onError={(e) => {
                        const el = e.currentTarget;
                        const list = msg.imageFallbacks || [];
                        const cur = el.getAttribute("src") || "";
                        const idx = list.indexOf(cur);
                        const next =
                          idx >= 0 ? list[idx + 1] : list.find((u) => u !== cur);
                        if (next && next !== cur) {
                          el.src = next;
                          setMessages((prev) => {
                            const copy = [...prev];
                            const m = copy[i];
                            if (m) copy[i] = { ...m, imageUrl: next };
                            return copy;
                          });
                        }
                      }}
                      className={`w-full rounded-lg border opacity-80 transition group-hover:opacity-95 ${
                        isSvgVisual
                          ? "max-h-[min(85vh,52rem)] object-contain border-[var(--okapi-stroke)] bg-white"
                          : msg.role === "assistant"
                            ? "max-h-[min(70vh,28rem)] min-h-[12rem] object-cover border-[var(--okapi-stroke)] bg-gradient-to-br from-okapi-forest/20 to-okapi-ink/10"
                            : "max-h-36 object-cover border-white/20"
                      }`}
                    />
                    {msg.role === "assistant" ? (
                      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                        Agrandir
                      </span>
                    ) : null}
                  </button>
                  <div className="mt-1.5 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(msg.imageUrl!)}
                      className={`text-[11px] font-semibold underline-offset-2 hover:underline ${
                        msg.role === "user"
                          ? "text-white/85"
                          : "text-okapi-forest/80"
                      }`}
                    >
                      Ouvrir
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadImageUrl(
                          msg.imageUrl!,
                          isSvgVisual
                            ? `okapi-visuel-${i + 1}.svg`
                            : `okapi-image-${i + 1}.jpg`,
                        )
                      }
                      className={`text-[11px] font-semibold underline-offset-2 hover:underline ${
                        msg.role === "user"
                          ? "text-white/85"
                          : "text-okapi-forest/80"
                      }`}
                    >
                      Télécharger
                    </button>
                  </div>
                </div>
              ) : null}
              {isStreamingAssistant &&
              /réfléchit|analyse|debug|en cours|travaille|Écriture/i.test(
                msg.content,
              ) ? (
                <span className="typing-dots inline-flex items-center gap-0.5 text-okapi-ink/50">
                  Okapi travaille
                  <span />
                  <span />
                  <span />
                </span>
              ) : msg.role === "assistant" ? (
                <ChatCopy
                  text={assistantDisplayText(msg.content, isStreamingAssistant)}
                />
              ) : (
                <ChatCopy text={msg.content} />
              )}
              {isStreamingAssistant &&
              msg.content.trim() &&
              !/réfléchit|analyse|debug|en cours|Écriture/i.test(
                msg.content,
              ) ? (
                <span className="mt-1.5 block text-[10px] text-okapi-ink/35">
                  …
                </span>
              ) : null}
              {msg.role === "assistant" &&
              !isStreamingAssistant &&
              msg.sources?.length &&
              askedProofBefore(messages, i) ? (
                <div className="mt-2.5 rounded-xl border border-[var(--okapi-stroke)] bg-white/70 px-3 py-2">
                  <p className="text-[11px] font-semibold text-okapi-forest">Sources</p>
                  <ul className="mt-1 space-y-1">
                    {msg.sources.map((source) => (
                      <li key={source.url}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[12px] text-okapi-ink/80 underline-offset-2 hover:underline"
                        >
                          {source.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {canCopy || canSpeak ? (
                <div className="okapi-chat-actions mt-2 flex flex-wrap items-center gap-1.5">
                  {canCopy ? (
                    <button
                      type="button"
                      onClick={() =>
                        copyMessage(
                          msg.role === "assistant"
                            ? assistantDisplayText(msg.content)
                            : msg.content,
                          msgKey,
                        )
                      }
                    >
                      {copiedMsgKey === msgKey ? "Copié" : "Copier"}
                    </button>
                  ) : null}
                  {msg.role === "user" && i === lastUserIndex && msg.content.trim() ? (
                    <button type="button" onClick={() => editUserMessage(i)}>
                      Éditer
                    </button>
                  ) : null}
                  {msg.role === "user" && i === lastUserIndex && sending ? (
                    <button type="button" onClick={pauseRequest}>
                      Pause
                    </button>
                  ) : null}
                  {canSpeak ? (
                    <button
                      type="button"
                      className="okapi-chat-listen"
                      onClick={() => {
                        primeVoice();
                        toggleSpeak(assistantDisplayText(msg.content));
                      }}
                    >
                      {speaking ? "Stop audio" : "Écouter"}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {msg.role === "assistant" &&
              !isStreamingAssistant &&
              studioHandoffReady &&
              agentLane === "creer" &&
              i === messages.length - 1 &&
              previewHtml &&
              !immersiveStudio ? (
                <button
                  type="button"
                  onClick={continueInStudio}
                  className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-okapi-forest px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-okapi-forest/90"
                >
                  Continuer dans Studio
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    ) : null;

  const renderPromptForm = (
    formSplit: boolean,
    extraClass = "",
  ) => (
    <form
      ref={composerFormRef}
      onSubmit={onSubmit}
      className={`okapi-composer w-full ${extraClass} ${
        formSplit ? "" : "max-w-[min(100%,48rem)]"
      }`}
    >
      <div className="okapi-composer-shell">
        {attachedImage ? (
          <div className="mb-2 flex items-center gap-3 rounded-xl border border-[var(--okapi-stroke)] bg-okapi-mist/60 px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachedImage.dataUrl}
              alt=""
              className="h-12 w-12 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-okapi-ink/70">
                {attachedImage.name}
              </p>
              <div className="mt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(
                      attachedImage.dataUrl,
                      attachedImage.name,
                    )
                  }
                  className="text-[11px] font-semibold text-okapi-forest"
                >
                  Télécharger
                </button>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="text-[11px] font-semibold text-okapi-ink/45"
                >
                  Retirer
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {attachedDoc ? (
          <div className="mb-2 flex items-center gap-3 rounded-xl border border-[var(--okapi-stroke)] bg-okapi-mist/60 px-3 py-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-okapi-forest/10 text-[11px] font-bold text-okapi-forest">
              DOC
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-okapi-ink/70">
                {attachedDoc.name}
              </p>
              <p className="text-[10px] text-okapi-ink/40">
                {attachedDoc.text.length.toLocaleString("fr-FR")} caractères
              </p>
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => setAttachedDoc(null)}
                  className="text-[11px] font-semibold text-okapi-ink/45"
                >
                  Retirer
                </button>
              </div>
            </div>
          </div>
        ) : null}
        <textarea
          value={prompt}
          onChange={(e) => {
            setDraftVoice("");
            promptRef.current = e.target.value;
            setPrompt(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) {
              return;
            }
            e.preventDefault();
            if (!sending) {
              composerFormRef.current?.requestSubmit();
            }
          }}
          rows={formSplit || messages.length > 0 ? 1 : 2}
          placeholder={
            listening
              ? "Écoute… parle maintenant"
              : debugArmed
                ? "Colle l’erreur ou décris le bug…"
                : agentLane === "conseil"
                  ? attachedImage
                    ? "Que faire avec cette image ?"
                    : attachedDoc
                      ? "Que faire avec ce document ?"
                      : "Pose ta question ou ton conseil…"
                  : devMode
                    ? "Demande un conseil — le code s’édite dans Studio…"
                    : attachedImage
                      ? "Que faire avec cette image ?"
                      : attachedDoc
                        ? "Que faire avec ce document ?"
                        : previewHtml
                          ? "Modifie, debug, ou dis ce qu’il faut changer…"
                          : "App, site… ou « crée une image… »"
          }
          className="max-h-[7.5rem] min-h-[44px] w-full resize-none overflow-y-auto bg-transparent px-2 py-2 text-base leading-relaxed outline-none placeholder:text-okapi-ink/38"
        />
        {draftVoice ? (
          <p className="px-2 text-xs italic text-okapi-ink/45">{draftVoice}</p>
        ) : null}
        <div className="mt-1 flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-2">
          <div
            className="inline-flex h-9 w-full items-stretch rounded-full border border-[var(--okapi-stroke)] bg-white/70 p-0.5 lg:w-auto lg:shrink-0"
            role="group"
            aria-label="Mode agent"
          >
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setStoredAgentLane("conseil");
                setStudioHandoffReady(false);
                setDevMode(false);
                onNavigate?.("home");
              }}
              className={`min-w-0 flex-1 rounded-full px-3 text-[12px] font-semibold transition disabled:opacity-60 lg:flex-none lg:px-3.5 ${
                agentLane === "conseil"
                  ? "okapi-lane-on"
                  : "text-okapi-ink/50 hover:text-okapi-ink"
              }`}
              title="Questions, recherche, contenus — sans Studio"
              aria-pressed={agentLane === "conseil"}
            >
              <span className="sm:hidden">Conseil</span>
              <span className="hidden sm:inline">Conseiller</span>
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setStoredAgentLane("creer");
              }}
              className={`min-w-0 flex-1 rounded-full px-3 text-[12px] font-semibold transition disabled:opacity-60 lg:flex-none lg:px-3.5 ${
                agentLane === "creer"
                  ? "okapi-gold-button shadow-sm"
                  : "text-okapi-ink/50 hover:text-okapi-ink"
              }`}
              title="Créer des apps + ouvrir Studio"
              aria-pressed={agentLane === "creer"}
            >
              <span className="sm:hidden">Créer</span>
              <span className="hidden sm:inline">Créateur</span>
            </button>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.xlsx,.xls,.txt,.csv,.tsv,.md,.markdown,.json,.log,text/plain,text/csv,application/pdf,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                void onPickAttachment(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <div className="relative">
              <button
                type="button"
                onClick={() => setEngineOpen((o) => !o)}
                disabled={sending}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--okapi-stroke)] bg-okapi-mist px-2.5 text-xs font-semibold text-okapi-ink/75 transition hover:bg-white disabled:opacity-60"
                aria-expanded={engineOpen}
                aria-haspopup="listbox"
              >
                {engineShortLabel(engine)}
                <span className="text-[10px] font-medium text-okapi-ink/35">
                  ▾
                </span>
              </button>
              {engineOpen ? (
                <div
                  className="absolute bottom-[calc(100%+6px)] left-0 z-30 w-[min(16rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--okapi-stroke)] bg-white/95 shadow-lg backdrop-blur-md"
                  role="listbox"
                >
                  {OKAPI_ENGINES.map((item) => {
                    const active = engine === item.id;
                    const locked = Boolean(item.paid) && !paidAccess;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          if (locked) {
                            setEngineOpen(false);
                            setStatus(
                              "Okapi Pro est réservé aux abonnés Entreprise Plus.",
                            );
                            onNavigate?.("billing");
                            return;
                          }
                          setStoredEngine(item.id);
                          setEngineOpen(false);
                        }}
                        className={`flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition ${
                          active
                            ? "bg-okapi-forest/10"
                            : "hover:bg-okapi-mist/80"
                        } ${locked ? "opacity-70" : ""}`}
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-okapi-ink">
                          {item.label}
                          {item.badge ? (
                            <span className="rounded-md bg-okapi-amber/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-okapi-amber-deep">
                              {item.badge}
                            </span>
                          ) : null}
                          {locked ? (
                            <span className="rounded-md bg-okapi-ink/8 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-okapi-ink/45">
                              Abonnement
                            </span>
                          ) : null}
                        </span>
                        <span className="text-[11px] leading-snug text-okapi-ink/45">
                          {locked
                            ? "Passe à Entreprise Plus pour débloquer Pro."
                            : item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => {
                setDebugArmed((v) => {
                  const next = !v;
                  if (next) setDevMode(false);
                  return next;
                });
              }}
              disabled={sending}
              className={`inline-flex h-9 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition disabled:opacity-60 ${
                debugArmed
                  ? "border-okapi-amber/40 bg-okapi-amber text-white"
                  : "border-[var(--okapi-stroke)] bg-okapi-mist text-okapi-ink/70 hover:bg-white"
              }`}
              title={
                previewHtml
                  ? "Mode Debug — corrige la Preview"
                  : "Mode Debug — analyse une erreur (sans Preview = conseil chat)"
              }
              aria-label="Mode Debug"
              aria-pressed={debugArmed}
            >
              Debug
            </button>
            {/* Studio : sidebar / Continuer — pas de 2e bouton sur mobile */}
            {!(openInStudio || immersiveStudio) && agentLane === "creer" ? (
              <button
                type="button"
                onClick={() => {
                  setDebugArmed(false);
                  setDevMode(true);
                  setStudioFocusKey((k) => k + 1);
                  onNavigate?.("studio");
                }}
                disabled={sending}
                className="hidden h-9 items-center justify-center rounded-lg border border-[var(--okapi-stroke)] bg-okapi-mist px-2.5 text-xs font-semibold text-okapi-ink/70 transition hover:bg-white disabled:opacity-60 sm:inline-flex"
                title="Ouvre Studio pour coder"
                aria-label="Studio"
              >
                Studio
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--okapi-stroke)] bg-okapi-mist text-okapi-ink/70 transition hover:bg-white disabled:opacity-60"
              title="Joindre ou coller une image (Ctrl+V), ou un PDF, Excel, .csv, .txt"
              aria-label="Joindre ou coller une image"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21.44 11.05l-8.49 8.49a5.5 5.5 0 01-7.78-7.78l8.49-8.49a3.5 3.5 0 014.95 4.95l-8.2 8.19a1.5 1.5 0 01-2.12-2.12l7.07-7.07" />
              </svg>
            </button>
            {supportedListen ? (
              <button
                type="button"
                onClick={() => {
                  if (!listening) {
                    dictateBaseRef.current = promptRef.current.trim();
                  }
                  toggleListen();
                }}
                disabled={sending}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  listening
                    ? "border-okapi-amber/40 bg-okapi-amber text-white"
                    : "border-[var(--okapi-stroke)] bg-okapi-mist text-okapi-ink/70 hover:bg-white"
                }`}
                title={listening ? "Arrêter le micro" : "Dicter"}
                aria-label={listening ? "Arrêter le micro" : "Dicter"}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0014 0M12 18v3" />
                </svg>
              </button>
            ) : null}
            {listening ? (
              <span className="text-[11px] font-medium text-okapi-amber-deep">
                Micro
              </span>
            ) : null}
          </div>
          <button
            type={sending ? "button" : "submit"}
            onClick={
              sending
                ? (e) => {
                    e.preventDefault();
                    pauseRequest();
                  }
                : undefined
            }
            className={`okapi-send-3d inline-flex shrink-0 items-center gap-2 px-3.5 py-2 text-sm font-semibold sm:px-4 ${
              sending ? "okapi-send-3d--busy" : ""
            }`}
            aria-busy={sending}
          >
            {sending ? (
              <>
                <span className="okapi-send-3d__icon" aria-hidden>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="currentColor"
                  >
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                </span>
                Pause
              </>
            ) : (
              <>
                Envoyer
                <span className="okapi-send-3d__icon" aria-hidden>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h12M13 6l6 6-6 6" />
                  </svg>
                </span>
              </>
            )}
          </button>
          </div>
        </div>
      </div>
      <div className="okapi-composer-foot mt-1.5 min-h-0">
      {audioError ? (
        <p className="text-xs text-okapi-amber-deep">{audioError}</p>
      ) : status ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-xs text-okapi-amber-deep">{status}</p>
          {composerFollowUp(status) === "retry" && !sending ? (
            <button
              type="button"
              onClick={retryLast}
              className="text-xs font-semibold text-okapi-forest underline-offset-2 hover:underline"
            >
              Réessayer
            </button>
          ) : null}
          {composerFollowUp(status) === "quota" ? (
            <button
              type="button"
              onClick={() => onNavigate?.("billing")}
              className="text-xs font-semibold text-okapi-forest underline-offset-2 hover:underline"
            >
              Voir Entreprise Plus
            </button>
          ) : null}
        </div>
      ) : messages.length > 0 && !formSplit ? null : (
        <p
          className={`okapi-composer-hint text-xs leading-5 text-okapi-ink/65 ${
            messages.length === 0 && !formSplit ? "invisible" : ""
          }`}
        >
          <span className="block font-medium text-okapi-ink/75">
            Okapi peut se tromper — vérifie les infos importantes.
          </span>
          <span className="mt-0.5 block text-[11px] leading-4 text-okapi-ink/55">
            {debugArmed
              ? "Debug : colle l’erreur, puis Envoyer."
              : agentLane === "creer"
                ? "Créateur : Preview ici. Studio dans le menu."
                : "Conseiller : chat et contenus. Pas Studio."}
          </span>
        </p>
      )}
      </div>
    </form>
  );

  return (
    <main
      className={`ml-0 flex min-h-0 flex-1 flex-col overflow-hidden ${
        immersiveStudio
          ? "okapi-studio-shell rounded-none border-0 lg:ml-0"
          : "app-shell rounded-[28px] lg:ml-3"
      }`}
    >
      {immersiveStudio ? null : (
      <header
        className="okapi-topbar flex items-center justify-between gap-3 px-3 py-3 lg:px-5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={`relative h-8 w-8 shrink-0 overflow-hidden rounded-xl ring-2 ring-[rgba(245,197,66,0.42)] ${previewHtml ? "" : "hidden sm:block"}`}>
            <Image
              src="/okapi-logo.png"
              alt=""
              fill
              sizes="32px"
              className="object-cover object-[48%_26%]"
            />
          </div>
          <div className={`min-w-0 ${previewHtml ? "" : "hidden sm:block"}`}>
            <div className="flex items-center gap-2">
              <p className="truncate font-[family-name:var(--font-syne)] text-sm font-bold leading-none">
                {previewHtml
                  ? previewTitle
                  : `${greeting}, ${displayName}`}
              </p>
              {sending ? (
                <span className="hidden rounded-md bg-okapi-amber/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-okapi-amber-deep sm:inline">
                  Génération
                </span>
              ) : previewHtml ? (
                <span className="hidden rounded-md bg-okapi-forest/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-okapi-forest sm:inline">
                  Live
                </span>
              ) : null}
            </div>
            <p className="mt-1 truncate text-[10px] text-okapi-ink/40">
              {previewHtml
                ? agentLane === "creer"
                  ? "Créateur · preview"
                  : "Conseiller · preview"
                : agentLane === "creer"
                  ? "Créateur · apps"
                  : "Conseiller · savoir & contenu"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
              {canSpeakLast ? (
                <button
                  type="button"
                  onClick={() => {
                    primeVoice();
                    toggleSpeak(lastAssistantSpeakText);
                  }}
                  className="okapi-chat-listen rounded-lg border border-okapi-forest/25 bg-okapi-forest px-2.5 py-1.5 text-xs font-semibold text-white sm:hidden"
                  title="Lire la dernière réponse"
                  aria-label={speaking ? "Arrêter la lecture" : "Écouter la dernière réponse"}
                >
                  {speaking ? "Stop" : "Écouter"}
                </button>
              ) : null}
              {supportedSpeak ? (
                <button
                  type="button"
                  onClick={() => {
                    if (voiceOut) {
                      stopSpeak();
                      setVoiceOut(false);
                      return;
                    }
                    primeVoice();
                    setVoiceOut(true);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    voiceOut
                      ? "border-okapi-forest/30 bg-okapi-forest/10 text-okapi-forest"
                      : "border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70 hover:bg-white"
                  }`}
                  title="Lire les réponses à voix haute"
                >
                  {voiceOut ? "Voix on" : "Voix"}
                </button>
              ) : null}
              {split ? (
                <div className="hidden rounded-lg border border-[var(--okapi-stroke)] bg-white/80 p-0.5 sm:flex">
                  <button
                    type="button"
                    onClick={() => setDevice("mobile")}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      device === "mobile"
                        ? "bg-okapi-forest text-white"
                        : "text-okapi-ink/55 hover:text-okapi-ink"
                    }`}
                  >
                    Mobile
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevice("desktop")}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      device === "desktop"
                        ? "bg-okapi-forest text-white"
                        : "text-okapi-ink/55 hover:text-okapi-ink"
                    }`}
                  >
                    Desktop
                  </button>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => startFreshProject({ stayInStudio: false })}
                className="hidden rounded-lg border border-[var(--okapi-stroke)] bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-okapi-ink/70 transition hover:bg-white sm:inline"
                title="Effacer la conversation et démarrer un projet vide"
              >
                <span className="sm:hidden">Nouveau</span>
                <span className="hidden sm:inline">Nouveau projet</span>
              </button>
          <UserMenu
            onNavigate={(id) => onNavigate?.(id)}
            loggedIn={Boolean(user)}
            onAuthToggle={() => {
              if (user) void signOut();
              else onNavigate?.("login");
            }}
            userLabel={displayName}
          />
        </div>
      </header>
      )}

      {immersiveStudio ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <WorkspacePanel
            {...workspacePanelProps}
            immersive
            onLeaveStudio={leaveStudio}
          />
        </div>
      ) : (
      <div className={`flex min-h-0 flex-1 overflow-hidden ${split ? "flex-col lg:flex-row" : ""}`}>
        <section
          className={`relative flex min-h-0 flex-col ${
            split
              ? "order-2 min-h-[38vh] flex-1 lg:order-1 lg:min-h-0 lg:w-[38%] lg:border-r lg:border-[var(--okapi-stroke)]"
              : "w-full flex-1"
          }`}
        >
          <div
            ref={chatScrollRef}
            onScroll={onChatScroll}
            className={`scrollbar-thin mx-auto flex w-full min-h-0 flex-1 flex-col overflow-y-auto ${
              split
                ? "max-w-xl px-3 pb-2 pt-3"
                : messages.length === 0
                  ? "max-w-[min(100%,56rem)] items-center justify-center px-4 py-8 text-center lg:px-8"
                  : "max-w-[min(100%,48rem)] items-stretch px-4 py-4 text-left sm:px-6 sm:py-6"
            }`}
          >
            {!split ? (
              messages.length === 0 ? (
              <div className="okapi-hero fade-up flex w-full flex-col items-center">
                <p className="okapi-hero-kicker">Okapi IA</p>
                <div className="relative mt-5 h-16 w-16 overflow-hidden rounded-[22px] shadow-[0_16px_36px_rgba(7,20,15,0.28)] ring-2 ring-[rgba(245,197,66,0.45)]">
                  <Image
                    src="/okapi-logo.png"
                    alt="Okapi"
                    fill
                    sizes="64px"
                    className="object-cover object-[48%_26%]"
                    priority
                  />
                </div>
                <h1 className="mt-5 font-[family-name:var(--font-fraunces)] text-[2rem] font-light italic leading-[1.15] tracking-tight sm:text-5xl">
                  {greeting},{" "}
                  <span className="okapi-gold-text font-normal not-italic">{displayName}</span>
                </h1>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-okapi-ink/60 sm:text-base">
                  {agentLane === "creer"
                    ? "Décris l’app. La preview s’ouvre ici. Studio reste dans le menu."
                    : "Un conseil, un texte, une recherche — ou FUNZA pour l’école."}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {OKAPI_STARTERS.map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      className="okapi-starter"
                      onClick={() => {
                        if (starter.id === "funza") {
                          onNavigate?.("funza");
                          return;
                        }
                        setStoredAgentLane(starter.lane);
                        if (starter.lane === "conseil") {
                          setStudioHandoffReady(false);
                          setDevMode(false);
                        }
                        promptRef.current = starter.prompt;
                        setPrompt(starter.prompt);
                        setStatus(null);
                        queueMicrotask(() =>
                          composerFormRef.current?.requestSubmit(),
                        );
                      }}
                    >
                      {starter.label}
                    </button>
                  ))}
                </div>
              </div>
              ) : null
            ) : (
              <div className="mb-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-okapi-ink/35">
                  Conversation
                </span>
              </div>
            )}

            {messageListBlock ? (
              <div className={`w-full ${split ? "" : "mx-auto max-w-[min(100%,48rem)]"}`}>
                {messageListBlock}
              </div>
            ) : null}
          </div>
          <div
            className={`okapi-composer-dock mx-auto w-full shrink-0 ${
              split
                ? "max-w-xl border-t border-[var(--okapi-stroke)] bg-[rgba(248,250,248,0.96)] px-3 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-2"
                : "max-w-[min(100%,48rem)] px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            }`}
          >
            {renderPromptForm(split)}
          </div>
        </section>

        {split ? (
          <div className="order-1 flex min-h-[42vh] min-w-0 flex-col border-b border-[var(--okapi-stroke)] lg:order-2 lg:min-h-0 lg:flex-1 lg:border-b-0">
            <WorkspacePanel {...workspacePanelProps} />
          </div>
        ) : null}
      </div>
      )}
      {lightboxUrl ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Image agrandie"
          onClick={() => setLightboxUrl(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setLightboxUrl(null);
          }}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-lg bg-white/15 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/25"
            onClick={() => setLightboxUrl(null)}
          >
            Fermer
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Image Okapi"
            className="max-h-[90vh] max-w-[min(96vw,1100px)] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </main>
  );
}
