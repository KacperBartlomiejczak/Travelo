import { Logo } from './components/Logo';
import { useLang } from './i18n/useLang';

export function App() {
  useLang();
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <Logo />
    </main>
  );
}
