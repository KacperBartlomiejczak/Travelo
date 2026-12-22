import { describe, expect, it } from 'vitest';
import { splitHeadline } from './headline';

describe('splitHeadline', () => {
  it('returns one plain part when there is no marker', () => {
    expect(splitHeadline('Cała grupa,')).toEqual([{ text: 'Cała grupa,', em: false }]);
  });
  it('marks the text between asterisks as emphasised', () => {
    expect(splitHeadline('group, *in one*')).toEqual([
      { text: 'group, ', em: false },
      { text: 'in one', em: true },
    ]);
  });
  it('handles a marker at the start', () => {
    expect(splitHeadline('*calm* plan')).toEqual([
      { text: 'calm', em: true },
      { text: ' plan', em: false },
    ]);
  });
  it('handles a marker at the end and in the middle', () => {
    expect(splitHeadline('a *b*')).toEqual([
      { text: 'a ', em: false },
      { text: 'b', em: true },
    ]);
    expect(splitHeadline('a *b* c')).toEqual([
      { text: 'a ', em: false },
      { text: 'b', em: true },
      { text: ' c', em: false },
    ]);
  });
});
