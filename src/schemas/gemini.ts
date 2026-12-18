import { z } from 'zod';

// Raw Gemini generateContent model turn. Imported by the Deno Edge Functions too.
// Loose on purpose: Gemini 3 needs the model content sent back unchanged (thoughtSignature, thought, ...).
export const GeminiPartSchema = z.looseObject({
  text: z.string().optional(),
  functionCall: z
    .looseObject({ id: z.string().optional(), name: z.string(), args: z.record(z.string(), z.unknown()).optional() })
    .optional(),
});
export type GeminiPart = z.infer<typeof GeminiPartSchema>;

export const GeminiContentSchema = z.looseObject({ role: z.string().optional(), parts: z.array(GeminiPartSchema) });
export type GeminiContent = z.infer<typeof GeminiContentSchema>;
