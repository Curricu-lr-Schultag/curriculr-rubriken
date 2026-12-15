import { describe, it, expect } from 'vitest';
import situations from '../src/presets/situations.json';
import { GROUP_TEAMWORK_CRITERION } from '../src/presets/group-criterion.js';
import { calculateScore } from '../src/logic/scoring.js';
import { buildFeedback, formatFeedbackPlainText } from '../src/logic/feedback.js';

describe('feedback.js', () => {
  it('generates 3-part Sek II feedback in Du and Sie without grades or teacher warnings', () => {
    const tpl = situations.find((s) => s.id === 'sek2-fachreferat');
    const ratings = {
      'problem-leitfrage': 3,
      'stringenz-fazit': 2,
      'inhalt-tiefe': 0, // würde Lehrer-Warnung auslösen
      'fachsprache-urteil-afb3': 1
    };
    const scoreResult = calculateScore(tpl.criteria, ratings, { scaleMode: 4 });
    expect(scoreResult.coreContentWarning.triggered).toBe(true);

    const fbDu = buildFeedback(tpl, tpl.criteria, ratings, {
      addressForm: 'du',
      notes: 'Gute Beispiele',
      durationLabel: '13:10',
      scoreResult
    });
    expect(fbDu.isSek2Structure).toBe(true);
    expect(fbDu.headings.strengths).toBe('Besondere Stärken (überzeugend)');
    expect(fbDu.headings.middleSteps).toBe('Solide Basis (sicher erfüllt)');
    expect(fbDu.headings.nextSteps).toBe('Deine nächsten Entwicklungsschritte & Vertiefung');
    expect(fbDu.strengths.map((i) => i.id)).toEqual(['problem-leitfrage']);
    expect(fbDu.middleSteps.map((i) => i.id)).toEqual(['stringenz-fazit']);
    expect(fbDu.nextSteps.map((i) => i.id)).toEqual(['inhalt-tiefe', 'fachsprache-urteil-afb3']);
    expect(fbDu.nextSteps[0].priorityTag).toBe('Grundlage sichern');
    expect(fbDu.nextSteps[1].priorityTag).toBe('Gezielt vertiefen');
    expect(fbDu.categoryOverview.length).toBe(2);
    expect(fbDu.reflectionPrompt).toContain('Präsentation');
    expect(fbDu.unrated.length).toBe(tpl.criteria.length - 4);

    const fbSie = buildFeedback(tpl, tpl.criteria, ratings, {
      addressForm: 'sie',
      durationLabel: '13:10',
      scoreResult
    });
    expect(fbSie.headings.nextSteps).toBe('Ihre nächsten Entwicklungsschritte & Vertiefung');
    const text = formatFeedbackPlainText(fbSie);
    expect(text).toContain('Kompetenzbereiche:');
    expect(text).toContain('Solide Basis (sicher erfüllt)');
    expect(text).toContain('Ihre nächsten Entwicklungsschritte & Vertiefung');
    expect(text).not.toContain('Notenpunkte');
    expect(text).not.toContain('Warnhinweis');
  });

  it('caps peer feedback to at most 2 stars and 1 wish without middle block', () => {
    const peer = situations.find((s) => s.id === 'peer-zwei-sterne');
    const ratings = {
      'peer-einstieg': 2,
      'peer-erklaerung': 2,
      'peer-frei-blick': 2,
      'peer-stimme': 1,
      'peer-medien': 0
    };
    const scoreResult = calculateScore(peer.criteria, ratings, { scaleMode: 3 });
    const fb = buildFeedback(peer, peer.criteria, ratings, { addressForm: 'du', scoreResult });
    expect(fb.strengths.length).toBe(2);
    expect(fb.middleSteps.length).toBe(0);
    expect(fb.nextSteps.length).toBe(1);
    expect(fb.nextSteps[0].id).toBe('peer-medien');
    expect(fb.reflectionPrompt).toBe('');
  });

  it('generates 3-part Sek I feedback and caps only 0-point Schwerpunkte in focus mode', () => {
    const sek1 = situations.find((s) => s.id === 'sek1-kurzreferat');
    const ratings = {
      'vorbereitung-start': 2,
      'einstieg-gliederung': 1,
      'sachliche-richtigkeit': 0, // Kernkriterium
      'verstaendlichkeit-begriffe': 0,
      'freies-sprechen': 0,
      'stimme-koerpersprache': 1
    };
    const scoreResult = calculateScore(sek1.criteria, ratings, { scaleMode: 3 });
    const focused = buildFeedback(sek1, sek1.criteria, ratings, {
      addressForm: 'du',
      scoreResult,
      focusNextSteps: true
    });
    expect(focused.isSek2Structure).toBe(false);
    expect(focused.strengths.map((i) => i.id)).toEqual(['vorbereitung-start']);
    expect(focused.middleSteps.map((i) => i.id)).toEqual(['einstieg-gliederung', 'stimme-koerpersprache']);
    expect(focused.nextSteps.length).toBe(2);
    expect(focused.nextSteps[0].id).toBe('sachliche-richtigkeit');
    expect(focused.omittedNextStepsCount).toBe(1);
    expect(focused.reflectionPrompt).toContain('Referat');

    const full = buildFeedback(sek1, sek1.criteria, ratings, {
      addressForm: 'du',
      scoreResult,
      focusNextSteps: false
    });
    expect(full.nextSteps.length).toBe(3);
    expect(full.omittedNextStepsCount).toBe(0);
  });

  it('provides a complete shared group teamwork criterion', () => {
    expect(GROUP_TEAMWORK_CRITERION.sharedInGroup).toBe(true);
    expect(GROUP_TEAMWORK_CRITERION.feedback.du['3']).toBeTruthy();
    expect(GROUP_TEAMWORK_CRITERION.feedback.sie['0']).toBeTruthy();
  });

  it('includes optional topic, subject, and classGroup in feedback and plaintext when set', () => {
    const tpl = situations.find((s) => s.id === 'sek1-kurzreferat');
    const ratings = { 'einstieg-gliederung': 2 };
    const scoreResult = calculateScore(tpl.criteria, ratings, { scaleMode: 3 });

    const withMeta = buildFeedback(tpl, tpl.criteria, ratings, {
      addressForm: 'du',
      topic: 'Ökosystem Wald',
      subject: 'Biologie',
      classGroup: '8b',
      scoreResult
    });
    const textWithMeta = formatFeedbackPlainText(withMeta);
    expect(textWithMeta).toContain('Fach / Klasse: Biologie · 8b');
    expect(textWithMeta).toContain('Thema: Ökosystem Wald');

    const withoutMeta = buildFeedback(tpl, tpl.criteria, ratings, {
      addressForm: 'du',
      scoreResult
    });
    const textWithoutMeta = formatFeedbackPlainText(withoutMeta);
    expect(textWithoutMeta).not.toContain('Fach / Klasse:');
    expect(textWithoutMeta).not.toContain('Thema:');
  });
});
