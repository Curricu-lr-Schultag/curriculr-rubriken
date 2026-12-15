/**
 * localStorage-Verwaltung AUSSCHLIESSLICH für anonyme Bewertungsvorlagen (schemaVersion: 1).
 * Sitzungsdaten (Klicks, Zeiten, Notizen, A5-Puffer) werden niemals persistiert.
 */

export const STORAGE_KEY = 'curriculr-rubriken:templates';
export const CURRENT_SCHEMA_VERSION = 1;

export function createDefaultFeedbackSet(label = 'dieses Kriterium') {
  return {
    du: {
      '3': `Bei „${label}“ hast du ein besonders überzeugendes Ergebnis gezeigt.`,
      '2': `Das Kriterium „${label}“ ist dir sicher und verständlich gelungen.`,
      '1': `Achte beim nächsten Mal bei „${label}“ auf noch mehr Klarheit und Übung.`,
      '0': `Bereite den Bereich „${label}“ vor dem nächsten Vortrag noch gezielter vor.`
    },
    sie: {
      '3': `Bei „${label}“ haben Sie ein besonders überzeugendes Ergebnis gezeigt.`,
      '2': `Das Kriterium „${label}“ ist Ihnen sicher und klar gelungen.`,
      '1': `Achten Sie beim nächsten Mal bei „${label}“ auf noch mehr Präzision.`,
      '0': `Bereiten Sie den Bereich „${label}“ vor dem nächsten Vortrag gezielter vor.`
    }
  };
}

/**
 * Entfernt strikt jedes Sitzungsfeld und normalisiert eine Vorlage auf das reine Schema.
 */
export function sanitizeTemplateForPersistence(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const phases = Array.isArray(raw.phases) && raw.phases.length > 0
    ? raw.phases.map((p, idx) => ({
        id: String(p.id || (idx === 0 ? 'talk' : 'qa')),
        label: String(p.label || (idx === 0 ? 'Vortrag' : 'Fachgespräch')),
        minSec: Math.max(30, Number(p.minSec) || 300),
        maxSec: Math.max(Number(p.minSec) || 300, Number(p.maxSec) || 480)
      }))
    : [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }];

  const criteria = Array.isArray(raw.criteria)
    ? raw.criteria.map((c, idx) => {
        const label = String(c.label || `Kriterium ${idx + 1}`).trim();
        const defaults = createDefaultFeedbackSet(label);
        const du = { ...defaults.du, ...(c.feedback?.du || {}) };
        const sie = { ...defaults.sie, ...(c.feedback?.sie || {}) };
        const sanitized = {
          id: String(c.id || `crit-${idx + 1}`),
          category: String(c.category || 'Allgemein').trim(),
          label,
          weight: [1, 2, 3].includes(Number(c.weight)) ? Number(c.weight) : 1,
          isCoreContent: Boolean(c.isCoreContent),
          sharedInGroup: Boolean(c.sharedInGroup),
          feedback: {
            du: {
              '3': String(du['3']),
              '2': String(du['2']),
              '1': String(du['1']),
              '0': String(du['0'])
            },
            sie: {
              '3': String(sie['3']),
              '2': String(sie['2']),
              '1': String(sie['1']),
              '0': String(sie['0'])
            }
          }
        };
        if (c.description && String(c.description).trim()) {
          sanitized.description = String(c.description).trim();
        }
        if (c.phaseId) sanitized.phaseId = String(c.phaseId);
        if (c.domain) sanitized.domain = String(c.domain);
        if (c.extensionOnly) sanitized.extensionOnly = true;
        return sanitized;
      })
    : [];

  const template = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: String(raw.id || `custom-${Date.now()}`),
    title: String(raw.title || 'Eigene Vorlage').trim(),
    subtitle: String(raw.subtitle || '').trim(),
    level: raw.level === 'sek2' ? 'sek2' : 'sek1',
    scaleMode: Number(raw.scaleMode) === 4 ? 4 : 3,
    addressForm: raw.addressForm === 'sie' ? 'sie' : 'du',
    isPeerMode: Boolean(raw.isPeerMode),
    groupMode: Boolean(raw.groupMode),
    phases,
    criteria
  };

  if (raw.phaseWeightRatio === '1:1' || raw.phaseWeightRatio === '2:1') {
    template.phaseWeightRatio = raw.phaseWeightRatio;
  }

  return template;
}

/** Aktive Vorlage samt angepasster Gewichtung und Einstellungen als neue eigene Vorlage. */
export function buildOwnTemplate(template, criteria, settings, takenTitles, id = `custom-${Date.now()}`) {
  const base = template.title.replace(/ \(eigene Gewichtung(?: \d+)?\)$/, '');
  let title = `${base} (eigene Gewichtung)`;
  for (let n = 2; takenTitles.includes(title); n++) title = `${base} (eigene Gewichtung ${n})`;
  return sanitizeTemplateForPersistence({ ...template, ...settings, id, title, criteria });
}

