// Avatar initial: first code point of the trimmed name, uppercased; '?' when blank.
export const initialOf = (name: string): string => {
  const first = Array.from(name.trim())[0];
  return first ? Array.from(first.toLocaleUpperCase())[0]! : '?';
};
