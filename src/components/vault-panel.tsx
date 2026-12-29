"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import {
  CHAT_DOCUMENT_ACCEPT,
  fileToChatDocument,
  isChatDocumentFile,
} from "@/lib/chat-document";
import { downloadDocx } from "@/lib/docx";
import {
  VAULT_KIND_LABEL,
  VAULT_KINDS,
  type VaultDocMeta,
  type VaultKind,
} from "@/lib/okapi-vault";
import {
  getVaultTemplate,
  VAULT_TEMPLATES,
  type VaultTemplate,
  type VaultTemplateId,
} from "@/lib/vault-templates";

type Citation = {
  docId: string;
  title: string;
  kind: VaultKind;
  kindLabel: string;
  excerpt: string;
};

type VaultPanelProps = {
  onBack?: () => void;
  onNeedLogin: () => void;
};

type WorkspaceTab = "modeles" | "coffre" | "questions";

const FILTERS: Array<{ id: "tous" | VaultKind; label: string }> = [
  { id: "tous", label: "Tous" },
  { id: "contrat", label: "Contrats" },
  { id: "facture", label: "Factures" },
  { id: "rapport", label: "Rapports" },
  { id: "procedure", label: "Procédures" },
  { id: "correspondance", label: "Courriers" },
  { id: "juridique", label: "Juridique" },
  { id: "autre", label: "RH" },
];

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

function templateKindLabel(tpl: VaultTemplate) {
  if (tpl.id === "fiche-poste") return "RH";
  return VAULT_KIND_LABEL[tpl.kind];
}

function countPlaceholders(text: string) {
  return (text.match(/\[[^\]]+\]/g) ?? []).length;
}

function previewBody(text: string) {
  const lines = text.split("\n");
  const first = lines[0]?.trim() ?? "";
  if (first && first === first.toUpperCase() && first.length <= 64) {
    return lines.slice(1).join("\n").replace(/^\n+/, "");
  }
  return text;
}

