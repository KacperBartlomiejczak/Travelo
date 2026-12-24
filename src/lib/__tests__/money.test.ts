import { currencyMinorDigits, formatAmountInput, formatMoney, parseAmountToMinor } from '@/lib/money';

function withoutFormatToParts(run: () => void): void {
  const original = Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'formatToParts');
  Object.defineProperty(Intl.NumberFormat.prototype, 'formatToParts', {
    value: undefined,
    configurable: true,
    writable: true,
  });
  try {
    run();
  } finally {
    if (original) {
      Object.defineProperty(Intl.NumberFormat.prototype, 'formatToParts', original);
    } else {
      Reflect.deleteProperty(Intl.NumberFormat.prototype, 'formatToParts');
    }
  }
}

describe('currencyMinorDigits', () => {
  it('knows how many minor digits a currency has', () => {
    expect(currencyMinorDigits('EUR')).toBe(2);
    expect(currencyMinorDigits('JPY')).toBe(0);
  });

  // ISO 4217, not the runtime's Intl data (ICU says 0 for HUF/IDR/IQD; engines differ).
  it.each([
    ['HUF', 2],
    ['IDR', 2],
    ['COP', 2],
    ['IQD', 3],
    ['KWD', 3],
    ['ISK', 0],
    ['KRW', 0],
    ['VND', 0],
    ['CLP', 0],
  ])('uses the ISO 4217 exponent for %s (%p)', (currency, digits) => {
    expect(currencyMinorDigits(currency)).toBe(digits);
  });
});

describe('parseAmountToMinor', () => {
  it.each([
    ['3000', 'PLN', 'pl', 300000],
    ['3 000,50', 'PLN', 'pl', 300050],
    ['3 000,5', 'PLN', 'pl', 300050],
    ['12.50', 'PLN', 'pl', 1250],
    ['1,234.5', 'USD', 'en', 123450],
    ['1234', 'USD', 'en', 123400],
    ['0,99', 'EUR', 'pl', 99],
    ['1000', 'JPY', 'en', 1000],
    ['3000', 'HUF', 'pl', 300000],
    ['0', 'PLN', 'pl', 0],
    ['12,50', 'USD', 'en', 1250],
    ['12,5', 'USD', 'en', 1250],
    ['0,99', 'EUR', 'en', 99],
    ['1234,56', 'EUR', 'en', 123456],
    ['1,234', 'USD', 'en', 123400],
  ])('parses %p in %s (%s) as %p minor units', (text, currency, locale, expected) => {
    expect(parseAmountToMinor(text, currency, locale)).toBe(expected);
  });

  it.each([
    ['', 'PLN', 'pl'],
    ['abc', 'PLN', 'pl'],
    ['-5', 'PLN', 'pl'],
    ['12,345', 'PLN', 'pl'],
    ['1.5', 'JPY', 'en'],
    ['1,2,3', 'USD', 'en'],
    ['12..5', 'USD', 'en'],
    ['3.000', 'PLN', 'pl'],
    ['1,5', 'JPY', 'en'],
    ['12,', 'USD', 'en'],
    ['1.234,56', 'EUR', 'en'],
  ])('rejects %p in %s (%s)', (text, currency, locale) => {
    expect(parseAmountToMinor(text, currency, locale)).toBeNull();
  });

  it.each([
    ['12,50', 'PLN', 'pl', 1250],
    ['12.50', 'EUR', 'en', 1250],
  ])('parses %p in %s (%s) when Intl.NumberFormat.prototype.formatToParts is undefined', (text, currency, locale, expected) => {
    withoutFormatToParts(() => {
      expect(parseAmountToMinor(text, currency, locale)).toBe(expected);
    });
  });
});

