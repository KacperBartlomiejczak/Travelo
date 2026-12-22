import { describe, expect, it } from 'vitest';
import { TAU, GLIDE_MAX_MS, glideDuration, anchorTarget, createScroller, damp, easeInOut, normalizeWheel, wheelDelta, type ScrollEnv } from './smoothScroll';

function fakeEnv(over: { y?: number; max?: number } = {}) {
  const s = { y: over.y ?? 0, max: over.max ?? 5000, t: 0, writes: [] as number[] };
  let cb: ((now: number) => void) | undefined;
  const env: ScrollEnv = {
    read: () => ({ y: s.y, max: s.max }),
    write: (y) => {
      s.y = y;
      s.writes.push(y);
    },
    frame: (fn) => {
      cb = fn;
      return 1;
    },
    cancel: () => {
      cb = undefined;
    },
  };
  // runs frames of 16 ms until nothing is scheduled (or the limit)
  const run = (limit = 600) => {
    let n = 0;
    while (cb && n++ < limit) {
      const fn = cb;
      cb = undefined;
      s.t += 16;
      fn(s.t);
    }
    return n;
  };
  return { s, env, run, pending: () => cb !== undefined };
}

describe('maths', () => {
  it('normalises lines and pages to pixels', () => {
    expect(normalizeWheel(100, 0, 800)).toBe(100);
    expect(normalizeWheel(3, 1, 800)).toBeGreaterThan(30);
    expect(normalizeWheel(1, 2, 800)).toBe(800);
  });
  it('damps towards the target and does not depend on the frame rate', () => {
    expect(damp(0, 100, 0)).toBe(0);
    expect(damp(0, 100, TAU)).toBeCloseTo(100 * (1 - Math.exp(-1)), 5);
    expect(damp(damp(0, 100, 8), 100, 8)).toBeCloseTo(damp(0, 100, 16), 5);
  });
  it('eases in and out', () => {
    expect([easeInOut(0), easeInOut(0.5), easeInOut(1)]).toEqual([0, 0.5, 1]);
    expect(easeInOut(0.25)).toBeLessThan(0.25);
    expect(easeInOut(0.75)).toBeGreaterThan(0.75);
  });
});

describe('glideDuration', () => {
  it('is about 700 ms for a short hop and 1200 ms from about 1500 px, and never outside that', () => {
    expect(glideDuration(0)).toBe(700);
    expect(glideDuration(300)).toBeGreaterThan(700);
    expect(glideDuration(300)).toBeLessThan(glideDuration(900));
    expect(glideDuration(1500)).toBe(1200);
    expect(glideDuration(20000)).toBe(1200);
  });
});

describe('wheelDelta', () => {
  const ev = (o: Partial<Parameters<typeof wheelDelta>[0]> = {}) => ({ deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false, defaultPrevented: false, ...o });
  const env = { pageHeight: 800, innerScrolls: () => false };
  it('returns the vertical delta in pixels', () => expect(wheelDelta(ev(), env)).toBe(100));
  it.each([
    ['ctrl (zoom)', { ctrlKey: true }],
    ['cmd (zoom)', { metaKey: true }],
    ['shift (horizontal)', { shiftKey: true }],
    ['horizontal movement', { deltaX: 120, deltaY: 10 }],
    ['an event already handled', { defaultPrevented: true }],
    ['no vertical movement', { deltaY: 0 }],
  ])('leaves %s alone', (_n, o) => expect(wheelDelta(ev(o), env)).toBeNull());
  it('leaves a wheel over an element that scrolls itself in that direction', () => {
    expect(wheelDelta(ev(), { ...env, innerScrolls: (dy) => dy > 0 })).toBeNull();
    expect(wheelDelta(ev({ deltaY: -100 }), { ...env, innerScrolls: (dy) => dy > 0 })).toBe(-100);
  });
});

