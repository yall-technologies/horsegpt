import type { Metadata } from "next";
import { ChatPage } from "@features/messages/server";

export const metadata: Metadata = { title: "Conversation" };
export default ChatPage;
