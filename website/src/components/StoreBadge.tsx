import type { Dict } from '../i18n/pl';

type Props = { store: 'googlePlay' | 'appStore'; url: string | null; dict: Dict };

export function StoreBadge({ store, url, dict }: Props) {
  const name = dict.stores[store];
  if (!url) {
    return (
      <span className="badge badge--soon">
        <span className="badge__name">{name}</span>
        <span className="badge__label">{dict.stores.comingSoon}</span>
      </span>
    );
  }
  return (
    <a className="badge badge--live" href={url} rel="noopener">
      <span className="badge__name">{name}</span>
    </a>
  );
}
