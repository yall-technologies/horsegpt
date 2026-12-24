// Search inside past chats: one line per chat, and found words marked without trusting the message text.
import assert from "node:assert/strict";
import test from "node:test";
import { onePerChat, snippetParts } from "../../src/features/chat-ai/domain/chat-search-shared.ts";

test("found words are marked, everything else stays plain text", () => {
  assert.deepEqual(snippetParts("the <b>futurity</b> in <script>x</script>"), [
    { text: "the ", hit: false }, { text: "futurity", hit: true }, { text: " in <script>x</script>", hit: false }]);
  assert.deepEqual(snippetParts("no match"), [{ text: "no match", hit: false }]);
});

test("each chat shows once, with its best match", () => {
  const hit = (conversation_id, message_id) => ({ conversation_id, message_id, title: "t", snippet: "" });
  assert.deepEqual(onePerChat([hit("a", 1), hit("b", 2), hit("a", 3)]).map((h) => h.message_id), [1, 2]);
});
