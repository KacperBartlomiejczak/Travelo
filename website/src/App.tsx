import { dicts } from './i18n';
import { useLang } from './i18n/useLang';
import { Closing } from './sections/Closing';
import { Faq } from './sections/Faq';
import { Features } from './sections/Features';
import { Footer } from './sections/Footer';
import { Header } from './sections/Header';
import { Friends } from './sections/Friends';
import { Hero } from './sections/Hero';
import { Pro } from './sections/Pro';
import { Strip } from './sections/Strip';
import { Suggestions } from './sections/Suggestions';
import { useEntrance } from './useEntrance';
import { useReveal } from './useReveal';
import { useSmoothScroll } from './useSmoothScroll';

export function App() {
  const [lang, setLang] = useLang();
  const dict = dicts[lang];
  useEntrance();
  useReveal();
  useSmoothScroll();
  return (
    <>
      <Header dict={dict} />
      <main id="main">
        <Hero lang={lang} dict={dict} />
        <Strip dict={dict} />
        <Friends dict={dict} />
        <Suggestions dict={dict} />
        <Features lang={lang} dict={dict} />
        <Pro lang={lang} dict={dict} />
        <Faq lang={lang} dict={dict} />
        <Closing dict={dict} />
      </main>
      <Footer lang={lang} setLang={setLang} dict={dict} />
    </>
  );
}
