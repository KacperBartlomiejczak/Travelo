// Floating scroll: the wheel moves a target and the page eases towards it; same-page links glide.
// The maths and the state are pure over a small env, so they run without a browser.

export const TAU = 160; // ms: how long the page takes to cover about 63% of the way to the wheel target
export const GLIDE_MIN_MS = 700;
export const GLIDE_MAX_MS = 1200;
const GLIDE_FULL_AT = 1500; // px: from this distance the glide takes the longest
const LINE_PX = 32;
const TOLERANCE = 2; // px: more than this between what we wrote and what the page reads means someone else scrolled
const MAX_DT = 100;
const FIRST_DT = 16;
const ARRIVED = 0.5;

export type ScrollEnv = {
  read: () => { y: number; max: number };
  write: (y: number) => void;
  frame: (fn: (now: number) => void) => number;
  cancel: (id: number) => void;
};

export const normalizeWheel = (delta: number, mode: number, pageHeight: number) => (mode === 1 ? delta * LINE_PX : mode === 2 ? delta * pageHeight : delta);
export const damp = (pos: number, target: number, dt: number) => pos + (target - pos) * (1 - Math.exp(-dt / TAU));
// Longer hops take longer, so the speed stays readable
export const glideDuration = (distance: number) => GLIDE_MIN_MS + (GLIDE_MAX_MS - GLIDE_MIN_MS) * Math.min(Math.abs(distance) / GLIDE_FULL_AT, 1);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));

type WheelLike = { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; defaultPrevented: boolean };

// The vertical movement in px, or null when the browser should keep this wheel event
export function wheelDelta(e: WheelLike, env: { pageHeight: number; innerScrolls: (dy: number) => boolean }): number | null {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return null;
  const dy = normalizeWheel(e.deltaY, e.deltaMode, env.pageHeight);
  return env.innerScrolls(dy) ? null : dy;
}

// The id a plain click on a same-page link should glide to, or null to leave the click to the browser
export function anchorTarget(
  click: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean },
  link: { href: string; target: string; download: boolean; skip: boolean },
  here: { origin: string; pathname: string; search: string },
): string | null {
  if (click.defaultPrevented || click.button !== 0 || click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return null;
  if ((link.target && link.target !== '_self') || link.download || link.skip) return null;
  try {
    const url = new URL(link.href);
    if (url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search || url.hash.length < 2) return null;
    return decodeURIComponent(url.hash.slice(1));
  } catch {
    return null;
  }
}

export function createScroller(env: ScrollEnv) {
  let mode: 'idle' | 'wheel' | 'glide' = 'idle';
  let pos = 0;
  let target = 0;
  let written = 0;
  let id: number | undefined;
  let last: number | undefined;
  let glide: { from: number; to: () => number; ms: number; t0: number | undefined } | undefined;

  const stop = () => {
    if (id !== undefined) env.cancel(id);
    id = undefined;
    mode = 'idle';
    glide = undefined;
  };

  const tick = (now: number) => {
    id = undefined;
    const dt = last === undefined ? FIRST_DT : Math.min(now - last, MAX_DT);
    last = now;
    const { y, max } = env.read();
    if (Math.abs(y - written) > TOLERANCE) return stop(); // another source scrolled: it wins
    let done: boolean;
    if (glide) {
      const to = clamp(glide.to(), max);
      glide.t0 ??= now;
      const p = Math.min(1, (now - glide.t0) / glide.ms);
      pos = p >= 1 ? to : glide.from + (to - glide.from) * easeInOut(p);
      done = p >= 1;
    } else {
      target = clamp(target, max);
      pos = damp(pos, target, dt);
      done = Math.abs(target - pos) < ARRIVED;
      if (done) pos = target;
    }
    env.write(pos);
    written = pos;
    if (done) return stop();
    id = env.frame(tick);
  };

  // Where the page really is, unless we are in the middle of our own movement
  const sync = () => {
    const { y } = env.read();
    if (mode === 'idle' || Math.abs(y - written) > TOLERANCE) {
      stop();
      pos = written = target = y;
    }
  };

  const run = () => {
    if (id === undefined) {
      last = undefined;
      id = env.frame(tick);
    }
  };

  return {
    // true when the wheel was taken (the caller prevents the default)
    wheel(dy: number) {
      sync();
      const next = clamp(target + dy, env.read().max);
      if (next === target && mode === 'idle') return false;
      if (mode === 'glide') {
        glide = undefined;
        target = pos;
      }
      target = clamp(target + dy, env.read().max);
      mode = 'wheel';
      run();
      return true;
    },
    glideTo(to: () => number) {
      stop();
      pos = written = target = env.read().y;
      glide = { from: pos, to, ms: glideDuration(to() - pos), t0: undefined };
      mode = 'glide';
      run();
    },
    stop,
  };
}
