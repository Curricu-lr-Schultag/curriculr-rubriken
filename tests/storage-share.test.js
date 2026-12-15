import { describe, it, expect } from 'vitest';
import situations from '../src/presets/situations.json';
import addons from '../src/presets/addons.json';
import { GROUP_TEAMWORK_CRITERION } from '../src/presets/group-criterion.js';
import {
  sanitizeTemplateForPersistence,
  validateTemplate,
  loadCustomTemplates,
  saveCustomTemplates,
  exportTemplatesJson,
  importTemplatesJson,
  buildOwnTemplate
} from '../src/logic/storage.js';
import { encodeTemplateToHash, decodeTemplateFromHash } from '../src/logic/share.js';

describe('storage, share, and presets', () => {
  it('provides all 6 situation presets and 5 addons with valid schema', () => {
    expect(situations).toHaveLength(6);
    expect(addons).toHaveLength(5);

    for (const tpl of situations) {
      const check = validateTemplate(tpl);
      expect(check.valid, `${tpl.id}: ${check.errors.join('; ')}`).toBe(true);
      for (const c of tpl.criteria) {
        expect(typeof c.description === 'string' && c.description.trim().length > 10, `${tpl.id}/${c.id} description`).toBe(true);
      }
    }

    const kurz = situations.find((s) => s.id === 'sek1-kurzreferat');
    expect(kurz.criteria.some((c) => c.extensionOnly)).toBe(true);

    for (const addon of addons) {
      expect(addon.criteria.length).toBeGreaterThanOrEqual(3);
      for (const c of addon.criteria) {
        expect(c.description.trim().length > 10).toBe(true);
        expect(c.feedback.du['3']).toBeTruthy();
        expect(c.feedback.sie['0']).toBeTruthy();
      }
    }

    expect(GROUP_TEAMWORK_CRITERION.description.trim().length > 10).toBe(true);
  });

  it('strips session-only fields and handles QuotaExceededError safely', () => {
    const dirty = {
      ...situations[0],
      ratings: { 'autor-figuren': 2 },
      notes: 'Schülername Geheim',
      a5Buffer: [1, 2]
    };
    const clean = sanitizeTemplateForPersistence(dirty);
    expect(clean.ratings).toBeUndefined();
    expect(clean.notes).toBeUndefined();
    expect(clean.a5Buffer).toBeUndefined();

    const failingStorage = {
      setItem() {
        const err = new Error('Quota');
        err.name = 'QuotaExceededError';
        throw err;
      },
      getItem() {
        return null;
      }
    };
    const saveRes = saveCustomTemplates([clean], failingStorage);
    expect(saveRes.ok).toBe(false);
    expect(saveRes.error).toContain('Speicherlimit');

    const mem = {};
    const mockStorage = {
      setItem(k, v) { mem[k] = v; },
      getItem(k) { return mem[k] ?? null; }
    };
    expect(saveCustomTemplates([clean], mockStorage).ok).toBe(true);
    expect(loadCustomTemplates(mockStorage).templates).toHaveLength(1);
  });

  it('exports/imports JSON and roundtrips templates through URL hash compression', async () => {
    const json = exportTemplatesJson([situations[3]]);
    const imported = importTemplatesJson(json);
    expect(imported.ok).toBe(true);
    expect(imported.templates[0].id).toBe(situations[3].id);

    const hash = await encodeTemplateToHash(situations[3]);
    expect(hash.startsWith('#v1=')).toBe(true);

    const decoded = await decodeTemplateFromHash(hash);
    expect(decoded.ok).toBe(true);
    expect(decoded.template.id).toBe(situations[3].id);
    expect(decoded.template.criteria.length).toBe(situations[3].criteria.length);

    // Prüfe Import aus einer typischen KI-Antwort mit Markdown-Codeblock und Begleittext
    const aiResponse = `Gerne! Hier ist deine Vorlage für Biologie:\n\`\`\`json\n${JSON.stringify(situations[0])}\n\`\`\`\nViel Erfolg im Unterricht!`;
    const aiImported = importTemplatesJson(aiResponse);
    expect(aiImported.ok).toBe(true);
    expect(aiImported.templates[0].criteria[0].description).toBeTruthy();
  });
});

describe('buildOwnTemplate', () => {
  it('speichert Gewichtung und Einstellungen als neue, gültige Vorlage', () => {
    const source = situations[1];
    const criteria = [...source.criteria.map((c, i) => (i === 0 ? { ...c, weight: 3 } : c)), GROUP_TEAMWORK_CRITERION];
    const first = buildOwnTemplate(source, criteria, { scaleMode: 4, groupMode: true }, [], 'custom-1');
    expect(validateTemplate(first).valid).toBe(true);
    expect(first.criteria[0].weight).toBe(3);
    expect(first.criteria).toHaveLength(source.criteria.length + 1);
    expect([first.id, first.scaleMode, first.groupMode]).toEqual(['custom-1', 4, true]);
    expect(first.title).toBe(`${source.title} (eigene Gewichtung)`);
    expect(source.criteria[0].weight).toBe(1);

    const second = buildOwnTemplate(first, first.criteria, {}, [first.title], 'custom-2');
    expect(second.title).toBe(`${source.title} (eigene Gewichtung 2)`);
  });
});
