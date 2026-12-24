// Scroll reveals, ported from the design. Everything is visible by default: only what sits below the fold of a page
// that really scrolls is held back (data-rv="wait"), so print, no-JS, reduced motion and a failed script show the page.
// The logic runs over a small env, so it can be tested without a browser.

export type RevealEnv = {
  query: (selector: string) => HTMLElement[];
  page: () => { height: number; width: number; scrollHeight: number; scrollTop: number };
  reducedMotion: boolean;
  IntersectionObserver: typeof IntersectionObserver | undefined;
  now: () => number;
  // calls fn when the page size changes (a reflow with no scroll); returns the disconnect
  observeSize: (fn: () => void) => () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
  // calls fn when the user switches reduced motion on after the page loaded
  onReducedMotion: (fn: () => void) => () => void;
  listen: (type: 'focusin' | 'beforeprint' | 'scroll' | 'resize', fn: (e: Event) => void) => () => void;
};

export type Clock = { last: number; n: number };

// Neighbours take turns with gaps that shrink (120, 90, 70, then 70 again); nobody waits more than 400 ms.
const GAPS = [120, 90, 70];
const MAX_WAIT = 400;
// The same curve as --ease-enter; WAAPI cannot read a CSS variable
export const ENTER = 'cubic-bezier(0.33, 1, 0.68, 1)';
const PHONE_MAX = 768;
const PHONE_RISE_CAP = 20;
// A piece starts once it is above 80% of the screen height
// When scrolling stops, whatever is really on screen plays, even below the 80% line
const QUIET_MS = 150;
const START_LINE = '0px 0px -20% 0px';

export const newClock = (): Clock => ({ last: -1e4, n: 0 });

export function nextTurn(clock: Clock, now: number): number {
  const next = clock.last + GAPS[Math.min(clock.n, GAPS.length - 1)]!;
  if (next <= now) {
    clock.n = 0;
    clock.last = now;
  } else {
    clock.n += 1;
    clock.last = Math.min(next, now + MAX_WAIT);
  }
  return clock.last - now;
}

// Travel in px: shorter on a phone
export const rise = (px: number, phone: boolean) => (phone ? Math.min(px, PHONE_RISE_CAP) : px);

// What is held back, mapped to our markup
const HELD = ['.strip > .tile', '.sec-head', '.friends-panel', '.trow', '.replan', '.bento', '.tiers', '.cmp', '.why-list', '.faq__list', '.close', '.giant'];
const BOXES = '.strip,.friends-panel,.suggest,.sec-head,.bento-grid';

