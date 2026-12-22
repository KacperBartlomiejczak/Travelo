import { describe, expect, it } from 'vitest';
import { fontsReady, gateEntrance, type GateEnv } from './entrance';

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(over: Partial<GateEnv> = {}) {
  let timer: (() => void) | undefined;
  const calls: string[] = [];
  const env: GateEnv = {
    reducedMotion: false,
    assets: [],
    hold: () => calls.push('hold'),
    release: () => calls.push('release'),
    setTimer: (fn, ms) => {
      timer = fn;
      calls.push(`timer:${ms}`);
      return 1;
    },
    clearTimer: () => calls.push('clear'),
    ...over,
  };
  return { env, calls, fire: () => timer?.() };
}

describe('gateEntrance', () => {
  it('holds, then releases once every asset is ready, before the cap', async () => {
    const { env, calls } = setup({ assets: [Promise.resolve(), Promise.resolve()] });
    gateEntrance(env);
    expect(calls).toEqual(['hold', 'timer:600']);
    await flush();
    expect(calls).toEqual(['hold', 'timer:600', 'clear', 'release']);
  });

  it('releases at 600 ms even when an asset is still loading, and only once', async () => {
    const { env, calls, fire } = setup({ assets: [new Promise(() => undefined)] });
    gateEntrance(env);
    await flush();
    expect(calls).not.toContain('release');
    fire();
    fire();
    expect(calls.filter((c) => c === 'release')).toHaveLength(1);
  });

  it('counts a rejected asset as ready', async () => {
    const { env, calls } = setup({ assets: [Promise.reject(new Error('404')), Promise.resolve()] });
    gateEntrance(env);
    await flush();
    expect(calls).toContain('release');
  });

  it('does not hold at all under reduced motion', () => {
    const { env, calls } = setup({ reducedMotion: true, assets: [new Promise(() => undefined)] });
    gateEntrance(env)();
    expect(calls).toEqual([]);
  });

  it('cleanup releases and cancels the timer; a late asset does nothing more', async () => {
    let resolve!: () => void;
    const { env, calls } = setup({ assets: [new Promise<void>((r) => (resolve = r))] });
    const cleanup = gateEntrance(env);
    cleanup();
    expect(calls).toEqual(['hold', 'timer:600', 'clear', 'release']);
    resolve();
    await flush();
    expect(calls.filter((c) => c === 'release')).toHaveLength(1);
  });

  it('survives a StrictMode double run: hold, release, hold again, then a normal release', async () => {
    const { env, calls } = setup({ assets: [Promise.resolve()] });
    gateEntrance(env)();
    gateEntrance(env);
    await flush();
    expect(calls.filter((c) => c === 'hold')).toHaveLength(2);
    expect(calls.filter((c) => c === 'release')).toHaveLength(2);
  });
});

describe('fontsReady', () => {
  it('asks the font set to load each face', async () => {
    const seen: string[] = [];
    const jobs = fontsReady({ load: (f) => (seen.push(f), Promise.resolve([])) }, ['a', 'b']);
    await Promise.all(jobs);
    expect(seen).toEqual(['a', 'b']);
  });
  it('counts a missing font set as ready', async () => {
    expect(fontsReady(undefined, ['a'])).toEqual([]);
  });
  it('counts a font set that throws, or rejects, as ready', async () => {
    const throwing = fontsReady({ load: () => { throw new Error('nope'); } }, ['a']);
    const rejecting = fontsReady({ load: () => Promise.reject(new Error('404')) }, ['a']);
    expect((await Promise.allSettled([...throwing, ...rejecting])).length).toBe(2);
    await expect(Promise.all(throwing)).resolves.toBeDefined();
  });
});
