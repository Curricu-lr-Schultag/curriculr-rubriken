import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { addCsp } from '../scripts/csp.js';

const page = (script) => `<head><meta charset="UTF-8" />${script}</head>`;

describe('addCsp', () => {
  it('erlaubt genau das eingebettete Skript, ohne unsafe-inline für Skripte', () => {
    const code = 'const a = "$&";';
    const html = addCsp(page(`<script type="module">${code}</script>`));
    const hash = createHash('sha256').update(code).digest('base64');
    expect(html).toContain(`script-src 'sha256-${hash}';`);
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'));
    expect(html).toContain(code);
  });

  it('bricht ab, wenn kein Skript da ist', () => {
    expect(() => addCsp(page(''))).toThrow();
  });

  it('bricht ab, wenn das Skript noch nicht eingebettet ist', () => {
    expect(() => addCsp(page('<script type="module" src="./a.js"></script>'))).toThrow();
  });
});
