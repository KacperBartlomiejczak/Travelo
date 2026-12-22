import { useEffect } from 'react';
import { anchorTarget, createScroller, wheelDelta } from './smoothScroll';

// Does this element, or one above it, scroll itself in the direction of dy?
function innerScrolls(from: EventTarget | null, dy: number) {
  for (let el = from instanceof Element ? from : null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) {
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
    }
  }
  return false;
}

// Where the browser itself would put the section: its top at the top of the screen, minus scroll-margin-top
const anchorY = (el: Element) => el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);

// Touch, keys and the scrollbar stay native. Anchors still work without this: it only adds the glide.
export function useSmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scroller = createScroller({
      read: () => {
        const d = document.scrollingElement ?? document.documentElement;
        return { y: d.scrollTop, max: d.scrollHeight - d.clientHeight };
      },
      // instant: a smooth scroll-behavior in CSS must not smooth our own steps a second time
      write: (y) => window.scrollTo({ top: y, behavior: 'instant' }),
      frame: (fn) => requestAnimationFrame(fn),
      cancel: (id) => cancelAnimationFrame(id),
    });

    const onWheel = (e: WheelEvent) => {
      if (reduced.matches) return;
      const dy = wheelDelta(e, { pageHeight: window.innerHeight, innerScrolls: (d) => innerScrolls(e.target, d) });
      if (dy !== null && scroller.wheel(dy)) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (reduced.matches || !(a instanceof HTMLAnchorElement)) return;
      const id = anchorTarget(e, { href: a.href, target: a.target, download: a.hasAttribute('download'), skip: a.classList.contains('skip') }, window.location);
      const el = id === null ? null : document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      if (window.location.hash !== a.hash) history.pushState(null, '', a.hash);
      scroller.glideTo(() => anchorY(el));
      // a keyboard activation moves focus to the section like the native jump does
      if (e.detail === 0) {
        if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.focus({ preventScroll: true });
      }
    };
    const onReduced = () => reduced.matches && scroller.stop();

    window.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('click', onClick);
    reduced.addEventListener('change', onReduced);
    return () => {
      scroller.stop();
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('click', onClick);
      reduced.removeEventListener('change', onReduced);
    };
  }, []);
}
