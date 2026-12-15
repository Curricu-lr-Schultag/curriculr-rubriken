import { describe, it, expect } from 'vitest';
import { renderPrintA4, renderPrintA5Batch, renderPrintFeedUp } from '../src/ui/render-print.js';

const items = [1, 2, 3].map((n) => ({ label: `K${n}`, text: `Hinweis ${n}` }));
const feedback = {
  title: 'T', headings: { strengths: 'S', middleSteps: 'M', nextSteps: 'N' },
  strengths: items, middleSteps: items, nextSteps: items, unrated: [], scoreSummary: '1 von 2'
};

describe('render-print.js', () => {
  it('kürzt nur A5 auf zwei Hinweise je Abschnitt', () => {
    expect(renderPrintA4(feedback).match(/Hinweis 3/g)).toHaveLength(3);
    const a5 = renderPrintA5Batch([feedback]);
    expect(a5.match(/Hinweis 2/g)).toHaveLength(3);
    expect(a5).not.toContain('Hinweis 3');
    expect(a5).toMatch(/Stand: \d{2}\.\d{2}\.\d{4} · Rubriken \d+\.\d+\.\d+/);
  });

  it('nimmt im Feed-Up die Beschreibung statt des Lobsatzes als Zielbild', () => {
    const template = { title: 'T', level: 'sek1', phases: [] };
    const criteria = [
      { label: 'A', description: 'Material liegt bereit.', feedback: { du: { 2: 'Du warst gut.' } } },
      { label: 'B', feedback: { du: { 2: 'Du warst gut.' } } }
    ];
    const html = renderPrintFeedUp(template, criteria, 3);
    expect(html).toContain('Zielbild: Material liegt bereit.');
    expect(html).not.toContain('Du warst gut.');
    expect(html.match(/Zielbild:/g)).toHaveLength(1);
  });
});
