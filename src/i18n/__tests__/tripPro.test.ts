import en from '../locales/en.json';
import id from '../locales/id.json';
import pl from '../locales/pl.json';

// The copy of the PRO-for-one-trip sheet and of the delete warning (trip-pro step 5), as agreed with Kacper.
const COPY: Record<string, [pl: string, en: string, id: string]> = {
  'tripPro.title': ['Odblokuj PRO', 'Unlock PRO', 'Buka PRO'],
  'tripPro.intro': ['Z PRO w planie podróży:', 'With PRO in your itinerary:', 'Dengan PRO di rencana perjalanan:'],
  'tripPro.feature.towns': ['wybierzesz konkretne miejscowości', 'choose specific towns', 'pilih kota tertentu'],
  'tripPro.feature.adjust': ['dostosujesz dni, pory i miejsca', 'adjust days, times of day and places', 'sesuaikan hari, waktu, dan tempat'],
  'tripPro.feature.places': ['dodasz miejsca z „Odkryj”', 'add places from “Discover”', 'tambahkan tempat dari “Jelajahi”'],
  'tripPro.feature.replan': ['przebudujesz resztę dnia', 'rebuild the rest of today', 'susun ulang sisa hari ini'],
  'tripPro.tripTitle': ['Tylko ta podróż', 'This trip only', 'Hanya perjalanan ini'],
  'tripPro.tripBody': ['Płacisz raz. Inne podróże zostają bez PRO.', 'Pay once. Your other trips stay without PRO.', 'Bayar sekali. Perjalanan lain tetap tanpa PRO.'],
  'tripPro.buy': ['Odblokuj za {{price}}', 'Unlock for {{price}}', 'Buka seharga {{price}}'],
  'tripPro.buyLoading': ['Wczytywanie ceny', 'Loading price', 'Memuat harga'],
  'tripPro.finish': ['Dokończ odblokowanie', 'Finish unlocking', 'Selesaikan pembukaan'],
  'tripPro.allTitle': ['Wszystkie podróże', 'All trips', 'Semua perjalanan'],
  'tripPro.allBody': [
    'Subskrypcja PRO działa w każdej podróży, którą organizujesz.',
    'A PRO subscription works in every trip you organize.',
    'Langganan PRO berlaku di setiap perjalanan yang Anda selenggarakan.',
  ],
  'tripPro.subscribe': ['Zobacz subskrypcję', 'See subscription', 'Lihat langganan'],
  'tripPro.priceError': ['Nie udało się wczytać ceny.', "Couldn't load the price.", 'Tidak dapat memuat harga.'],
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
  'tripPro.error.unavailable': [
    'Zakup dla jednej podróży jest teraz niedostępny.',
    "Buying PRO for one trip isn't available right now.",
    'Pembelian PRO untuk satu perjalanan saat ini tidak tersedia.',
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
  'tripPro.successTitle': ['PRO odblokowane', 'PRO unlocked', 'PRO terbuka'],
  'tripPro.successBody': ['Funkcje PRO działają już w tej podróży.', 'PRO features now work in this trip.', 'Fitur PRO kini aktif di perjalanan ini.'],
  'tripPro.done': ['Gotowe', 'Done', 'Selesai'],
  'deleteTrip.proWarning': [
    'Przepadnie też PRO kupione dla tej podróży. Nie przeniesiesz go na inną.',
    "The PRO you bought for this trip will be lost too. You can't move it to another trip.",
    'PRO yang Anda beli untuk perjalanan ini juga akan hilang dan tidak dapat dipindahkan ke perjalanan lain.',
  ],
};

const read = (locale: object, key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], locale);

describe('trip-pro copy', () => {
  it.each(Object.entries(COPY))('%s in pl, en and id', (key, [inPl, inEn, inId]) => {
    expect(read(pl, key)).toBe(inPl);
    expect(read(en, key)).toBe(inEn);
    expect(read(id, key)).toBe(inId);
  });
});
