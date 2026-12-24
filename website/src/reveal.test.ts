import { describe, expect, it, vi } from 'vitest';
import { armReveal, newClock, nextTurn, rise, ENTER, type RevealEnv } from './reveal';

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
  constructor(
    public cb: (entries: unknown[]) => void,
    public options: { rootMargin?: string } = {},
  ) {
    FakeIO.last = this;
  }
  observe(el: Fake) {
    this.observed.push(el);
  }
  see(el: Fake, ratio: number, height = 10) {
    this.cb([{ target: el, isIntersecting: ratio > 0, intersectionRatio: ratio, intersectionRect: { height } }]);
  }
}

function setup(over: Partial<{ reduced: boolean; io: boolean; scrollTop: number; scrollHeight: number; width: number; height: number }> = {}, registry: Record<string, Fake[]> = {}) {
  const view = { scrollTop: over.scrollTop ?? 0, scrollHeight: over.scrollHeight ?? 4000, height: over.height ?? 800 };
  const everything = () => Object.values(registry).flat();
  const listeners = new Map<string, (e: unknown) => void>();
  const off = vi.fn();
  const reducedListeners: (() => void)[] = [];
  const size = { fn: undefined as (() => void) | undefined, off: 0 };
  const timers = { fn: undefined as (() => void) | undefined, ms: 0, cleared: 0 };
  const env: RevealEnv = {
    query: (sel) => {
      if (sel === '[data-rv="wait"]') return everything().filter((e) => e.dataset.rv === 'wait') as never;
      if (sel === '[data-rv]') return everything().filter((e) => e.dataset.rv !== undefined) as never;
      return (registry[sel] ?? []) as never;
    },
    page: () => ({ height: view.height, width: over.width ?? 1280, scrollHeight: view.scrollHeight, scrollTop: view.scrollTop }),
    reducedMotion: over.reduced ?? false,
    IntersectionObserver: over.io === false ? undefined : (FakeIO as never),
    now: () => 1000,
    observeSize: (fn) => {
      size.fn = fn;
      return () => {
        size.off += 1;
      };
    },
    setTimer: (fn, ms) => {
      timers.fn = fn;
      timers.ms = ms;
      return 1;
    },
    clearTimer: () => {
      timers.fn = undefined;
      timers.cleared += 1;
    },
    onReducedMotion: (fn) => {
      reducedListeners.push(fn);
      return off;
    },
    listen: (type, fn) => {
      listeners.set(type, fn as never);
      return off;
    },
  };
  return { env, listeners, off, reducedListeners, view, timers, size };
}

describe('nextTurn', () => {
  it('lets the first piece go at once and shrinks the gaps: 120, 90, 70, then 70 again', () => {
    const c = newClock();
    const delays = Array.from({ length: 6 }, () => nextTurn(c, 1000));
    expect(delays).toEqual([0, 120, 210, 280, 350, 420].map((d) => Math.min(d, 400)));
  });
  it('never makes anyone wait more than 400 ms', () => {
    const c = newClock();
    const delays = Array.from({ length: 12 }, () => nextTurn(c, 0));
    expect(Math.max(...delays)).toBe(400);
  });
  it('starts a new run from the clock once the old turns have passed', () => {
    const c = newClock();
    nextTurn(c, 0);
    nextTurn(c, 0);
    expect(nextTurn(c, 5000)).toBe(0);
    expect(nextTurn(c, 5000)).toBe(120);
  });
});

describe('rise', () => {
  it('keeps the travel on a desktop and caps it at 20 px on a phone', () => {
    expect([rise(16, false), rise(48, false)]).toEqual([16, 48]);
    expect([rise(16, true), rise(24, true), rise(48, true)]).toEqual([16, 20, 20]);
  });
});

