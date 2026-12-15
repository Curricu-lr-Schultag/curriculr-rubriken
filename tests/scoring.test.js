import { describe, it, expect } from 'vitest';
import { applyWeightOverrides, calculateScore, getGradeProposal } from '../src/logic/scoring.js';

const sampleCriteria = [
  { id: 'c1', label: 'Kerninhalt', weight: 3, isCoreContent: true, phaseId: 'talk' },
  { id: 'c2', label: 'Medien', weight: 1, isCoreContent: false, phaseId: 'talk' },
  { id: 'c3', label: 'Fachgespräch', weight: 2, isCoreContent: false, phaseId: 'qa' }
];

describe('scoring.js', () => {
  it('excludes unrated criteria fairly from possiblePoints', () => {
    const res = calculateScore(sampleCriteria, { c1: 2, c2: 1 }, { scaleMode: 3 });
    expect(res.earnedPoints).toBe(2 * 3 + 1 * 1); // 7
    expect(res.possiblePoints).toBe(2 * 3 + 2 * 1); // 8
    expect(res.unratedCriteria.map((c) => c.id)).toEqual(['c3']);
    expect(res.percentage).toBe(87.5);
  });

  it('triggers coreContentWarning when a core criterion receives 0 points', () => {
    const res = calculateScore(
      sampleCriteria,
      { c1: 0, c2: 3, c3: 3 },
      { scaleMode: 4 }
    );
    expect(res.coreContentWarning.triggered).toBe(true);
    expect(res.coreContentWarning.affectedCriteria.map((c) => c.id)).toEqual(['c1']);
  });

  it('applies 2:1 phase weighting when configured', () => {
    const res = calculateScore(
      sampleCriteria,
      { c1: 3, c2: 3, c3: 0 }, // talk = 100%, qa = 0%
      { scaleMode: 4, phaseWeightRatio: '2:1' }
    );
    expect(res.percentage).toBe(66.7);
  });

  it('applies 60/40 foreign language weighting when enabled', () => {
    const langCriteria = [
      { id: 'l1', label: 'Aussprache', weight: 1, domain: 'language' },
      { id: 'k1', label: 'Inhalt', weight: 3, isCoreContent: true }
    ];
    const res = calculateScore(
      langCriteria,
      { l1: 2, k1: 0 }, // 100% Sprache, 0% Inhalt
      { scaleMode: 3, languageRatioMode: true }
    );
    expect(res.percentage).toBe(60);
  });

  it('proposes Sek I grades and Sek II points correctly', () => {
    expect(getGradeProposal(90, 'sek1').short).toBe('Note 1');
    expect(getGradeProposal(62, 'sek1').short).toBe('Note 3');
    expect(getGradeProposal(95, 'sek2').short).toBe('15 P.');
    expect(getGradeProposal(45, 'sek2').short).toBe('5 P.');
  });
});

describe('applyWeightOverrides', () => {
  it('gewichtet um, ohne die Vorlage zu verändern', () => {
    const criteria = [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }];
    const result = applyWeightOverrides(criteria, { a: 3, b: 7, fremd: 2 });
    expect(result.map((c) => c.weight)).toEqual([3, 1]);
    expect(criteria.map((c) => c.weight)).toEqual([1, 1]);
    const ratings = { a: 2, b: 0 };
    expect(calculateScore(criteria, ratings).percentage).toBe(50);
    expect(calculateScore(result, ratings).percentage).toBe(75);
  });
});
