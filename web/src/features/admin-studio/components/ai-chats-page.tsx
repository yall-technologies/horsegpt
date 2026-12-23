import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { AiChatsClient } from "./ai-chats-client";

export const aiChatsMetadata: Metadata = { title: "Full AI Chats · Founder OS" };

export async function AiChatsPage() {
  await requireStudioAdmin();
  return (
    <>
      <PageHeader
        title="Full AI Chats & Error Inspector"
        sub="Inspect full member AI conversations, latency, and failed/503 responses in real time with optional PII redaction. Each chat you open is recorded in the audit log."
      />
      <AiChatsClient />
    </>
  );
}
