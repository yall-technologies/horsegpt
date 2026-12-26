import "server-only";
import { rows } from "./rows";
import type { SavedMessage } from "../domain/types";

export const savedMessages = () => rows<SavedMessage>("msg_saved_list");
