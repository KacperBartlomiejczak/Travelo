import { useLayoutEffect } from 'react';
import { armReveal } from './reveal';

// Arms the scroll reveals once. Layout effect, so what is held back never paints; StrictMode's second run re-arms after a full cleanup.
export function useReveal() {
  useLayoutEffect(
    () =>
      armReveal({
        query: (sel) => Array.from(document.querySelectorAll<HTMLElement>(sel)),
        page: () => {
          const doc = document.scrollingElement ?? document.documentElement;
          return { height: window.innerHeight, width: window.innerWidth, scrollHeight: doc.scrollHeight, scrollTop: doc.scrollTop };
        },
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        IntersectionObserver: window.IntersectionObserver,
        now: () => performance.now(),
        observeSize: (fn) => {
          if (typeof ResizeObserver === 'undefined') return () => undefined;
          const ro = new ResizeObserver(fn);
          ro.observe(document.documentElement);
          return () => ro.disconnect();
        },
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (id) => window.clearTimeout(id as number),
        onReducedMotion: (fn) => {
          const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
          const on = (e: MediaQueryListEvent) => e.matches && fn();
          mq.addEventListener('change', on);
          return () => mq.removeEventListener('change', on);
        },
        listen: (type, fn) => {
          const target = type === 'focusin' ? document : window;
          target.addEventListener(type, fn);
          return () => target.removeEventListener(type, fn);
        },
      }),
    [],
  );
}
