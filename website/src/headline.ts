export type HeadlinePart = { text: string; em: boolean };

// "group, *in one*" -> plain "group, " + emphasised "in one". Odd segments between asterisks are emphasised.
export function splitHeadline(line: string): HeadlinePart[] {
  return line
    .split('*')
    .map((text, i) => ({ text, em: i % 2 === 1 }))
    .filter((p) => p.text !== '');
}
