/**
 * URL-Hash-Teilen für anonyme Bewertungsvorlagen (#v1=...).
 * Nutzt native CompressionStream / DecompressionStream ('deflate-raw') ohne Server.
 */

import { sanitizeTemplateForPersistence, validateTemplate } from './storage.js';

const HASH_PREFIX = '#v1=';

function uint8ToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8(base64url) {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((base64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(bytes) {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('CompressionStream wird von diesem Browser nicht unterstützt.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function decompressDeflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream wird von diesem Browser nicht unterstützt.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

export async function encodeTemplateToHash(template) {
  const sanitized = sanitizeTemplateForPersistence(template);
  if (!sanitized) {
    throw new Error('Ungültige Vorlage zum Teilen.');
  }
  const json = JSON.stringify(sanitized);
  const bytes = new TextEncoder().encode(json);
  const compressed = await compressDeflateRaw(bytes);
  return `${HASH_PREFIX}${uint8ToBase64Url(compressed)}`;
}

export async function decodeTemplateFromHash(hash) {
  if (!hash || typeof hash !== 'string' || !hash.startsWith(HASH_PREFIX)) {
    return { ok: false, error: 'Kein gültiger Vorlagen-Link (#v1=...).' };
  }
  const token = hash.slice(HASH_PREFIX.length).trim();
  if (!token) {
    return { ok: false, error: 'Der geteilte Vorlagen-Link ist leer.' };
  }
  try {
    const compressed = base64UrlToUint8(token);
    const decompressed = await decompressDeflateRaw(compressed);
    const json = new TextDecoder().decode(decompressed);
    const parsed = JSON.parse(json);
    const check = validateTemplate(parsed);
    if (!check.valid) {
      return { ok: false, error: check.errors.join(' ') };
    }
    return { ok: true, template: check.template };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Vorlagen-Link konnte nicht dekomprimiert werden.'
    };
  }
}
