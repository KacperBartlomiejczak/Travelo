import { describe, expect, it, vi } from 'vitest';
import { armReveal, newClock, nextTurn, rise, type RevealEnv } from './reveal';

// No jsdom in this setup (and no new dependency), so the logic runs over small fakes of the few DOM members it touches.
class Fake {
  dataset: Record<string, string | undefined> = {};
  children: Fake[] = [];
  previousElementSibling: Fake | null = null;
  animate = vi.fn();
  constructor(
    public cls: string[] = [],
    public top = 2000,
    public bottom = top + 100,
    public parent: Fake | null = null,
  ) {
    parent?.children.push(this);
  }
  get parentElement() {
    return this.parent;
  }
  get firstElementChild(): Fake | null {
    return this.children[0] ?? null;
  }
  matches(sel: string) {
    return sel.split(',').some((s) => this.cls.includes(s.trim().replace(/^\./, '')));
  }
  closest(sel: string): Fake | null {
    for (let n: Fake | null = this; n; n = n.parent) if (n.matches(sel)) return n;
    return null;
  }
  getBoundingClientRect() {
    return { top: this.top, bottom: this.bottom };
  }
  all(): Fake[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  querySelector(sel: string) {
    return this.all().find((n) => n.matches(sel)) ?? null;
  }
  querySelectorAll(sel: string) {
    return this.all().filter((n) => n.matches(sel));
  }
}

class FakeIO {
  static last: FakeIO;
  observed: Fake[] = [];
  unobserve = vi.fn((el: Fake) => {
    this.observed = this.observed.filter((e) => e !== el);
  });
  disconnect = vi.fn();
  constructor(public cb: (entries: unknown[]) => void) {
    FakeIO.last = this;
  }
  observe(el: Fake) {
    this.observed.push(el);
  }
  see(el: Fake, ratio: number, height = 10) {
    this.cb([{ target: el, isIntersecting: ratio > 0, intersectionRatio: ratio, intersectionRect: { height } }]);
  }
}

function setup(over: Partial<{ reduced: boolean; io: boolean; scrollTop: number; scrollHeight: number; width: number }> = {}, registry: Record<string, Fake[]> = {}) {
  const everything = () => Object.values(registry).flat();
  const listeners = new Map<string, (e: unknown) => void>();
  const off = vi.fn();
  const reducedListeners: (() => void)[] = [];
  const env: RevealEnv = {
    query: (sel) => {
      if (sel === '[data-rv="wait"]') return everything().filter((e) => e.dataset.rv === 'wait') as never;
      if (sel === '[data-rv]') return everything().filter((e) => e.dataset.rv !== undefined) as never;
      return (registry[sel] ?? []) as never;
    },
    page: () => ({ height: 800, width: over.width ?? 1280, scrollHeight: over.scrollHeight ?? 4000, scrollTop: over.scrollTop ?? 0 }),
    reducedMotion: over.reduced ?? false,
    IntersectionObserver: over.io === false ? undefined : (FakeIO as never),
    now: () => 1000,
    onReducedMotion: (fn) => {
      reducedListeners.push(fn);
      return off;
    },
    listen: (type, fn) => {
      listeners.set(type, fn as never);
      return off;
    },
  };
  return { env, listeners, off, reducedListeners };
}

describe('nextTurn', () => {
  it('lets the first piece go at once and spaces the next ones by 60 ms', () => {
    const c = newClock();
    expect([nextTurn(c, 'plain', 1000), nextTurn(c, 'plain', 1000), nextTurn(c, 'plain', 1000)]).toEqual([0, 60, 120]);
  });
  it('spaces chips by 35 ms and stops of the day by 90 ms', () => {
    const chips = newClock();
    expect([nextTurn(chips, 'chip', 0), nextTurn(chips, 'chip', 0)]).toEqual([0, 35]);
    const stops = newClock();
    expect([nextTurn(stops, 'stop', 0), nextTurn(stops, 'stop', 0)]).toEqual([0, 90]);
  });
  it('never makes anyone wait more than 280 ms', () => {
    const c = newClock();
    const delays = Array.from({ length: 12 }, () => nextTurn(c, 'plain', 0));
    expect(Math.max(...delays)).toBe(280);
    expect(delays.slice(0, 5)).toEqual([0, 60, 120, 180, 240]);
  });
  it('starts a new run from the clock once the old turns have passed', () => {
    const c = newClock();
    nextTurn(c, 'plain', 0);
    nextTurn(c, 'plain', 0);
    expect(nextTurn(c, 'plain', 5000)).toBe(0);
  });
  it('makes chips wait 160 ms for their panel to land, then take turns', () => {
    const c = newClock();
    expect(nextTurn(c, 'panel', 1000)).toBe(0);
    expect([nextTurn(c, 'chip', 1000), nextTurn(c, 'chip', 1000)]).toEqual([160, 195]);
  });
});

describe('rise', () => {
  it('keeps the travel on a desktop and shortens it on a phone', () => {
    expect([rise(12, false), rise(24, false)]).toEqual([12, 24]);
    expect([rise(12, true), rise(10, true), rise(24, true)]).toEqual([8, 8, 12]);
  });
});

describe('armReveal', () => {
  const page = () => {
    const below = new Fake(['sec-head-child']);
    const above = new Fake(['sec-head-child'], 100);
    return { below, above, registry: { '.sec-head > *': [below, above] } };
  };

  it.each([
    ['there is no IntersectionObserver', { io: false }],
    ['motion is reduced', { reduced: true }],
    ['the page is already scrolled', { scrollTop: 300 }],
    ['the page does not scroll', { scrollHeight: 800 }],
  ])('holds nothing back when %s', (_n, over) => {
    const { below, registry } = page();
    const { env } = setup(over, registry);
    expect(armReveal(env)).toBeUndefined();
    expect(below.dataset.rv).toBeUndefined();
  });

  it('holds back only what is below the fold', () => {
    const { below, above, registry } = page();
    armReveal(setup({}, registry).env);
    expect(below.dataset.rv).toBe('wait');
    expect(above.dataset.rv).toBeUndefined();
    expect(FakeIO.last.observed).toEqual([below]);
  });

  it('holds the label of a day-plan stop together with its row', () => {
    const label = new Fake(['slotname']);
    const row = new Fake(['trow']);
    row.previousElementSibling = label;
    armReveal(setup({}, { '.trow': [row] }).env);
    expect(label.dataset.rv).toBe('wait');
    expect(row.dataset.rv).toBe('wait');
  });

  it('waits for 15% or 96 px, then plays once', () => {
    const { below, registry } = page();
    armReveal(setup({}, registry).env);
    FakeIO.last.see(below, 0.05, 40);
    expect(below.dataset.rv).toBe('wait');
    FakeIO.last.see(below, 0.05, 120);
    expect(below.dataset.rv).toBe('done');
    expect(below.animate).toHaveBeenCalledTimes(1);
    expect(below.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 320, delay: 0, fill: 'backwards' });
    expect(FakeIO.last.unobserve).toHaveBeenCalledWith(below);
    FakeIO.last.see(below, 1);
    expect(below.animate).toHaveBeenCalledTimes(1);
  });

  it('gives neighbours revealed together their turns', () => {
    const grid = new Fake(['bento-grid']);
    const a = new Fake(['bento'], 2000, 2100, grid);
    const b = new Fake(['bento'], 2000, 2100, grid);
    armReveal(setup({}, { '.bento': [a, b] }).env);
    FakeIO.last.cb([
      { target: a, isIntersecting: true, intersectionRatio: 0.2, intersectionRect: { height: 10 } },
      { target: b, isIntersecting: true, intersectionRatio: 0.2, intersectionRect: { height: 10 } },
    ]);
    expect(a.animate.mock.calls[0]?.[1]).toMatchObject({ delay: 0 });
    expect(b.animate.mock.calls[0]?.[1]).toMatchObject({ delay: 60 });
  });

  it('animates the label, the dot, the stop and the AI card of a day-plan stop', () => {
    const label = new Fake(['slotname']);
    const row = new Fake(['trow']);
    const rail = new Fake(['rail'], 0, 0, row);
    const dot = new Fake(['node-ai'], 0, 0, rail);
    const col = new Fake(['tcol'], 0, 0, row);
    const ai = new Fake(['ai-card'], 0, 0, col);
    row.previousElementSibling = label;
    armReveal(setup({}, { '.trow': [row] }).env);
    FakeIO.last.see(row, 0.5);
    for (const n of [label, dot, col, ai]) expect(n.animate, n.cls[0]).toHaveBeenCalledTimes(1);
    expect(row.animate).not.toHaveBeenCalled();
    expect(label.dataset.rv).toBe('done');
  });

  it('shows what was jumped past at once, without animation', () => {
    const past = new Fake(['sec-head-child']);
    const next = new Fake(['sec-head-child']);
    armReveal(setup({}, { '.sec-head > *': [past, next] }).env);
    past.top = -900;
    past.bottom = -800;
    FakeIO.last.see(next, 0.5);
    expect(past.dataset.rv).toBe('done');
    expect(past.animate).not.toHaveBeenCalled();
  });

  it('reveals a focused element and its ancestors at once, and everything before print', () => {
    const grid = new Fake(['faq__list']);
    const inner = new Fake(['x'], 0, 0, grid);
    const other = new Fake(['close']);
    const { env, listeners } = setup({}, { '.faq__list': [grid], '.close': [other] });
    armReveal(env);
    listeners.get('focusin')?.({ target: inner });
    expect(grid.dataset.rv).toBe('done');
    expect(grid.animate).not.toHaveBeenCalled();
    expect(other.dataset.rv).toBe('wait');
    listeners.get('beforeprint')?.({});
    expect(other.dataset.rv).toBe('done');
  });

  it('cleans up fully: disconnects, removes listeners and leaves nothing hidden', () => {
    const { below, registry } = page();
    const { env, off } = setup({}, registry);
    const cleanup = armReveal(env);
    cleanup?.();
    expect(FakeIO.last.disconnect).toHaveBeenCalled();
    expect(off).toHaveBeenCalledTimes(3);
    expect(below.dataset.rv).toBeUndefined();
  });

  it('reveals every neighbour of a batch and the sweep even when animate throws', () => {
    const grid = new Fake(['bento-grid']);
    const a = new Fake(['bento'], 2000, 2100, grid);
    const b = new Fake(['bento'], 2000, 2100, grid);
    const past = new Fake(['bento'], 2000, 2100, grid);
    a.animate.mockImplementation(() => {
      throw new Error('boom');
    });
    armReveal(setup({}, { '.bento': [a, b, past] }).env);
    past.top = -900;
    past.bottom = -800;
    FakeIO.last.cb([
      { target: a, isIntersecting: true, intersectionRatio: 0.2, intersectionRect: { height: 10 } },
      { target: b, isIntersecting: true, intersectionRatio: 0.2, intersectionRect: { height: 10 } },
    ]);
    expect([a, b, past].map((e) => e.dataset.rv)).toEqual(['done', 'done', 'done']);
    expect(b.animate).toHaveBeenCalledTimes(1);
  });

  it('reveals everything that waits, without animation, when motion becomes reduced later', () => {
    const { below, registry } = page();
    const { env, reducedListeners } = setup({}, registry);
    armReveal(env);
    reducedListeners[0]?.();
    expect(below.dataset.rv).toBe('done');
    expect(below.animate).not.toHaveBeenCalled();
    expect(FakeIO.last.disconnect).toHaveBeenCalled();
  });
});
