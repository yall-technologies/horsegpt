import type { Source } from "@core/ui/source";
import type { Action } from "./chat-types";

// One message in a chat, and the answer while it is still arriving. Shared by the chat view and the answer pieces.
export type Msg = { id?: string; rating?: 1 | -1; role: "user" | "assistant"; content: string; citations?: Source[]; actions?: Action[]; model?: string | null; modelLabel?: string | null; stopped?: boolean; upload?: { key: string; files: File[]; note: string | null } };
export type Live = { text: string; sources: Source[]; status: string | null };
