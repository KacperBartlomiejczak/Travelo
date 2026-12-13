import { version } from 'zod/package.json';

// GHSA-mrhx-c7xc-m3w5: zod < 4.6.6 allows memory exhaustion on very large arrays.
it('uses a zod version with the GHSA-mrhx-c7xc-m3w5 fix (>= 4.6.6)', () => {
  const [major, minor, patch] = version.split('.').map(Number);
  expect(major).toBe(4);
  expect(minor * 1000 + patch).toBeGreaterThanOrEqual(6006);
});
