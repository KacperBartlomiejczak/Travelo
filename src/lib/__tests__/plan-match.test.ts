import type { InterestTag } from '../../schemas/interests.ts';
import { planMatch } from '../plan-match.ts';

const people = (...interests: InterestTag[][]) => interests.map((list, i) => ({ personId: `P${i + 1}`, interests: list }));

describe('planMatch', () => {
  it('counts 3 of 4 people who like food', () => {
    const group = people(['local_cuisine'], ['cafes_desserts'], ['street_food'], ['museums']);
    expect(planMatch(['restaurant', 'food'], group)).toEqual({ group: 'food', count: 3, total: 4 });
  });

  it('gives a tie to the earlier interest group', () => {
    expect(planMatch(['beach'], people(['water_sports'], ['beaches']))).toEqual({ group: 'nature', count: 1, total: 2 });
  });

  it('picks the group with more people for a type in two groups', () => {
    expect(planMatch(['beach'], people(['beaches'], ['water_sports'], ['cycling']))).toEqual({ group: 'active', count: 2, total: 3 });
  });

  it('is undefined when nobody matches', () => {
    expect(planMatch(['museum'], people(['nightlife'], []))).toBeUndefined();
  });

  it('counts a person without interests only in the total', () => {
    expect(planMatch(['museum'], people(['museums'], []))).toEqual({ group: 'culture', count: 1, total: 2 });
  });

  it('works for a solo trip', () => {
    expect(planMatch(['museum'], people(['museums']))).toEqual({ group: 'culture', count: 1, total: 1 });
  });

  it('counts a person with two tags of one group once', () => {
    expect(planMatch(['museum'], people(['museums', 'art_galleries']))).toEqual({ group: 'culture', count: 1, total: 1 });
  });

  it('skips the generic tourist_attraction when another type is mapped', () => {
    const group = people(['landmarks'], ['photography'], ['shopping']);
    expect(planMatch(['tourist_attraction', 'castle'], group)).toEqual({ group: 'culture', count: 1, total: 3 });
  });

  it('uses tourist_attraction when nothing else is mapped', () => {
    const group = people(['photography'], ['spa_wellness']);
    expect(planMatch(['tourist_attraction', 'point_of_interest'], group)).toEqual({ group: 'relax', count: 2, total: 2 });
  });

  it('does not match a viewpoint to spa lovers', () => {
    expect(planMatch(['observation_deck'], people(['spa_wellness'], ['spa_wellness']))).toBeUndefined();
  });

  it('uses the first mapped type only', () => {
    expect(planMatch(['cafe', 'museum'], people(['museums']))).toBeUndefined();
  });

  it.each([[[]], [['point_of_interest', 'establishment']]])('is undefined for types %p', (types) => {
    expect(planMatch(types, people(['museums']))).toBeUndefined();
  });
});
