import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

// Vite 8's CSS minifier drops backdrop-filter when the -webkit- line follows it.
describe('app.css', () => {
  it('schreibt -webkit-backdrop-filter immer vor backdrop-filter', () => {
    const css = readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8');
    const props = css.match(/(-webkit-)?backdrop-filter(?=:)/g);
    expect(props.join(' ')).toBe('-webkit-backdrop-filter backdrop-filter '.repeat(props.length / 2).trim());
  });
});
