import { dicts } from './i18n';
import { useLang } from './i18n/useLang';
import { BudgetPlaces } from './sections/BudgetPlaces';
import { Closing } from './sections/Closing';
import { Faq } from './sections/Faq';
import { Footer } from './sections/Footer';
import { Header } from './sections/Header';
import { Friends } from './sections/Friends';
import { Hero } from './sections/Hero';
import { OnTheGo } from './sections/OnTheGo';
import { Pro } from './sections/Pro';
import { Strip } from './sections/Strip';
import { Suggestions } from './sections/Suggestions';

export function App() {
  const [lang, setLang] = useLang();
  const dict = dicts[lang];
  return (
    <>
      <Header dict={dict} />
      <main id="main">
        <Hero dict={dict} />
        <Strip dict={dict} />
        <Friends dict={dict} />
        <Suggestions dict={dict} />
        <BudgetPlaces dict={dict} />
        <OnTheGo dict={dict} />
        <Pro lang={lang} dict={dict} />
        <Faq lang={lang} dict={dict} />
        <Closing dict={dict} />
      </main>
      <Footer lang={lang} setLang={setLang} dict={dict} />
    </>
  );
}
