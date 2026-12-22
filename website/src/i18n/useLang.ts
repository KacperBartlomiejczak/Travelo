import { useCallback, useEffect, useState } from 'react';
import { dicts } from './index';
import { pickLang, type Lang } from './pickLang';

const KEY = 'travelo-lang';

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, set] = useState<Lang>(() =>
    pickLang({
      query: new URLSearchParams(location.search).get('lang'),
      stored: read(),
      browser: navigator.languages,
    }),
  );
  const setLang = useCallback((l: Lang) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* storage unavailable: keep in-memory only */
    }
    set(l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = dicts[lang].meta.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', dicts[lang].meta.description);
  }, [lang]);
  return [lang, setLang];
}