describe('armReveal', () => {
  const page = () => {
    const below = new Fake(['sec-head-child']);
    const above = new Fake(['sec-head-child'], 100);
    return { below, above, registry: { '.sec-head': [below, above] } };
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
    expect(below.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 700, delay: 0, fill: 'backwards', easing: ENTER });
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
    expect(b.animate.mock.calls[0]?.[1]).toMatchObject({ delay: 120 });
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
    armReveal(setup({}, { '.sec-head': [past, next] }).env);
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

  it('holds the why list back on scroll, like the comparison table', () => {
    const list = new Fake(['why-list']);
    const { env } = setup({}, { '.why-list': [list] });
    armReveal(env);
    expect(list.dataset.rv).toBe('wait');
  });

  it('cleans up fully: disconnects, removes listeners and leaves nothing hidden', () => {
    const { below, registry } = page();
    const { env, off } = setup({}, registry);
    const cleanup = armReveal(env);
    cleanup?.();
    expect(FakeIO.last.disconnect).toHaveBeenCalled();
    expect(off).toHaveBeenCalledTimes(5);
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

  it('starts a reveal at 80% of the screen: the bottom edge of the observed area is pulled in by 20%', () => {
    armReveal(setup({}, page().registry).env);
    expect(FakeIO.last.options.rootMargin).toBe('0px 0px -20% 0px');
  });

  it('uses the entrance curve, not the old settle curve', () => {
    expect(ENTER).toBe('cubic-bezier(0.33, 1, 0.68, 1)');
  });

  it('reveals what still waits when the user reaches the bottom, even if it never crossed the 80% line', () => {
    const last = new Fake(['close'], 700, 900);
    const { env, listeners, view } = setup({}, { '.close': [last] });
    last.top = 1200;
    armReveal(env);
    view.scrollTop = 1000;
    listeners.get('scroll')?.({});
    expect(last.dataset.rv).toBe('wait');
    view.scrollTop = 3200;
    last.top = 700;
    listeners.get('scroll')?.({});
    expect(last.dataset.rv).toBe('done');
    expect(last.animate).toHaveBeenCalled();
  });

  it('reveals at the bottom when the window is resized taller and the page no longer scrolls', () => {
    const tail = new Fake(['faq__list'], 1200);
    const { env, listeners, view } = setup({}, { '.faq__list': [tail] });
    armReveal(env);
    expect(tail.dataset.rv).toBe('wait');
    view.height = 1400;
    view.scrollHeight = 1400;
    tail.top = 1200;
    listeners.get('resize')?.({});
    expect(tail.dataset.rv).toBe('done');
  });

  it('keeps waiting while the user can still scroll', () => {
    const tail = new Fake(['faq__list'], 1200);
    const { env, listeners, view } = setup({}, { '.faq__list': [tail] });
    armReveal(env);
    view.scrollTop = 500;
    listeners.get('scroll')?.({});
    expect(tail.dataset.rv).toBe('wait');
  });

  it('holds a section heading as one piece and moves it 32 px over 700 ms', () => {
    const head = new Fake(['sec-head']);
    armReveal(setup({}, { '.sec-head': [head] }).env);
    FakeIO.last.see(head, 0.5);
    expect(head.animate.mock.calls[0]?.[0]).toEqual([
      { opacity: 0, transform: 'translateY(32px)' },
      { opacity: 1, transform: 'none' },
    ]);
    expect(head.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 700 });
  });

  it('fades a feature tile in place and rises each screenshot 48 px over 800 ms, with translate so the hover transform is free', () => {
    const tile = new Fake(['bento']);
    const a = new Fake(['bento-media'], 0, 0, tile);
    const b = new Fake(['bento-media'], 0, 0, tile);
    armReveal(setup({}, { '.bento': [tile] }).env);
    FakeIO.last.see(tile, 0.5);
    expect(tile.animate.mock.calls[0]?.[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    for (const m of [a, b]) {
      expect(m.animate.mock.calls[0]?.[0]).toEqual([{ translate: '0 48px' }, { translate: '0 0' }]);
      expect(m.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 800 });
    }
  });

  it('rises a feature tile without a screenshot 32 px over 700 ms', () => {
    const tile = new Fake(['bento']);
    armReveal(setup({}, { '.bento': [tile] }).env);
    FakeIO.last.see(tile, 0.5);
    expect(tile.animate.mock.calls[0]?.[0]).toEqual([
      { opacity: 0, transform: 'translateY(32px)' },
      { opacity: 1, transform: 'none' },
    ]);
  });

  it('settles the closing picture from 1.06 together with the fade of the card, 900 ms', () => {
    const card = new Fake(['close']);
    const img = new Fake(['img'], 0, 0, card);
    img.matches = (sel: string) => sel === 'img';
    armReveal(setup({}, { '.close': [card] }).env);
    FakeIO.last.see(card, 0.5);
    expect(card.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 900 });
    expect(img.animate.mock.calls[0]?.[0]).toEqual([{ transform: 'scale(1.06)' }, { transform: 'none' }]);
    expect(img.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 900 });
  });

  it('plays the friends panel as one entrance: its chips are not held on their own', () => {
    const panel = new Fake(['friends-panel']);
    const chip = new Fake(['chip-hit'], 2000, 2100, panel);
    armReveal(setup({}, { '.friends-panel': [panel], '.friends-panel .chip-hit': [chip] }).env);
    expect(chip.dataset.rv).toBeUndefined();
    FakeIO.last.see(panel, 0.5);
    expect(panel.animate).toHaveBeenCalledTimes(1);
  });

  it('rises the content of a strip tile 16 px over 600 ms and has no avatar fan', () => {
    const tile = new Fake(['tile']);
    const inner = new Fake(['x'], 0, 0, tile);
    const av = new Fake(['av'], 0, 0, tile);
    armReveal(setup({}, { '.strip > .tile': [tile] }).env);
    FakeIO.last.see(tile, 0.5);
    expect(tile.animate.mock.calls[0]?.[1]).toMatchObject({ duration: 600 });
    expect(inner.animate.mock.calls[0]?.[0]).toEqual([{ transform: 'translateY(16px)' }, { transform: 'none' }]);
    expect(av.animate).toHaveBeenCalledTimes(1); // only as a child of the tile, with the same rise
    expect(av.animate.mock.calls[0]?.[0]).toEqual([{ transform: 'translateY(16px)' }, { transform: 'none' }]);
  });

  describe('when scrolling has been quiet for 150 ms', () => {
    const quiet = (els: Fake[], key = '.close') => {
      const ctx = setup({}, { [key]: els });
      armReveal(ctx.env);
      return ctx;
    };

    it('reveals what really sits on the screen between the 80% line and the bottom edge', () => {
      const band = new Fake(['close'], 2000, 2300);
      const { listeners, timers } = quiet([band]);
      band.top = 700;
      band.bottom = 1000; // 100 px visible of 300
      listeners.get('scroll')?.({});
      expect(band.dataset.rv).toBe('wait');
      expect(timers.ms).toBe(150);
      timers.fn?.();
      expect(band.dataset.rv).toBe('done');
      expect(band.animate).toHaveBeenCalled();
    });

    it('does nothing while the page is still moving: the timer restarts on every scroll', () => {
      const band = new Fake(['close'], 2000, 2300);
      const { listeners, timers } = quiet([band]);
      band.top = 700;
      band.bottom = 1000;
      listeners.get('scroll')?.({});
      listeners.get('scroll')?.({});
      expect(timers.cleared).toBeGreaterThanOrEqual(1);
      expect(band.dataset.rv).toBe('wait');
    });

    it('leaves a sliver under the limit waiting', () => {
      const tall = new Fake(['close'], 2000, 4000);
      const { listeners, timers } = quiet([tall]);
      tall.top = 780;
      tall.bottom = 2780; // 20 px visible of 2000
      listeners.get('scroll')?.({});
      timers.fn?.();
      expect(tall.dataset.rv).toBe('wait');
    });

    it('reveals a small element that is fully on screen (15% rule)', () => {
      const small = new Fake(['close'], 2000, 2050);
      const { listeners, timers } = quiet([small]);
      small.top = 700;
      small.bottom = 750;
      listeners.get('scroll')?.({});
      timers.fn?.();
      expect(small.dataset.rv).toBe('done');
    });

    it('does the same after a resize', () => {
      const band = new Fake(['close'], 2000, 2300);
      const { listeners, timers } = quiet([band]);
      band.top = 700;
      band.bottom = 1000;
      listeners.get('resize')?.({});
      timers.fn?.();
      expect(band.dataset.rv).toBe('done');
    });

    it('plays a stop label with its row, once', () => {
      const label = new Fake(['slotname'], 2000, 2030);
      const row = new Fake(['trow'], 2030, 2300);
      row.previousElementSibling = label;
      const { listeners, timers } = quiet([row], '.trow');
      row.top = 700;
      row.bottom = 1000;
      label.top = 670;
      label.bottom = 700;
      listeners.get('scroll')?.({});
      timers.fn?.();
      expect(label.dataset.rv).toBe('done');
      expect(label.animate).toHaveBeenCalledTimes(1);
    });

    it('a size change without any scroll starts the same quiet check; the first callback (on observe) reveals nothing', () => {
      const band = new Fake(['close'], 2000, 2300);
      const { size, timers } = quiet([band]);
      size.fn?.(); // what ResizeObserver does when it starts observing
      expect(timers.fn).toBeUndefined();
      band.top = 700;
      band.bottom = 1000; // a reflow moved it into the bottom band
      size.fn?.();
      expect(timers.ms).toBe(150);
      expect(band.dataset.rv).toBe('wait');
      timers.fn?.();
      expect(band.dataset.rv).toBe('done');
    });

    it('many size changes only restart the timer', () => {
      const band = new Fake(['close'], 2000, 2300);
      const { size, timers } = quiet([band]);
      size.fn?.();
      size.fn?.();
      size.fn?.();
      size.fn?.();
      expect(timers.cleared).toBeGreaterThanOrEqual(3);
      expect(band.animate).not.toHaveBeenCalled();
    });

    it('stops observing size in cleanup and when motion becomes reduced', () => {
      const a = setup({}, { '.close': [new Fake(['close'])] });
      armReveal(a.env)?.();
      expect(a.size.off).toBe(1);
      const b = setup({}, { '.close': [new Fake(['close'])] });
      armReveal(b.env);
      b.reducedListeners[0]?.();
      expect(b.size.off).toBe(1);
    });

    it('is cleared by cleanup, and does nothing when nothing waits', () => {
      const band = new Fake(['close'], 2000, 2300);
      const ctx = setup({}, { '.close': [band] });
      const cleanup = armReveal(ctx.env);
      ctx.listeners.get('scroll')?.({});
      const before = ctx.timers.cleared;
      cleanup?.();
      expect(ctx.timers.cleared).toBeGreaterThan(before);
      const empty = setup({}, {});
      armReveal(empty.env);
      empty.listeners.get('scroll')?.({});
      expect(() => empty.timers.fn?.()).not.toThrow();
    });
  });
});
