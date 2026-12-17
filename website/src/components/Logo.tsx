import logoIcon from '../assets/logo-icon.svg';

export function Logo() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
      <img
        src={logoIcon}
        alt=""
        width={32}
        height={32}
        style={{ borderRadius: 'var(--radius-sm)' }}
      />
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 800,
          fontSize: '1.25rem',
          color: 'var(--color-text)',
        }}
      >
        Travelo
      </span>
    </span>
  );
}