function DocumentPreview({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return (
    <div className="whitespace-pre-wrap text-[15px] leading-7 text-okapi-ink">
      {parts.map((part, index) =>
        part.startsWith("[") && part.endsWith("]") ? (
          <mark
            key={`${part}-${index}`}
            className="rounded-md bg-okapi-amber/20 px-1 py-0.5 font-medium text-okapi-ink"
          >
            {part}
          </mark>
        ) : (
          <span key={`${part.slice(0, 12)}-${index}`}>{part}</span>
        ),
      )}
    </div>
  );
}

export function VaultPanel({ onBack, onNeedLogin }: VaultPanelProps) {
  const { user, ready, authFetch } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<VaultDocMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [kind, setKind] = useState<VaultKind>("contrat");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [citations, setCitations] = useState<Citation[]>([]);
  const [templateId, setTemplateId] = useState<VaultTemplateId | null>(null);
  const [filter, setFilter] = useState<"tous" | VaultKind>("tous");
  const [tab, setTab] = useState<WorkspaceTab>("modeles");
  const [brief, setBrief] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftKind, setDraftKind] = useState<VaultKind>("contrat");
  const [draftText, setDraftText] = useState("");
  const [editing, setEditing] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);

  const selected = templateId ? getVaultTemplate(templateId) : null;
  const visibleTemplates = useMemo(
    () =>
      VAULT_TEMPLATES.filter((tpl) => filter === "tous" || tpl.kind === filter),
    [filter],
  );
  const remaining = countPlaceholders(draftText);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch("/api/vault");
      const data = (await res.json().catch(() => null)) as {
        documents?: VaultDocMeta[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? `Erreur ${res.status}`);
      setDocuments(data?.documents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, [authFetch, user]);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      void Promise.resolve().then(() => setDocuments([]));
      return;
    }
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ready, user, load]);

  async function onPick(file: File | undefined) {
    if (!file) return;
    if (!isChatDocumentFile(file)) {
      setError("Formats acceptés : PDF, Word, Excel, CSV, TXT, MD, JSON.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const extracted = await fileToChatDocument(file);
      const res = await authFetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: extracted.name.replace(/\.[^.]+$/, ""),
          kind,
          fileName: extracted.name,
          mimeType: extracted.mimeType,
          text: extracted.text,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        document?: VaultDocMeta;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Import impossible");
      if (data?.document) {
        setDocuments((prev) => [data.document!, ...prev]);
      } else {
        await load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(id: string) {
    if (!confirm("Retirer ce document du coffre ?")) return;
    const res = await authFetch(`/api/vault/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Suppression impossible");
      return;
    }
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  }

  function showLocalTemplate(id: VaultTemplateId) {
    const local = getVaultTemplate(id);
    if (!local) return;
    setTemplateId(id);
    setDraftTitle(local.title);
    setDraftKind(local.kind);
    setDraftText(local.body);
    setKind(local.kind);
    setEditing(false);
    setSavedNote(null);
    setError(null);
    setMobilePreview(true);
    setTab("modeles");
  }

  async function fillTemplate() {
    if (!templateId || !brief.trim()) return;
    setBusy(true);
    setError(null);
    setSavedNote(null);
    try {
      const res = await authFetch("/api/vault/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          brief: brief.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        title?: string;
        kind?: VaultKind;
        text?: string;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Modèle indisponible");
      setDraftTitle(data?.title || selected?.title || "Document");
      setDraftKind(data?.kind || selected?.kind || "autre");
      setDraftText(data?.text || "");
      setKind(data?.kind || "autre");
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modèle indisponible");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    const text = draftText.trim();
    if (!text || busy) return;
    if (!user) {
      onNeedLogin();
      return;
    }
    setBusy(true);
    setError(null);
    setSavedNote(null);
    try {
      const res = await authFetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle.trim() || "Document",
          kind: draftKind,
          fileName: `${(draftTitle.trim() || "document").replace(/\s+/g, "-")}.txt`,
          mimeType: "text/plain",
          text,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        document?: VaultDocMeta;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Enregistrement impossible");
      if (data?.document) setDocuments((prev) => [data.document!, ...prev]);
      else await load();
      setSavedNote("Document enregistré dans le coffre.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setAnswer("");
    setCitations([]);
    try {
      const useDraft =
        Boolean(draftText.trim()) && (!user || documents.length === 0);
      const res = await authFetch("/api/vault/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          ...(useDraft
            ? {
                documentText: draftText,
                documentTitle: draftTitle || "Brouillon",
                documentKind: draftKind,
              }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        answer?: string;
        citations?: Citation[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Question impossible");
      setAnswer(data?.answer?.trim() || "");
      setCitations(data?.citations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Question impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell ml-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:ml-3">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--okapi-stroke)] px-4 py-4 lg:px-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-okapi-forest/70">
            Coffre documentaire
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-syne)] text-2xl font-bold tracking-tight">
            Documents
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-6 text-okapi-ink/55">
            Okapi t’aide à remplir un modèle, à relire le brouillon, puis à
            répondre sur tes documents. L’enregistrement dans le coffre demande
            un compte.
          </p>
        </div>
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="rounded-2xl border border-[var(--okapi-stroke)] bg-white/70 px-4 py-2 text-sm"
          >
            Retour
          </button>
        ) : null}
      </header>

      <div className="border-b border-[var(--okapi-stroke)] px-4 py-3 lg:px-8">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["modeles", "Modèles"],
              ["coffre", user ? `Coffre (${documents.length})` : "Coffre"],
              ["questions", "Questions"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setMobilePreview(false);
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                tab === id
                  ? "bg-okapi-forest text-white"
                  : "border border-[var(--okapi-stroke)] bg-white/80 text-okapi-ink/70"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="mx-4 mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 lg:mx-8">
          {error}
        </p>
      ) : null}

      {tab === "modeles" ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside
            className={`scrollbar-thin min-h-0 w-full shrink-0 overflow-y-auto border-[var(--okapi-stroke)] px-4 py-5 lg:w-[360px] lg:border-r lg:px-5 ${
              mobilePreview ? "hidden lg:block" : "block"
            }`}
          >
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    filter === item.id
                      ? "bg-okapi-forest text-white"
                      : "bg-white/80 text-okapi-ink/65"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-2">
              {visibleTemplates.map((tpl) => {
                const active = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={busy}
                    onClick={() => showLocalTemplate(tpl.id)}
                    className={`rounded-2xl border px-4 py-3.5 text-left transition ${
                      active
                        ? "border-okapi-forest bg-white shadow-sm"
                        : "border-transparent bg-white/70 hover:border-[var(--okapi-stroke)] hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-okapi-ink">
                        {tpl.title}
                      </p>
                      <span className="rounded-full bg-okapi-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-okapi-forest">
                        {templateKindLabel(tpl)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-okapi-ink/50">
                      {tpl.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          <section
            className={`scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 lg:px-8 ${
              mobilePreview ? "block" : "hidden lg:block"
            }`}
          >
            {!draftText ? (
              <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center rounded-[28px] border border-dashed border-[var(--okapi-stroke)] bg-white/50 px-6 py-16 text-center">
                <p className="font-[family-name:var(--font-syne)] text-xl font-bold">
                  Ouvre un modèle
                </p>
                <p className="mt-2 text-sm leading-6 text-okapi-ink/55">
                  Contrat, facture, rapport ou procédure : le document s’affiche
                  ici, prêt à relire.
                </p>
              </div>
            ) : (
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setMobilePreview(false)}
                    className="rounded-full border border-[var(--okapi-stroke)] bg-white px-3 py-1.5 text-xs font-semibold text-okapi-ink/70 lg:hidden"
                  >
                    ← Modèles
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing((value) => !value)}
                      className="rounded-full border border-[var(--okapi-stroke)] bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      {editing ? "Aperçu" : "Modifier"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDocx(
                          draftText,
                          `${(draftTitle || "modele").replace(/\s+/g, "-")}.docx`,
                          draftTitle || "Document",
                        )
                      }
                      className="rounded-full border border-[var(--okapi-stroke)] bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      Télécharger Word
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveDraft()}
                      className="rounded-full bg-okapi-amber px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Enregistrer
                    </button>
                  </div>
                </div>

                <section className="rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 p-4 lg:p-5">
                  <h2 className="text-sm font-semibold text-okapi-ink">
                    Okapi remplit avec tes infos
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-okapi-ink/50">
                    Noms, montants, dates, ville. Ce qui manque reste en
                    surbrillance. Tu peux aussi poser une question dans l’onglet
                    Questions.
                  </p>
                  <textarea
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    rows={3}
                    className="mt-3 w-full rounded-2xl border border-[var(--okapi-stroke)] bg-white px-3 py-3 text-sm leading-6"
                    placeholder="Ex. MMC SARL, Kinshasa, 1 200 000 CDF, échéance 15 janvier…"
                  />
                  <button
                    type="button"
                    disabled={busy || !brief.trim() || !templateId}
                    onClick={() => void fillTemplate()}
                    className="mt-3 rounded-2xl bg-okapi-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? "Okapi prépare…" : "Okapi, remplis le modèle"}
                  </button>
                  {!user ? (
                    <p className="mt-2 text-xs text-okapi-ink/45">
                      Connecte-toi seulement pour enregistrer le brouillon dans
                      le coffre.
                    </p>
                  ) : null}
                  {savedNote ? (
                    <p className="mt-3 text-sm text-okapi-forest">{savedNote}</p>
                  ) : null}
                  <p className="mt-3 text-[11px] leading-5 text-okapi-ink/40">
                    Brouillon à vérifier. Ce n’est pas un acte signé ni un avis
                    juridique.
                  </p>
                </section>

                <article className="rounded-[28px] border border-[var(--okapi-stroke)] bg-[#fffdf8] px-5 py-6 shadow-[0_18px_40px_rgba(20,38,28,0.08)] lg:px-10 lg:py-10">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--okapi-stroke)] pb-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-okapi-forest/70">
                        {selected ? templateKindLabel(selected) : VAULT_KIND_LABEL[draftKind]}
                      </p>
                      <input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        className="mt-1 w-full bg-transparent font-[family-name:var(--font-syne)] text-2xl font-bold tracking-tight text-okapi-ink outline-none"
                        aria-label="Titre du brouillon"
                      />
                    </div>
                    <p className="rounded-full bg-okapi-mist px-3 py-1 text-[11px] font-medium text-okapi-ink/55">
                      {remaining} champ{remaining > 1 ? "s" : ""} à compléter
                    </p>
                  </div>

                  <div className="mt-6">
                    {editing ? (
                      <textarea
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        rows={22}
                        className="min-h-[28rem] w-full resize-y bg-transparent text-[15px] leading-7 text-okapi-ink outline-none"
                        aria-label="Brouillon du document"
                      />
                    ) : (
                      <DocumentPreview text={previewBody(draftText)} />
                    )}
                  </div>
                </article>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === "coffre" ? (
        <div className="scrollbar-thin flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {!user ? (
              <div className="rounded-[28px] border border-[var(--okapi-stroke)] bg-white/80 p-8 text-center">
                <p className="font-[family-name:var(--font-syne)] text-xl font-bold">
                  Ton coffre
                </p>
                <p className="mt-2 text-sm text-okapi-ink/55">
                  Connecte-toi pour importer tes contrats, factures et rapports.
                </p>
                <button
                  type="button"
                  onClick={onNeedLogin}
                  className="mt-5 rounded-2xl bg-okapi-forest px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Se connecter
                </button>
              </div>
            ) : (
              <>
                <section className="rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 p-5">
                  <h2 className="text-sm font-semibold">Importer un document</h2>
                  <p className="mt-1 text-xs leading-5 text-okapi-ink/50">
                    PDF, Word, Excel, CSV ou texte. Okapi garde le texte pour
                    répondre avec extraits.
                  </p>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value as VaultKind)}
                      className="rounded-2xl border border-[var(--okapi-stroke)] bg-white px-3 py-2.5 text-sm"
                      aria-label="Type de document"
                    >
                      {VAULT_KINDS.map((item) => (
                        <option key={item} value={item}>
                          {VAULT_KIND_LABEL[item]}
                        </option>
                      ))}
                    </select>
                    <input
                      ref={fileRef}
                      type="file"
                      accept={CHAT_DOCUMENT_ACCEPT}
                      className="hidden"
                      onChange={(e) => void onPick(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => fileRef.current?.click()}
                      className="rounded-2xl bg-okapi-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Traitement…" : "Choisir un fichier"}
                    </button>
                  </div>
                </section>

                {loading ? (
                  <p className="text-sm text-okapi-ink/45">Chargement…</p>
                ) : null}

                {!loading && documents.length === 0 ? (
                  <div className="rounded-[24px] border border-dashed border-[var(--okapi-stroke)] bg-white/55 p-8 text-center">
                    <p className="text-sm font-semibold">Aucun document encore</p>
                    <p className="mt-2 text-xs text-okapi-ink/50">
                      Importe un fichier, ou enregistre un modèle depuis
                      l’onglet Modèles.
                    </p>
                  </div>
                ) : null}

                {documents.map((doc) => (
                  <article
                    key={doc.id}
                    className="flex items-center justify-between gap-4 rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-okapi-ink">
                        {doc.title}
                      </h2>
                      <p className="mt-1 text-xs text-okapi-ink/45">
                        {VAULT_KIND_LABEL[doc.kind] ?? "Autre"} · {doc.file_name} ·{" "}
                        {formatWhen(doc.created_at)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void remove(doc.id)}
                      className="rounded-full bg-okapi-mist px-3 py-1 text-[11px] font-medium text-okapi-ink/50"
                    >
                      Retirer
                    </button>
                  </article>
                ))}
              </>
            )}
          </div>
        </div>
      ) : null}

      {tab === "questions" ? (
        <div className="scrollbar-thin flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {!user && !draftText.trim() ? (
              <div className="rounded-[28px] border border-[var(--okapi-stroke)] bg-white/80 p-8 text-center">
                <p className="font-[family-name:var(--font-syne)] text-xl font-bold">
                  Demander à Okapi
                </p>
                <p className="mt-2 text-sm text-okapi-ink/55">
                  Ouvre un modèle, puis pose ta question sur le brouillon.
                  Connecte-toi pour interroger tout le coffre.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("modeles")}
                  className="mt-5 rounded-2xl bg-okapi-forest px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Ouvrir un modèle
                </button>
              </div>
            ) : (
              <section className="rounded-[24px] border border-[var(--okapi-stroke)] bg-white/80 p-5">
                <h2 className="text-sm font-semibold">Okapi répond avec extraits</h2>
                <p className="mt-1 text-xs leading-5 text-okapi-ink/50">
                  {user && documents.length > 0
                    ? "Exemple : que dit le contrat sur les pénalités de retard ?"
                    : "Okapi lit le brouillon ouvert. Exemple : quels champs restent à compléter ?"}
                </p>
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={4}
                  className="mt-4 w-full rounded-2xl border border-[var(--okapi-stroke)] bg-white px-3 py-3 text-sm leading-6"
                  placeholder="Pose ta question à Okapi…"
                />
                <button
                  type="button"
                  disabled={
                    busy ||
                    !question.trim() ||
                    (documents.length === 0 && !draftText.trim())
                  }
                  onClick={() => void ask()}
                  className="mt-3 rounded-2xl bg-okapi-amber px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Okapi cherche…" : "Demander à Okapi"}
                </button>
                {user && documents.length === 0 && !draftText.trim() ? (
                  <p className="mt-3 text-xs text-okapi-ink/45">
                    Ouvre un modèle, ou ajoute d’abord un document dans le coffre.
                  </p>
                ) : null}
                {answer ? (
                  <div className="mt-5 rounded-2xl bg-okapi-mist/80 px-4 py-4">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-okapi-ink">
                      {answer}
                    </p>
                    {citations.length ? (
                      <ul className="mt-4 space-y-3">
                        {citations.map((cite) => (
                          <li
                            key={`${cite.docId}-${cite.excerpt.slice(0, 24)}`}
                            className="rounded-2xl bg-white/80 px-3 py-2 text-xs leading-5 text-okapi-ink/60"
                          >
                            <span className="font-semibold text-okapi-forest">
                              {cite.title}
                            </span>
                            {" · "}
                            {cite.kindLabel}
                            <span className="mt-1 block">{cite.excerpt}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-3 text-[11px] text-okapi-ink/40">
                      Brouillon à vérifier. Okapi cite les extraits ; tu valides.
                    </p>
                  </div>
                ) : null}
              </section>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
