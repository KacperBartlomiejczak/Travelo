import { runInThisContext } from 'node:vm';

// Jest gives each test file a copy of process.env, so `process.env.TZ = x` there changes nothing;
// the real process's env is what Node reads the device time zone from.
const realEnv = (runInThisContext('process') as NodeJS.Process).env;

/** Runs `fn` as if the device were in `timeZone`; restores the zone after `fn` (or its promise) settles. */
export function inDeviceTimeZone<T>(timeZone: string, fn: () => T): T {
  const original = realEnv.TZ;
  const restore = () => {
    if (original === undefined) delete realEnv.TZ;
    else realEnv.TZ = original;
  };
  realEnv.TZ = timeZone;
  let result: T;
  try {
    result = fn();
  } catch (error) {
    restore();
    throw error;
  }
  // Cast: TypeScript cannot narrow generic `T` through `instanceof Promise`; `finally` keeps the resolved value.
  if (result instanceof Promise) return result.finally(restore) as T;
  restore();
  return result;
}
