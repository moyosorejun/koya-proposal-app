// The shape Claude must answer in (03 "AI design"), as a zod check and as the JSON
// schema sent with the request (structured outputs, D30).
import { z } from "zod";
import { SECTION_KEYS, type SectionKey } from "@/lib/proposal/sections";

const sectionShape = Object.fromEntries(SECTION_KEYS.map((k) => [k, z.string().min(1)])) as Record<SectionKey, z.ZodString>;

export const generationSchema = z.object({
  sections: z.object(sectionShape),
  gaps: z.array(z.string()),
  used_supporting_material: z.array(z.string()),
});

export type GenerationOutput = z.infer<typeof generationSchema>;

export const generationJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["sections", "gaps", "used_supporting_material"],
  properties: {
    sections: {
      type: "object",
      additionalProperties: false,
      required: [...SECTION_KEYS],
      properties: Object.fromEntries(SECTION_KEYS.map((k) => [k, { type: "string" }])),
    },
    gaps: { type: "array", items: { type: "string" } },
    used_supporting_material: { type: "array", items: { type: "string" } },
  },
} as const;

/** Reads the model's text as JSON. Tolerates a ```json fence around it. Returns null if it is not valid. */
export function readGeneration(text: string): { ok: true; value: GenerationOutput } | { ok: false; problem: string } {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { ok: false, problem: "The answer was not valid JSON." };
  }
  const parsed = generationSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, problem: `The answer did not match the expected shape (${first?.path.join(".") || "root"}: ${first?.message}).` };
  }
  return { ok: true, value: parsed.data };
}

// ------------------------------------------------------------------ Revise one section (R5)

export const reviseSchema = z.object({
  content: z.string().min(1),
  gaps: z.array(z.string()),
  used_supporting_material: z.array(z.string()),
});
export type ReviseOutput = z.infer<typeof reviseSchema>;

export const reviseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["content", "gaps", "used_supporting_material"],
  properties: {
    content: { type: "string" },
    gaps: { type: "array", items: { type: "string" } },
    used_supporting_material: { type: "array", items: { type: "string" } },
  },
} as const;

/** Reads any JSON answer against a zod shape, with the same tolerance as readGeneration. */
export function readJson<T>(schema: z.ZodType<T>, text: string): { ok: true; value: T } | { ok: false; problem: string } {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { ok: false, problem: "The answer was not valid JSON." };
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, problem: `The answer did not match the expected shape (${first?.path.join(".") || "root"}: ${first?.message}).` };
  }
  return { ok: true, value: parsed.data };
}
