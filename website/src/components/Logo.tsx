import logoIcon from '../assets/logo-icon.svg';

export function Logo() {
  return (
    <span className="logo">
      <img className="logo__icon" src={logoIcon} alt="" width={28} height={28} />
      <span className="logo__name">Travelo</span>
    </span>
  );
}
