/**
 * When an instant happened, by the phone's clock: the time alone if `today`, else "22 gru, 14:30" / "Dec 22, 2:30 PM",
 * with the year when it is not the current one.
 */
export function formatSavedAt(iso: string, locale: string, now = new Date()): { today: boolean; when: string } {
  const at = new Date(iso);
  const today = at.toDateString() === now.toDateString();
  const wall = Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes());
  const when = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
    ...(!today && { day: 'numeric', month: 'short' }),
    ...(at.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  }).format(wall);
  return { today, when };
}
