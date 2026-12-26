import type { AiReply } from "@/lib/ai/types";

export type FunzaChatItem = {
  id: string;
  mine: boolean;
  text: string;
  time: string;
  reply?: AiReply;
};

export type FunzaConversationSummary = {
  id: string;
  title: string;
  subject: string;
  preview: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
};

export type FunzaConversation = FunzaConversationSummary & {
  messages: FunzaChatItem[];
};
