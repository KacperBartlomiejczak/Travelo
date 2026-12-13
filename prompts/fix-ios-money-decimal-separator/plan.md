# Plan: Naprawa separatora dziesiętnego w `src/lib/money.ts` na Hermes iOS

- **Branch:** `fix/ios-money-decimal-separator`
- **Status:** zakończone
- **Zatwierdzono:** 2026-12-13 (Kacper)

## Zrozumienie problemu
Na silniku Hermes (iOS) `Intl.NumberFormat.prototype.formatToParts` jest `undefined`. Wywołanie `formatToParts` w `decimalSeparator(locale)` w `src/lib/money.ts:18` powoduje błąd `TypeError: undefined is not a function` podczas parsowania i formatowania kwot pieniężnych.

## Podejście
Zastąpienie `formatToParts` w `decimalSeparator(locale)` wywołaniem `new Intl.NumberFormat(locale).format(1.5)` i wyodrębnieniem pierwszego znaku niebędącego cyfrą (z fallbackiem `'.'`), np.:
`return /[^\d]/.exec(new Intl.NumberFormat(locale).format(1.5))?.[0] ?? '.';`

## Schematy Zod
Brak zmian w schematach Zod.

## Lista testów (test-first)
W `src/lib/__tests__/money.test.ts` dodać testy, które tymczasowo nadpisują `Intl.NumberFormat.prototype.formatToParts` na `undefined` (z przywróceniem w `finally`) i weryfikują:
- `parseAmountToMinor('12,50', 'PLN', 'pl') === 1250`
- `parseAmountToMinor('12.50', 'EUR', 'en') === 1250`
- `formatAmountInput(1250, 'PLN', 'pl') === '12,50'`
- `formatAmountInput(1250, 'EUR', 'en') === '12.50'`

## Pliki do zmiany
- `src/lib/money.ts`
- `src/lib/__tests__/money.test.ts`

## Skille
- `test-driven-development`

## Kroki
- [x] Krok 1 `[backend]`: Napisać testy regresyjne (red) dla braku `Intl.NumberFormat.prototype.formatToParts` w `src/lib/__tests__/money.test.ts`, a następnie zastąpić `formatToParts` w `decimalSeparator(locale)` w `src/lib/money.ts` i zweryfikować `npx jest src/lib/__tests__/money.test.ts`, `pnpm typecheck`, `pnpm lint`.

## Weryfikacja
- `npx jest src/lib/__tests__/money.test.ts` — PASS (1 suite, 39/39 tests)
- `npx jest --maxWorkers=2` — PASS (275 suites, 5649/5649 tests)
- `pnpm typecheck` — PASS (exit 0)
- `pnpm lint` — PASS (exit 0)
- Verifier (Step mode) na diffie — PASS

## Ryzyka
- Lokale z niestandardowymi cyframi lub prefiksami — dla obsługiwanych lokalizacji (`pl`, `en` itp.) `format(1.5)` zwraca `1,5` lub `1.5`, a fallback `'.'` zabezpiecza przypadek brzegowy.
