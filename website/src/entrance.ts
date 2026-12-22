// The page-load animation must not play on empty pictures: hold it until the assets are ready, but never longer than the cap.
// A failed asset counts as ready. Runs over a small env, so it can be tested without a browser.

export type GateEnv = {
  reducedMotion: boolean;
  assets: Promise<unknown>[];
  hold: () => void;
  release: () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
};

export const GATE_CAP = 600;

export function gateEntrance(env: GateEnv): () => void {
  if (env.reducedMotion) return () => undefined;
  let open = false;
  const finish = () => {
    if (open) return;
    open = true;
    env.clearTimer(timer);
    env.release();
  };
  env.hold();
  const timer = env.setTimer(finish, GATE_CAP);
  void Promise.allSettled(env.assets).then(finish);
  return finish;
}

// A missing or throwing font set must not break the page: it counts as ready (a rejected load is handled by the gate).
export function fontsReady(fonts: { load: (font: string) => Promise<unknown> } | undefined, list: string[]): Promise<unknown>[] {
  if (!fonts) return [];
  return list.map((f) => {
    try {
      return fonts.load(f);
    } catch {
      return Promise.resolve();
    }
  });
}
