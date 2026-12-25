import type { TextStreamPart, ToolSet } from "ai";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>> };

/** The pieces of one pass and then, when the first left nothing to read, of a second. */
export async function* partsOf(first: Pass, unwritten: () => boolean, again: () => Promise<Pass>) {
  yield* first.fullStream;
  if (unwritten()) yield* (await again()).fullStream;
}
