const THINK_BLOCK = /<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi;
const THINK_END = /^[\s\S]*<\/think(?:ing)?>/i, THINK_OPEN = /<think(?:ing)?>[\s\S]*$/i;

/** The AI's reply without its thinking. Thinking that never ends leaves nothing after it. */
export const spoken = (reply: string): string =>
  reply.replace(THINK_BLOCK, " ").replace(THINK_END, " ").replace(THINK_OPEN, " ").trim();