describe('createScroller: wheel', () => {
  it('moves towards the sum of the deltas, arrives, and stops the loop', () => {
    const { s, env, run, pending } = fakeEnv();
    const sc = createScroller(env);
    expect(sc.wheel(100)).toBe(true);
    expect(sc.wheel(100)).toBe(true);
    expect(pending()).toBe(true);
    run();
    expect(s.y).toBe(200);
    expect(pending()).toBe(false);
    expect(s.writes.every((y, i, a) => i === 0 || y >= a[i - 1]!)).toBe(true);
    expect(s.writes.length).toBeGreaterThan(5);
  });
  it('clamps to the page', () => {
    const { s, env, run } = fakeEnv({ y: 4950, max: 5000 });
    createScroller(env).wheel(500);
    run();
    expect(s.y).toBe(5000);
  });
  it('does not take a wheel that cannot move the page (so the browser can chain or bounce)', () => {
    const top = fakeEnv({ y: 0 });
    expect(createScroller(top.env).wheel(-100)).toBe(false);
    const bottom = fakeEnv({ y: 5000 });
    expect(createScroller(bottom.env).wheel(100)).toBe(false);
    expect(top.pending() || bottom.pending()).toBe(false);
  });
  it('does not loop when idle', () => {
    const { env, pending } = fakeEnv();
    createScroller(env);
    expect(pending()).toBe(false);
  });
  it('gives way at once to any other scroll source: no fighting, no jump back', () => {
    const { s, env, run } = fakeEnv();
    const sc = createScroller(env);
    sc.wheel(1000);
    run(3);
    s.y = 3000; // a key, the scrollbar, focus or find in page
    run();
    expect(s.y).toBe(3000);
    // and the next wheel starts from where the page is now
    sc.wheel(100);
    run();
    expect(s.y).toBe(3100);
  });
  it('an outside scroll while the wheel is still damping: the next wheel continues from the new position', () => {
    const { s, env, run } = fakeEnv();
    const sc = createScroller(env);
    sc.wheel(1000);
    run(3);
    s.y = 3000; // no frame ran in between, so only the wheel itself can notice
    sc.wheel(100);
    run();
    expect(s.y).toBe(3100);
  });
  it('a long pause between frames (hidden tab) does not make one huge step', () => {
    const { s, env, run } = fakeEnv();
    createScroller(env).wheel(1000);
    run(1);
    s.t += 5000;
    run(1);
    expect(s.y).toBeLessThan(600);
  });
  it('keeps the target valid when the page gets shorter', () => {
    const { s, env, run } = fakeEnv();
    createScroller(env).wheel(1000);
    run(3);
    s.max = 400;
    run();
    expect(s.y).toBe(400);
  });
  it('stop() cancels the loop', () => {
    const { env, pending } = fakeEnv();
    const sc = createScroller(env);
    sc.wheel(100);
    sc.stop();
    expect(pending()).toBe(false);
  });
});

describe('createScroller: glide', () => {
  it('goes to the target in about 1.2 s and lands exactly on it', () => {
    const { s, env, run } = fakeEnv();
    createScroller(env).glideTo(() => 2000);
    const frames = run();
    expect(s.y).toBe(2000);
    expect(frames * 16).toBeGreaterThanOrEqual(GLIDE_MAX_MS);
    expect(frames * 16).toBeLessThan(GLIDE_MAX_MS + 100);
  });
  it('a short hop is quicker than a long one', () => {
    const short = fakeEnv();
    createScroller(short.env).glideTo(() => 100);
    const long = fakeEnv();
    createScroller(long.env).glideTo(() => 3000);
    expect(short.run()).toBeLessThan(long.run());
  });
  it('follows a target that moves while it glides, and clamps it', () => {
    const { s, env, run } = fakeEnv({ max: 1500 });
    let to = 1000;
    createScroller(env).glideTo(() => to);
    run(10);
    to = 9000;
    run();
    expect(s.y).toBe(1500);
  });
  it('a wheel during a glide takes over at once', () => {
    const { s, env, run } = fakeEnv();
    const sc = createScroller(env);
    sc.glideTo(() => 4000);
    run(20);
    const at = s.y;
    sc.wheel(100);
    run();
    expect(s.y).toBeCloseTo(at + 100, 0);
  });
  it('another scroll source during a glide takes over too', () => {
    const { s, env, run } = fakeEnv();
    createScroller(env).glideTo(() => 4000);
    run(20);
    s.y = 10;
    run();
    expect(s.y).toBe(10);
  });
});

describe('anchorTarget', () => {
  const base = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  const link = { href: 'https://x.test/#friends', target: '', download: false, skip: false };
  const here = { origin: 'https://x.test', pathname: '/', search: '' };
  it('returns the id of a same-page link', () => expect(anchorTarget(base, link, here)).toBe('friends'));
  it.each([
    ['cmd', { metaKey: true }],
    ['ctrl', { ctrlKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['middle button', { button: 1 }],
    ['handled event', { defaultPrevented: true }],
  ])('ignores %s', (_n, o) => expect(anchorTarget({ ...base, ...o }, link, here)).toBeNull());
  it.each([
    ['target=_blank', { target: '_blank' }],
    ['a download', { download: true }],
    ['the skip link', { skip: true }],
    ['another page', { href: 'https://x.test/privacy#top' }],
    ['another site', { href: 'https://y.test/#top' }],
    ['a bare hash', { href: 'https://x.test/#' }],
    ['no hash', { href: 'https://x.test/' }],
  ])('ignores %s', (_n, o) => expect(anchorTarget(base, { ...link, ...o }, here)).toBeNull());
  it('decodes the id', () => expect(anchorTarget(base, { ...link, href: 'https://x.test/#a%20b' }, here)).toBe('a b'));
});
