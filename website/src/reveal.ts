// Scroll reveals, ported from the design. Everything is visible by default: only what sits below the fold of a page
// that really scrolls is held back (data-rv="wait"), so print, no-JS, reduced motion and a failed script show the page.
// The logic runs over a small env, so it can be tested without a browser.

export type RevealEnv = {
  query: (selector: string) => HTMLElement[];
  page: () => { height: number; width: number; scrollHeight: number; scrollTop: number };
  reducedMotion: boolean;
  IntersectionObserver: typeof IntersectionObserver | undefined;
  now: () => number;
  // calls fn when the user switches reduced motion on after the page loaded
  onReducedMotion: (fn: () => void) => () => void;
  listen: (type: 'focusin' | 'beforeprint', fn: (e: Event) => void) => () => void;
};

export type Clock = { last: number; ready: number };
type Turn = 'chip' | 'stop' | 'plain' | 'panel';

const GAP = { chip: 35, stop: 90, plain: 60 };
const MAX_WAIT = 280;
const PANEL_LEAD = 160;
const SETTLE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'; // same curve as --ease-settle; WAAPI cannot read a CSS variable
const PHONE_MAX = 768;

export const newClock = (): Clock => ({ last: -1e4, ready: 0 });

// Neighbours take turns; nobody waits more than 280 ms, so a fast scroll never leaves holes.
// A panel goes at once and makes its chips wait 160 ms for it to land.
export function nextTurn(clock: Clock, kind: Turn, now: number): number {
  if (kind === 'panel') {
    clock.ready = now + PANEL_LEAD;
    clock.last = -1e4;
    return 0;
  }
  const from = Math.max(now, clock.ready);
  clock.last = Math.min(Math.max(from, clock.last + GAP[kind]), from + MAX_WAIT);
  return clock.last - now;
}

// Travel in px: shorter on a phone
export const rise = (px: number, phone: boolean) => (phone ? Math.min(px, px > 12 ? 12 : 8) : px);

// What is held back, mapped to our markup
const HELD = ['.strip > .tile', '.sec-head > *', '.friends-panel', '.friends-panel .chip-hit', '.trow', '.replan', '.bento', '.tiers', '.cmp', '.faq__list', '.close', '.giant'];
const BOXES = '.strip,.friends-panel,.suggest,.sec-head,.bento-grid';

const kindOf = (el: HTMLElement): Turn => (el.matches('.friends-panel') ? 'panel' : el.matches('.chip-hit') ? 'chip' : el.matches('.trow') ? 'stop' : 'plain');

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

  const go = (node: Element | null | undefined, ms: number, from: string, fade: boolean, delay: number, wait = 0) =>
    node?.animate(
      [
        { ...(fade && { opacity: 0 }), ...(from && { transform: from }) },
        { ...(fade && { opacity: 1 }), ...(from && { transform: 'none' }) },
      ],
      { duration: ms, delay: delay + wait, easing: SETTLE, fill: 'backwards' },
    );

  const play = (el: HTMLElement, label: HTMLElement | null, d: number) => {
    if (el.matches('.chip-hit')) go(el, 220, 'scale(.94)', true, d);
    else if (el.matches('.close')) go(el, 420, 'scale(.98)', true, d);
    else if (el.matches('.giant')) go(el.firstElementChild, 420, up(24), true, d);
    else if (el.matches('.tile')) {
      // The hairlines fade in place; only what is inside the tile rises, and the avatars fan out.
      go(el, 220, '', true, d);
      Array.from(el.children).forEach((k) => go(k, 220, up(12), false, d));
      el.querySelectorAll('.av').forEach((k, i) => go(k, 180, `translateX(${-14 * i}px)`, true, d, 20 + 35 * i));
    } else if (label) {
      // One stop of the day: its label, the dot on the rail, the card; the AI card settles a beat later.
      go(label, 320, up(10), true, d);
      go(el.querySelector('.rail')?.firstElementChild, 160, '', true, d);
      go(el.querySelector('.tcol'), 320, up(10), true, d);
      go(el.querySelector('.ai-card'), 420, 'scale(.985)', false, d, 60);
    } else go(el, 320, up(12), true, d);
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
    return nextTurn(clock, kindOf(el), now);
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
    { threshold: [0, 0.03, 0.06, 0.09, 0.12, 0.15] },
  );

  for (const sel of HELD) {
    for (const el of env.query(sel)) {
      if (!hold(el)) continue;
      if (sel === '.trow') hold(el.previousElementSibling as HTMLElement | null);
      io.observe(el);
    }
  }

  const showAll = () => env.query('[data-rv="wait"]').forEach((el) => show(el));
  const showFocused = (e: Event) => {
    for (let el = e.target as HTMLElement | null; el; el = el.parentElement) show(el);
  };
  const offs = [
    env.listen('beforeprint', showAll),
    env.listen('focusin', showFocused),
    env.onReducedMotion(() => {
      showAll();
      io.disconnect();
    }),
  ];

  return () => {
    io.disconnect();
    offs.forEach((off) => off());
    env.query('[data-rv]').forEach((el) => delete el.dataset.rv);
  };
}
