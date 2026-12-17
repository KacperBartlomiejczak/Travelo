export type Lang = 'pl' | 'en';

export function isLang(v: unknown): v is Lang {
  return v === 'pl' || v === 'en';
}

const norm = (v: string | null): Lang | null => {
  const l = v?.trim().toLowerCase();
  return isLang(l) ? l : null;
};

export function pickLang(input: {
  query: string | null;
  stored: string | null;
  browser: readonly string[];
}): Lang {
  const fromBrowser = input.browser
    .map((b) => norm(b.split('-')[0] ?? ''))
    .find((l) => l !== null);
  return norm(input.query) ?? norm(input.stored) ?? fromBrowser ?? 'en';
}
