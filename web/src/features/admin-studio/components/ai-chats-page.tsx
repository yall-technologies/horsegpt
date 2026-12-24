import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { AiChatsClient } from "./ai-chats-client";

export const aiChatsMetadata: Metadata = { title: "AI chats" };

export async function AiChatsPage() {
  await requireStudioAdmin();
  return (
    <>
      <PageHeader
        title="AI chats"
        sub="Read members' chats with the AI, and see answers that failed. You can hide private details. Each chat you open is recorded in the audit log."
      />
      <AiChatsClient />
    </>
  );
}
