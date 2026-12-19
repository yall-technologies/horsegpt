import "server-only";
import { call } from "./call";

// The sender describes a photo or video after sending; empty removes it (horsegpt.dm_set_alt).
export const setAlt = (message: string, path: string, alt: string) => call<null>("dm_set_alt", { p_message: message, p_path: path, p_alt: alt });