export function validateTemplate(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Vorlage ist kein gültiges JSON-Objekt.'] };
  }
  if (raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    errors.push(`Nicht unterstützte schemaVersion (${String(raw.schemaVersion)}). Erwartet: ${CURRENT_SCHEMA_VERSION}.`);
  }
  if (!raw.id || typeof raw.id !== 'string') {
    errors.push('Pflichtfeld "id" fehlt.');
  }
  if (!raw.title || typeof raw.title !== 'string' || !raw.title.trim()) {
    errors.push('Pflichtfeld "title" fehlt.');
  }
  if (!['sek1', 'sek2'].includes(raw.level)) {
    errors.push('Feld "level" muss "sek1" oder "sek2" sein.');
  }
  if (![3, 4].includes(Number(raw.scaleMode))) {
    errors.push('Feld "scaleMode" muss 3 oder 4 sein.');
  }
  if (!Array.isArray(raw.phases) || raw.phases.length === 0 || raw.phases.length > 2) {
    errors.push('Feld "phases" muss 1 oder 2 Zeitphasen enthalten.');
  }
  if (!Array.isArray(raw.criteria) || raw.criteria.length === 0) {
    errors.push('Feld "criteria" muss mindestens ein Kriterium enthalten.');
  } else {
    raw.criteria.forEach((c, idx) => {
      if (!c || typeof c !== 'object') {
        errors.push(`Kriterium #${idx + 1} ist ungültig.`);
        return;
      }
      if (!c.id || !c.label) {
        errors.push(`Kriterium #${idx + 1} benötigt "id" und "label".`);
      }
      if (![1, 2, 3].includes(Number(c.weight))) {
        errors.push(`Kriterium "${c.label || idx + 1}" hat ungültige Gewichtung (erlaubt: 1–3).`);
      }
      if (!c.feedback || !c.feedback.du) {
        errors.push(`Kriterium "${c.label || idx + 1}" benötigt "feedback.du".`);
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    template: sanitizeTemplateForPersistence(raw)
  };
}

export function loadCustomTemplates(storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : null) {
  if (!storage) {
    return { templates: [], error: null };
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { templates: [], error: null };
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.templates) ? parsed.templates : Array.isArray(parsed) ? parsed : [];
    const validTemplates = [];
    for (const item of list) {
      const check = validateTemplate(item);
      if (check.valid) validTemplates.push(check.template);
    }
    return { templates: validTemplates, error: null };
  } catch (err) {
    return {
      templates: [],
      error: err?.message || 'Vorlagen konnten nicht aus dem Browserspeicher gelesen werden.'
    };
  }
}

export function saveCustomTemplates(templates, storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : null) {
  if (!storage) {
    return { ok: false, error: 'Kein localStorage verfügbar.' };
  }
  try {
    const sanitized = templates
      .map((tpl) => sanitizeTemplateForPersistence(tpl))
      .filter(Boolean);
    const payload = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      templates: sanitized
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, error: null };
  } catch (err) {
    const isQuota = err?.name === 'QuotaExceededError' || err?.code === 22;
    return {
      ok: false,
      error: isQuota
        ? 'Speicherlimit im Browser erreicht (z. B. Safari-Privatmodus oder 5-MiB-Grenze). Bitte Vorlagen per JSON-Export sichern.'
        : 'Vorlagen konnten nicht im Browser gespeichert werden (Privatmodus aktiv?).'
    };
  }
}

export function exportTemplatesJson(templates) {
  const sanitized = templates.map((t) => sanitizeTemplateForPersistence(t)).filter(Boolean);
  return JSON.stringify(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString().slice(0, 10),
      templates: sanitized
    },
    null,
    2
  );
}

function extractJsonText(rawString) {
  let text = String(rawString || '').trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  let start;
  if (firstObj >= 0 && firstArr >= 0) start = Math.min(firstObj, firstArr);
  else start = Math.max(firstObj, firstArr);

  if (start > 0) {
    text = text.slice(start);
  }
  const endChar = text.startsWith('[') ? ']' : '}';
  const lastEnd = text.lastIndexOf(endChar);
  if (lastEnd > 0) {
    text = text.slice(0, lastEnd + 1);
  }
  return text.trim();
}

export function importTemplatesJson(rawString) {
  let parsed;
  try {
    parsed = JSON.parse(extractJsonText(rawString));
  } catch {
    return {
      ok: false,
      templates: [],
      errors: ['Der eingefügte Text oder die Datei enthält keine gültige Vorlage. Bitte prüfen Sie, ob der gesamte Block vollständig kopiert wurde.']
    };
  }

  const candidateList = Array.isArray(parsed?.templates)
    ? parsed.templates
    : Array.isArray(parsed)
      ? parsed
      : [parsed];

  const validTemplates = [];
  const errors = [];

  candidateList.forEach((item, index) => {
    const res = validateTemplate(item);
    if (res.valid) {
      validTemplates.push(res.template);
    } else {
      errors.push(`Vorlage #${index + 1}: ${res.errors.join(' ')}`);
    }
  });

  if (validTemplates.length === 0) {
    return {
      ok: false,
      templates: [],
      errors: errors.length > 0 ? errors : ['Keine gültige Vorlage gefunden.']
    };
  }

  return { ok: true, templates: validTemplates, errors };
}
