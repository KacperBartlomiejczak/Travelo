import { dicts } from './i18n';
import { useLang } from './i18n/useLang';
import { Footer } from './sections/Footer';
import { Header } from './sections/Header';
import { Hero } from './sections/Hero';

export function App() {
  const [lang, setLang] = useLang();
  const dict = dicts[lang];
  return (
    <>
      <Header lang={lang} setLang={setLang} dict={dict} />
      <main id="main">
        <Hero dict={dict} />
      </main>
      <Footer lang={lang} dict={dict} />
    </>
  );
}
