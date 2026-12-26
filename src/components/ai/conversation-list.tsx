"use client";

import { useMemo, useState } from "react";

import type { FunzaConversationSummary } from "@/lib/ai/conversation-types";

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ConversationList({
  conversations,
  loading,
  activeId,
  onOpen,
  onNew,
  onDelete,
}: {
  conversations: FunzaConversationSummary[];
  loading: boolean;
  activeId?: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete?: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((conversation) =>
      `${conversation.title} ${conversation.subject} ${conversation.preview}`.toLowerCase().includes(needle),
    );
  }, [conversations, query]);

  return (
    <section className="funza-card mt-3 rounded-[24px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-[#1d6bff]">Mes conversations</p>
          <p className="mt-1 text-xs text-[#7b8eae]">Retrouve une ancienne conversation, ou continue celle d&apos;hier.</p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="funza-btn funza-btn-primary rounded-full px-4 py-2 text-xs font-bold text-white"
        >
          Nouvelle conversation
        </button>
      </div>

      {conversations.length > 3 ? (
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher une conversation..."
          className="mt-3 w-full rounded-2xl bg-[#f4f7fd] px-4 py-2.5 text-sm outline-none"
        />
      ) : null}

      {loading ? <p className="mt-4 text-sm text-[#6d82a6]">Chargement de tes conversations...</p> : null}

      {!loading && !conversations.length ? (
        <p className="mt-4 rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm text-[#16325c]">
          Tu n&apos;as pas encore d&apos;ancienne conversation. Commence-en une nouvelle pour poser ta question.
        </p>
      ) : null}

      {!loading && conversations.length && !filtered.length ? (
        <p className="mt-4 text-sm text-[#6d82a6]">Aucune conversation ne correspond à « {query} ».</p>
      ) : null}

      {!loading && filtered.length ? (
        <ul className="funza-stagger mt-4 space-y-2">
          {filtered.map((conversation) => (
            <li key={conversation.id} className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => onOpen(conversation.id)}
                className={`funza-btn min-w-0 flex-1 rounded-2xl px-4 py-3 text-left ${
                  conversation.id === activeId ? "bg-[#eaf1ff] ring-1 ring-[#1d6bff]/30" : "bg-[#f4f7fd] hover:bg-[#eaf1ff]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold text-[#16325c]">{conversation.title}</p>
                  <span className="shrink-0 text-[11px] text-[#7b8eae]">{formatWhen(conversation.updatedAt)}</span>
                </div>
                <p className="mt-1 text-xs text-[#6d82a6]">
                  {conversation.subject} · {conversation.messageCount} message{conversation.messageCount > 1 ? "s" : ""}
                </p>
                {conversation.preview ? <p className="mt-1 line-clamp-2 text-xs text-[#16325c]">{conversation.preview}</p> : null}
              </button>
              {onDelete ? (
                <button
                  type="button"
                  aria-label={`Supprimer ${conversation.title}`}
                  onClick={() => onDelete(conversation.id)}
                  className="shrink-0 rounded-2xl bg-[#f4f7fd] px-3 text-sm text-[#7b8eae] hover:bg-[#fdecec] hover:text-[#c24141]"
                >
                  ✕
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
