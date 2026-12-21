import { GeminiContentSchema, GeminiPartSchema } from '../gemini';

describe('Gemini content schemas', () => {
  it('keeps unknown keys on every level, so the model content can be sent back unchanged', () => {
    const content = {
      role: 'model',
      extra: 1,
      parts: [
        { text: 'thinking', thought: true, thoughtSignature: 'SIG==' },
        { functionCall: { id: 'c1', name: 'search_places', args: { query: 'x' }, future: true }, thoughtSignature: 'SIG2==' },
      ],
    };
    expect(GeminiContentSchema.parse(content)).toEqual(content);
  });

  it('accepts a call without id and args, and content without a role', () => {
    expect(GeminiContentSchema.safeParse({ parts: [{ functionCall: { name: 'search_places' } }] }).success).toBe(true);
  });

  it('rejects content without parts, a non-string text and a call without a name', () => {
    expect(GeminiContentSchema.safeParse({ role: 'model' }).success).toBe(false);
    expect(GeminiPartSchema.safeParse({ text: 1 }).success).toBe(false);
    expect(GeminiPartSchema.safeParse({ functionCall: { id: 'c1' } }).success).toBe(false);
  });
});