export function armReveal(env: RevealEnv): (() => void) | undefined {
  const IO = env.IntersectionObserver;
  if (!IO || env.reducedMotion) return;
  const page = env.page();
  if (page.scrollHeight <= page.height + 1 || page.scrollTop > 0) return;
  const phone = page.width < PHONE_MAX;
  const up = (px: number) => `translateY(${rise(px, phone)}px)`;
  const clocks = new Map<HTMLElement, Clock>();

  const hold = (el: HTMLElement | null | undefined) => {
    if (!el || el.getBoundingClientRect().top < page.height) return false;
    el.dataset.rv = 'wait';
    return true;
  };

  const go = (node: Element | null | undefined, ms: number, from: string, fade: boolean, delay: number, wait = 0, prop: 'transform' | 'translate' = 'transform') =>
    node?.animate(
      [
        { ...(fade && { opacity: 0 }), ...(from && { [prop]: from }) },
        { ...(fade && { opacity: 1 }), ...(from && { [prop]: prop === 'translate' ? '0 0' : 'none' }) },
      ],
      { duration: ms, delay: delay + wait, easing: ENTER, fill: 'backwards' },
    );

  const play = (el: HTMLElement, label: HTMLElement | null, d: number) => {
    if (el.matches('.close')) {
      go(el, 900, '', true, d);
      go(el.querySelector('img'), 900, 'scale(1.06)', false, d);
    } else if (el.matches('.giant')) go(el.firstElementChild, 700, up(24), true, d);
    else if (el.matches('.tile')) {
      // The hairlines fade in place; only what is inside the tile rises.
      go(el, 600, '', true, d);
      Array.from(el.children).forEach((k) => go(k, 600, up(16), false, d));
    } else if (el.matches('.bento')) {
      const media = el.querySelectorAll('.bento-media');
      if (media.length) {
        // The frame fades in place; the screenshots rise from the bottom of the tile, which clips them. translate leaves the hover transform alone.
        go(el, 700, '', true, d);
        media.forEach((m) => go(m, 800, `0 ${rise(48, phone)}px`, false, d, 0, 'translate'));
      } else go(el, 700, up(32), true, d);
    } else if (el.matches('.sec-head')) go(el, 700, up(32), true, d);
    else if (label) {
      // One stop of the day: its label, the dot on the rail, the card; the AI card settles a beat later.
      go(label, 700, up(16), true, d);
      go(el.querySelector('.rail')?.firstElementChild, 400, '', true, d);
      go(el.querySelector('.tcol'), 700, up(16), true, d);
      go(el.querySelector('.ai-card'), 700, 'scale(.985)', false, d, 60);
    } else go(el, 700, up(24), true, d);
  };

  // delay undefined = show at once (jumped past, focused, print)
  const show = (el: HTMLElement, delay?: number) => {
    if (el.dataset.rv !== 'wait') return;
    el.dataset.rv = 'done';
    io.unobserve(el);
    const label = el.matches('.trow') ? (el.previousElementSibling as HTMLElement | null) : null;
    if (label) label.dataset.rv = 'done';
    // Already visible (done) above; a failing animation must never stop the rest of the batch or the sweep
    if (delay === undefined || typeof el.animate !== 'function') return;
    try {
      play(el, label, delay);
    } catch {
      // the element is simply there
    }
  };

  const turn = (el: HTMLElement, now: number) => {
    const box = (el.closest(BOXES) as HTMLElement | null) ?? el;
    const clock = clocks.get(box) ?? newClock();
    clocks.set(box, clock);
    return nextTurn(clock, now);
  };

  // Each piece plays once, as soon as 15% of it (or 96 px of a tall one) is on screen.
  const io = new IO(
    (entries) => {
      const now = env.now();
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (el.dataset.rv !== 'wait' || !e.isIntersecting) continue;
        if (e.intersectionRatio < 0.149 && e.intersectionRect.height < 96) continue;
        show(el, turn(el, now));
      }
      // Jumped past (End key, anchor link): it is above the screen, so it is simply there.
      env.query('[data-rv="wait"]').forEach((el) => {
        if (el.getBoundingClientRect().bottom < 0) show(el);
      });
    },
    { threshold: [0, 0.03, 0.06, 0.09, 0.12, 0.15], rootMargin: START_LINE },
  );

  for (const sel of HELD) {
    for (const el of env.query(sel)) {
      if (!hold(el)) continue;
      if (sel === '.trow') hold(el.previousElementSibling as HTMLElement | null);
      io.observe(el);
    }
  }

  // The last pieces may never reach the 80% line. At the bottom of the page (or on a window taller than the page) everything still waiting plays.
  const settleAtEnd = () => {
    const p = env.page();
    if (p.scrollTop + p.height < p.scrollHeight - 1) return;
    const now = env.now();
    // a stop's label plays with its row
    env.query('[data-rv="wait"]').forEach((el) => !el.matches('.slotname') && show(el, el.getBoundingClientRect().bottom < 0 ? undefined : turn(el, now)));
  };
  let quietTimer: unknown;
  const settleWhenQuiet = () => {
    quietTimer = undefined;
    const { height } = env.page();
    const now = env.now();
    env.query('[data-rv="wait"]').forEach((el) => {
      if (el.matches('.slotname')) return;
      const r = el.getBoundingClientRect();
      const seen = Math.min(r.bottom, height) - Math.max(r.top, 0);
      if (r.bottom < 0) show(el);
      else if (seen > 0 && (seen >= 96 || seen / (r.bottom - r.top) >= 0.15)) show(el, turn(el, now));
    });
  };
  const onMove = () => {
    settleAtEnd();
    env.clearTimer(quietTimer);
    quietTimer = env.setTimer(settleWhenQuiet, QUIET_MS);
  };
  // ResizeObserver calls back once as soon as it observes; that first call is not a change
  let sized = false;
  const stopSize = env.observeSize(() => (sized ? onMove() : (sized = true)));
  const showAll = () => env.query('[data-rv="wait"]').forEach((el) => show(el));
  const showFocused = (e: Event) => {
    for (let el = e.target as HTMLElement | null; el; el = el.parentElement) show(el);
  };
  const offs = [
    env.listen('beforeprint', showAll),
    env.listen('focusin', showFocused),
    env.listen('scroll', onMove),
    env.listen('resize', onMove),
    env.onReducedMotion(() => {
      env.clearTimer(quietTimer);
      stopSize();
      showAll();
      io.disconnect();
    }),
  ];

  return () => {
    io.disconnect();
    env.clearTimer(quietTimer);
    stopSize();
    offs.forEach((off) => off());
    env.query('[data-rv]').forEach((el) => delete el.dataset.rv);
  };
}