describe('formatMoney', () => {
  it('puts the amount before the currency code, joined by a no-break space', () => {
    expect(formatMoney({ amountMinor: 12000, currency: 'PLN' }, 'pl')).toBe('120\u00a0PLN');
    expect(formatMoney({ amountMinor: 300000, currency: 'EUR' }, 'en')).toBe('3,000\u00a0EUR');
  });

  it('groups with dots in Indonesian and keeps the ISO code after the amount', () => {
    expect(formatMoney({ amountMinor: 150000000, currency: 'IDR' }, 'id')).toBe('1.500.000\u00a0IDR');
  });

  it('shows minor units only when there are any', () => {
    expect(formatMoney({ amountMinor: 12050, currency: 'PLN' }, 'pl')).toBe('120,50\u00a0PLN');
    expect(formatMoney({ amountMinor: 1000, currency: 'JPY' }, 'en')).toBe('1,000\u00a0JPY');
  });

  it('formats with ISO 4217 minor units', () => {
    expect(formatMoney({ amountMinor: 300000, currency: 'HUF' }, 'en')).toBe('3,000\u00a0HUF');
    expect(formatMoney({ amountMinor: 1500, currency: 'KWD' }, 'en')).toBe('1.500\u00a0KWD');
  });

  it('groups thousands with the locale separator', () => {
    expect(formatMoney({ amountMinor: 3000000, currency: 'PLN' }, 'pl')).toBe('30\u00a0000\u00a0PLN');
  });
});

describe('formatAmountInput', () => {
  it('writes minor units back as the user would type them, without grouping', () => {
    expect(formatAmountInput(300000, 'THB', 'pl')).toBe('3000');
    expect(formatAmountInput(250050, 'EUR', 'pl')).toBe('2500,50');
    expect(formatAmountInput(250050, 'EUR', 'en')).toBe('2500.50');
    expect(formatAmountInput(120000, 'JPY', 'en')).toBe('120000');
    expect(formatAmountInput(1500, 'KWD', 'pl')).toBe('1,500');
  });

  it('parses back to the same amount', () => {
    for (const [minor, currency, locale] of [[250050, 'EUR', 'pl'], [99, 'PLN', 'en'], [1500, 'KWD', 'pl']] as const) {
      expect(parseAmountToMinor(formatAmountInput(minor, currency, locale), currency, locale)).toBe(minor);
    }
  });

  it.each([
    [1250, 'PLN', 'pl', '12,50'],
    [1250, 'EUR', 'en', '12.50'],
  ])('formats %p in %s (%s) when Intl.NumberFormat.prototype.formatToParts is undefined', (amountMinor, currency, locale, expected) => {
    withoutFormatToParts(() => {
      expect(formatAmountInput(amountMinor, currency, locale)).toBe(expected);
    });
  });
});

describe('parseAmountToMinor in Indonesian', () => {
  it.each([
    ['50.000', 'IDR', 5000000],
    ['1.500.000,50', 'IDR', 150000050],
    ['1500,5', 'IDR', 150050],
    ['50000', 'IDR', 5000000],
    ['1.5', 'IDR', 150],
    ['12.50', 'IDR', 1250],
    ['1.500', 'KWD', 1500000],
    ['50.000', 'JPY', 50000],
  ])('parses %p in %s as %p minor units', (text, currency, expected) => {
    expect(parseAmountToMinor(text, currency, 'id')).toBe(expected);
  });

  it.each(['1.50,0', '1.50.000', '1,500.00'])('rejects %p', (text) => {
    expect(parseAmountToMinor(text, 'IDR', 'id')).toBeNull();
  });

  it.each([
    [150000050, 'IDR'],
    [5000000, 'IDR'],
    [50000, 'JPY'],
    [1500, 'KWD'],
    [1500500, 'KWD'],
  ])('round-trips %p %s through formatAmountInput', (amountMinor, currency) => {
    expect(parseAmountToMinor(formatAmountInput(amountMinor, currency, 'id'), currency, 'id')).toBe(amountMinor);
  });
});

describe('parseAmountToMinor in Indonesian with a leading zero', () => {
  it.each([
    ['0.500', 'KWD', 500],
    ['0.50', 'IDR', 50],
    ['50.000', 'IDR', 5000000],
    ['1.500.000,50', 'IDR', 150000050],
  ])('parses %p in %s as %p minor units', (text, currency, expected) => {
    expect(parseAmountToMinor(text, currency, 'id')).toBe(expected);
  });

  it.each(['0.500', '0.500,5'])('rejects %p in IDR', (text) => {
    expect(parseAmountToMinor(text, 'IDR', 'id')).toBeNull();
  });
});
