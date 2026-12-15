import { createHash } from 'node:crypto';

// The build inlines all scripts, so the policy has to allow them by hash.
export function addCsp(html) {
  const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  if (hashes.length === 0 || /<script\b[^>]*\ssrc=/.test(html)) throw new Error('CSP: kein Skript im Build gefunden');
  const policy = `default-src 'none'; script-src ${hashes.join(' ')}; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'`;
  const charset = /<meta charset="UTF-8"\s*\/?>/i;
  if (!charset.test(html)) throw new Error('CSP: <meta charset> nicht gefunden');
  return html.replace(charset, (tag) => `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
}

export const cspPlugin = () => ({
  name: 'curriculr-csp',
  enforce: 'post',
  // order 'post': run after vite-plugin-singlefile has inlined the script.
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const page = bundle['index.html'];
      page.source = addCsp(page.source);
    }
  }
});
