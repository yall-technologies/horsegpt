// The only re-export of the AI toolkit's vendor-neutral pieces. Apps import these from @core/ai,
// never from "ai" or "@ai-sdk/*" (enforced by dependency-cruiser rule no-ai-sdk-outside-core).
export { tool, type ToolSet, type ModelMessage } from "ai";
