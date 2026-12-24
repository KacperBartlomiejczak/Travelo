import { type Locale, LocaleSchema } from '@/schemas/common';

/** The app language (e.g. "pl", "pl-PL", "id") as a request locale; anything unsupported falls back to English. */
export const toLocale = (language: string): Locale => {
  const parsed = LocaleSchema.safeParse(language.split('-')[0]);
  return parsed.success ? parsed.data : 'en';
};
