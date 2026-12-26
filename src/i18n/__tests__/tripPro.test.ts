import en from '../locales/en.json';
import id from '../locales/id.json';
import pl from '../locales/pl.json';

// The copy of the PRO paywall (trip-pro step 6b, D4/D5) and of the messages it shares with the purchase of PRO for one trip.
const COPY: Record<string, [pl: string, en: string, id: string]> = {
  'paywall.title': ['Travelo PRO', 'Travelo PRO', 'Travelo PRO'],
  'paywall.subtitleTrip': [
    'Dla tej podróży albo dla każdej, którą organizujesz.',
    'For this trip or for every trip you organize.',
    'Untuk perjalanan ini atau untuk setiap perjalanan yang Anda selenggarakan.',
  ],
  'paywall.subtitleAll': ['Działa w każdej podróży, którą organizujesz.', 'Works in every trip you organize.', 'Berlaku di setiap perjalanan yang Anda selenggarakan.'],
  'paywall.benefit.towns': ['Konkretne miejscowości w planie', 'Specific towns in your plan', 'Kota tertentu dalam rencana'],
  'paywall.benefit.adjust': ['Dostosowanie dnia, pory albo miejsca', 'Adjust a day, a time or a place', 'Sesuaikan hari, waktu, atau tempat'],
  'paywall.benefit.places': ['Miejsca z „Odkryj” w planie', 'Places from Discover in your plan', 'Tempat dari Jelajahi dalam rencana'],
  'paywall.benefit.replan': ['Przebudowa reszty dnia przez AI', 'AI rebuilds the rest of your day', 'AI menyusun ulang sisa hari Anda'],
  'paywall.benefit.badge': ['Odznaka PRO na Twoim profilu', 'PRO badge on your profile', 'Lencana PRO di profil Anda'],
  'paywall.benefit.badgeTrip': ['Odznaka PRO przy subskrypcji', 'PRO badge with a subscription', 'Lencana PRO dengan langganan'],
  'paywall.benefit.support': ['Wspierasz niezależną aplikację podróżniczą', 'Support an independent travel app', 'Dukung aplikasi perjalanan independen'],
  'paywall.plan.once': ['Jednorazowo', 'One-time', 'Sekali bayar'],
  'paywall.plan.onceNote': ['tylko ta podróż', 'this trip only', 'perjalanan ini saja'],
  'paywall.plan.monthly': ['Miesięcznie', 'Monthly', 'Bulanan'],
  'paywall.plan.monthlyNote': ['miesięcznie', 'per month', 'per bulan'],
  'paywall.plan.yearly': ['Rocznie', 'Yearly', 'Tahunan'],
  'paywall.plan.yearlyNote': ['{{price}} / mies.', '{{price}} / month', '{{price}} / bulan'],
  'paywall.plan.best': ['Najlepsza oferta', 'Best value', 'Penawaran terbaik'],
  'paywall.continue': ['Kontynuuj', 'Continue', 'Lanjutkan'],
  'paywall.renewsAll': ['Odnawia się automatycznie. Anuluj w każdej chwili.', 'Renews automatically. Cancel anytime.', 'Diperpanjang otomatis. Batalkan kapan saja.'],
  'paywall.renewsTrip': [
    'Jednorazowo: bez odnawiania. Subskrypcję anulujesz w każdej chwili.',
    "One-time doesn't renew. Cancel a subscription anytime.",
    'Sekali bayar tidak diperpanjang. Langganan dapat dibatalkan kapan saja.',
  ],
  'paywall.restore': ['Przywróć zakupy', 'Restore purchases', 'Pulihkan pembelian'],
  'paywall.restoreNone': ['Nie znaleźliśmy aktywnej subskrypcji.', 'We found no active subscription.', 'Kami tidak menemukan langganan aktif.'],
  'paywall.terms': ['Regulamin', 'Terms', 'Ketentuan'],
  'paywall.privacy': ['Prywatność', 'Privacy', 'Privasi'],
  'paywall.priceError': ['Nie udało się wczytać cen.', "Couldn't load the prices.", 'Tidak dapat memuat harga.'],
  'paywall.unavailable': ['Zakup PRO jest teraz niedostępny.', "Buying PRO isn't available right now.", 'Pembelian PRO saat ini tidak tersedia.'],
  // For a subscription and for restoring; the tripPro texts stay for the one-time purchase.
  'paywall.pending': [
    'Płatność czeka na zatwierdzenie. Gdy sklep ją potwierdzi, PRO włączy się samo.',
    'Your payment is waiting for approval. PRO turns on by itself once the store confirms it.',
    'Pembayaran menunggu persetujuan. PRO akan aktif dengan sendirinya setelah toko mengonfirmasinya.',
  ],
  'paywall.failed': [
    'Nie udało się dokończyć zakupu. Jeśli sklep pobrał opłatę, użyj „Przywróć zakupy”.',
    "Couldn't complete the purchase. If the store charged you, use “Restore purchases”.",
    'Pembelian tidak dapat diselesaikan. Jika toko sudah menagih Anda, gunakan “Pulihkan pembelian”.',
  ],
  // A subscription that went through but is not active on this account (the store account owns it through another Travelo account).
  'paywall.inactive': [
    'Subskrypcja nie jest aktywna na tym koncie. Jeśli masz ją w sklepie, użyj „Przywróć zakupy”.',
    "The subscription isn't active on this account. If you have it in the store, use “Restore purchases”.",
    'Langganan tidak aktif di akun ini. Jika Anda memilikinya di toko, gunakan “Pulihkan pembelian”.',
  ],
  'paywall.restoreFailed': [
    'Nie udało się przywrócić zakupów. Spróbuj ponownie za chwilę.',
    "Couldn't restore purchases. Try again in a moment.",
    'Pembelian tidak dapat dipulihkan. Coba lagi sebentar.',
  ],
  // Shared by both purchases (the one-time one and the subscription).
  'tripPro.finish': ['Dokończ odblokowanie', 'Finish unlocking', 'Selesaikan pembukaan'],
  'tripPro.pending': [
    'Płatność czeka na zatwierdzenie. Gdy sklep ją potwierdzi, naciśnij przycisk jeszcze raz, a podróż się odblokuje.',
    'Your payment is waiting for approval. Once the store confirms it, tap the button again to unlock the trip.',
    'Pembayaran menunggu persetujuan. Setelah toko mengonfirmasinya, ketuk tombol lagi untuk membuka perjalanan.',
  ],
  'tripPro.error.unrecorded': [
    'Masz opłacone PRO, które jeszcze się nie odblokowało. Spróbuj ponownie za chwilę, a użyjemy go w tej podróży.',
    "You've paid for PRO that isn't unlocked yet. Try again in a moment and we'll use it for this trip.",
    'Anda sudah membayar PRO yang belum terbuka. Coba lagi sebentar lagi dan kami akan menggunakannya untuk perjalanan ini.',
  ],
  'tripPro.error.offline': ['Połącz się z internetem, żeby odblokować PRO.', 'Connect to the internet to unlock PRO.', 'Sambungkan ke internet untuk membuka PRO.'],
  'tripPro.error.unconfirmed': [
    'Nie udało się jeszcze potwierdzić Twojego konta. Spróbuj ponownie za chwilę.',
    "We couldn't confirm your account yet. Try again in a moment.",
    'Akun Anda belum dapat dikonfirmasi. Coba lagi sebentar.',
  ],
  'tripPro.error.failed': [
    'Nie udało się dokończyć zakupu. Jeśli sklep pobrał opłatę, spróbuj ponownie za chwilę: najpierw sprawdzimy wcześniejszą płatność.',
    "Couldn't complete the purchase. If the store charged you, try again in a moment: we check for an earlier payment first.",
    'Pembelian tidak dapat diselesaikan. Jika toko sudah menagih Anda, coba lagi sebentar: kami memeriksa pembayaran sebelumnya terlebih dahulu.',
  ],
  // The welcome after PRO for one trip.
  'tripPro.successTitle': ['PRO odblokowane', 'PRO unlocked', 'PRO terbuka'],
  'tripPro.successBody': ['Funkcje PRO działają już w tej podróży.', 'PRO features now work in this trip.', 'Fitur PRO kini aktif di perjalanan ini.'],
  'tripPro.done': ['Gotowe', 'Done', 'Selesai'],
  'deleteTrip.proWarning': [
    'Przepadnie też PRO kupione dla tej podróży. Nie przeniesiesz go na inną.',
    "The PRO you bought for this trip will be lost too. You can't move it to another trip.",
    'PRO yang Anda beli untuk perjalanan ini juga akan hilang dan tidak dapat dipindahkan ke perjalanan lain.',
  ],
};

