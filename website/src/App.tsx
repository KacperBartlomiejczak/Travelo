import { dicts, type Lang } from './i18n';
import { Closing } from './sections/Closing';
import { Faq } from './sections/Faq';
import { Features } from './sections/Features';
import { Footer } from './sections/Footer';
import { Header } from './sections/Header';
import { Friends } from './sections/Friends';
import { Hero } from './sections/Hero';
import { Pro } from './sections/Pro';
import { Why } from './sections/Why';
import { Strip } from './sections/Strip';
import { Suggestions } from './sections/Suggestions';
import { useReveal } from './useReveal';
import { useSmoothScroll } from './useSmoothScroll';

export function App({ lang }: { lang: Lang }) {
  const dict = dicts[lang];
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
        <Why dict={dict} />
        <Pro lang={lang} dict={dict} />
        <Faq lang={lang} dict={dict} />
        <Closing dict={dict} />
      </main>
      <Footer lang={lang} dict={dict} />
    </>
  );
}
