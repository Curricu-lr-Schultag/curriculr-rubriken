/**
 * Safari-sicheres Kopieren in die Zwischenablage.
 * Ruft navigator.clipboard.writeText(text) zwingend SYNCHRON als allererste Aktion auf,
 * ohne vorheriges await, und fällt bei Ablehnung auf textarea + execCommand('copy') zurück.
 */

export function fallbackCopyViaTextarea(text) {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(copied);
  } catch {
    return false;
  }
}

export function copyTextSyncStart(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    const writePromise = navigator.clipboard.writeText(text);
    return Promise.resolve(writePromise)
      .then(() => ({ ok: true, method: 'clipboard-api' }))
      .catch(() => {
        const ok = fallbackCopyViaTextarea(text);
        return { ok, method: ok ? 'exec-command' : 'failed' };
      });
  }

  const ok = fallbackCopyViaTextarea(text);
  return Promise.resolve({ ok, method: ok ? 'exec-command' : 'failed' });
}
