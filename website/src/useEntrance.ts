import { useLayoutEffect } from 'react';
import { fontsReady, gateEntrance } from './entrance';

const FONTS = ['800 1em "Manrope Variable"', '400 1em "Inter Variable"'];

const loaded = (img: HTMLImageElement) =>
  img.complete ? Promise.resolve() : new Promise<void>((done) => (img.addEventListener('load', () => done(), { once: true }), img.addEventListener('error', () => done(), { once: true })));

// Layout effect, so the hold is on <html> before the first paint; if this never runs the CSS entrance just plays.
export function useEntrance() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    return gateEntrance({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      assets: [
        ...Array.from(document.querySelectorAll<HTMLImageElement>('.stage-photo img, .phone-screen img'), loaded),
        ...fontsReady(document.fonts, FONTS),
      ],
      hold: () => {
        root.dataset.enter = 'hold';
      },
      release: () => {
        delete root.dataset.enter;
      },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id as number),
    });
  }, []);
}
