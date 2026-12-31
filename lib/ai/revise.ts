// Revise one section with Claude (R5, D43): one call per click, plus at most one JSON repair
// call (CLAUDE.md rule 9). Same retries, guard and logging records as the full draft.
import type { Intake } from "@/lib/intake";
import { runStructured, type MessagesClient, type StructuredResult } from "./generate";
import { buildReviseMessage, REVISE_REPAIR_MESSAGE, REVISE_SYSTEM_PROMPT } from "./prompt";
import { readJson, reviseJsonSchema, reviseSchema, type ReviseOutput } from "./schema";

/** One section is at most ~20,000 characters; this leaves room for thinking and the JSON. */
export const REVISE_MAX_TOKENS = 8000;

export function reviseSection(o: {
  client: MessagesClient;
  model: string;
  intake: Intake;
  supportingText: string;
  sectionKey: string;
  currentContent: string;
  otherSections: Array<{ key: string; content: string }>;
  instruction: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<StructuredResult<ReviseOutput>> {
  return runStructured({
    client: o.client,
    model: o.model,
    system: REVISE_SYSTEM_PROMPT,
    userMessage: buildReviseMessage(o),
    jsonSchema: reviseJsonSchema,
    read: (text) => readJson(reviseSchema, text),
    repairMessage: REVISE_REPAIR_MESSAGE,
    purpose: "regenerate",
    maxTokens: REVISE_MAX_TOKENS,
    effort: "low",
    refusalMessage: "The AI declined to revise this section. Try a different instruction.",
    unreadableMessage: "The AI answer could not be read, even after one repair attempt. The section was not changed; try again.",
    sleep: o.sleep,
    now: o.now,
  });
}