// The keys of the old sheet that nothing uses any more (the sheet is replaced by the paywall).
const REMOVED = [
  'tripPro.title',
  'tripPro.error.unavailable',
  'settings.pro.error',
  'tripPro.intro',
  'tripPro.feature',
  'tripPro.tripTitle',
  'tripPro.tripBody',
  'tripPro.buy',
  'tripPro.buyLoading',
  'tripPro.allTitle',
  'tripPro.allBody',
  'tripPro.subscribe',
  'tripPro.priceError',
];

const leaves = (node: unknown, prefix: string): string[] =>
  typeof node === 'object' && node !== null ? Object.entries(node).flatMap(([key, value]) => leaves(value, `${prefix}.${key}`)) : [prefix];

const read = (locale: object, key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], locale);

describe('trip-pro copy', () => {
  it.each(Object.entries(COPY))('%s in pl, en and id', (key, [inPl, inEn, inId]) => {
    expect(read(pl, key)).toBe(inPl);
    expect(read(en, key)).toBe(inEn);
    expect(read(id, key)).toBe(inId);
  });

  it.each(REMOVED)('%s is gone from pl, en and id (nothing uses it)', (key) => {
    for (const locale of [pl, en, id]) expect(read(locale, key)).toBeUndefined();
  });

  it('the paywall has exactly the agreed keys in every language, none more', () => {
    const agreed = Object.keys(COPY).filter((key) => key.startsWith('paywall.')).sort();
    for (const locale of [pl, en, id]) expect(leaves(read(locale, 'paywall'), 'paywall').sort()).toEqual(agreed);
  });
});
