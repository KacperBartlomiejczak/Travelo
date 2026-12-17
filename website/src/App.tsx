import { dicts } from './i18n';
import { useLang } from './i18n/useLang';
import { Footer } from './sections/Footer';
import { Header } from './sections/Header';
import { Faq } from './sections/Faq';
import { Features } from './sections/Features';
import { Hero } from './sections/Hero';
import { HowItWorks } from './sections/HowItWorks';
import { Pro } from './sections/Pro';

export function App() {
  const [lang, setLang] = useLang();
  const dict = dicts[lang];
  return (
    <>
      <Header lang={lang} setLang={setLang} dict={dict} />
      <main id="main">
        <Hero dict={dict} />
        <HowItWorks dict={dict} />
        <Features dict={dict} />
        <Pro lang={lang} dict={dict} />
        <Faq lang={lang} dict={dict} />
      </main>
      <Footer lang={lang} dict={dict} />
    </>
  );
}
