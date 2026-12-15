import { icon } from './icons.js';
import { escapeHtml } from './escape.js';

export const KI_PROMPT_TEMPLATE = `Erstelle eine anonyme Bewertungsvorlage für Schülervorträge im JSON-Format für „Curricu:lr Rubriken“.
Fach, Jahrgang, Thema, Kursniveau: [HIER ERGÄNZEN: z. B. Biologie, Klasse 8, Ökosystem Wald, G-Kurs / E-Kurs]
Richte dich nach dem Kernlehrplan NRW (Gesamtschule) und gib ausschließlich gültiges JSON ohne weiteren Text zurück.

Verwende exakt diese Struktur:
{
  "schemaVersion": 1,
  "id": "ki-vorlage-thema",
  "title": "Titel der Vorlage",
  "subtitle": "Sek I (oder Sek II) · Fach · Klasse · Zielzeit",
  "level": "sek1",
  "scaleMode": 3,
  "addressForm": "du",
  "phases": [{ "id": "talk", "label": "Vortrag", "minSec": 300, "maxSec": 480 }],
  "criteria": [
    {
      "id": "kriterium-1",
      "category": "Bereich (z. B. Fachlicher Inhalt)",
      "label": "Kurzer Kriteriumstitel",
      "description": "1 knapper Beobachtungssatz nach KLP NRW: Woran zeigt sich die Leistung live?",
      "weight": 2,
      "isCoreContent": true,
      "sharedInGroup": false,
      "extensionOnly": false,
      "feedback": {
        "du": {
          "3": "Sehr starkes Lob (bei 4-stufiger Skala)",
          "2": "Gelungen-Feedback (bei 3-stufiger Skala & sicher bei 4-stufig)",
          "1": "Konkreter nächster Schritt (teilweise)",
          "0": "Konkreter Basistipp (noch nicht)"
        },
        "sie": {
          "3": "Sehr starkes Lob in Sie-Form",
          "2": "Gelungen-Feedback in Sie-Form",
          "1": "Konkreter nächster Schritt in Sie-Form",
          "0": "Konkreter Basistipp in Sie-Form"
        }
      }
    }
  ]
}
Erzeuge 8–10 passende Kriterien (inkl. Zeitmanagement). Für Sek II setze "level": "sek2" und "scaleMode": 4.`;

export function renderEditorView(state) {
  const {
    builtInPresets,
    customTemplates,
    editorDraft,
    shareLinkOutput,
    storageWarning,
    kiPasteText
  } = state;

  const isEditingCustom = Boolean(editorDraft);
  const allTemplates = [...builtInPresets, ...customTemplates];

  const listHtml = allTemplates.map((tpl) => {
    const isBuiltIn = builtInPresets.some((p) => p.id === tpl.id);
    const isCurrent = tpl.id === state.activeTemplate.id;
    return `
      <div class="cl-card" style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:var(--cl-space-3);">
        <div>
          <div style="font-weight:600;">${escapeHtml(tpl.title)} ${isCurrent ? '<span class="cl-chip">Aktiv</span>' : ''}</div>
          <div class="cl-field__hint">${escapeHtml(tpl.subtitle || `${tpl.level.toUpperCase()} · ${tpl.scaleMode}-stufig · ${tpl.criteria.length} Kriterien`)}${isBuiltIn ? ' · Eingebaut' : ' · Eigene Vorlage'}</div>
        </div>
        <div class="toolbar-actions">
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="use-template" data-template-id="${escapeHtml(tpl.id)}">Verwenden</button>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="duplicate-template" data-template-id="${escapeHtml(tpl.id)}">Duplizieren &amp; anpassen</button>
          ${!isBuiltIn ? `
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="edit-custom-template" data-template-id="${escapeHtml(tpl.id)}">Bearbeiten</button>
            <button type="button" class="cl-button cl-button--danger btn-touch" data-action="delete-custom-template" data-template-id="${escapeHtml(tpl.id)}" aria-label="Vorlage löschen">${icon('trash', 18)}</button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  const editorFormHtml = isEditingCustom ? renderDraftEditor(editorDraft) : '';

  return `
    <div class="view-header">
      <div>
        <h1 class="view-title">Vorlagen &amp; Editor</h1>
        <p class="view-subtitle">Kriterienkataloge anpassen, sichern und anonym teilen</p>
      </div>
    </div>

    <section class="cl-card setup-card">
      <div class="toolbar-row">
        <div>
          <h2 style="margin:0; font:var(--cl-text-heading);">Vorlagen-Bibliothek, Backup &amp; Teilen</h2>
          <p class="cl-field__hint" style="margin:var(--cl-space-1) 0 0;">Eigene Vorlagen werden ausschließlich als anonyme Schablonen im lokalen Browserspeicher (<code>localStorage</code>) abgelegt – ohne Schülerdaten.</p>
        </div>
        <div class="toolbar-actions">
          <button type="button" class="cl-button ${isEditingCustom ? 'cl-button--secondary' : ''} btn-touch" data-action="create-new-template">
            ${icon('plus', 18)}
            <span>Neue leere Vorlage</span>
          </button>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="export-json">
            ${icon('download', 18)}
            <span>Vorlagen sichern (.json)</span>
          </button>
          <label class="cl-button cl-button--secondary btn-touch" style="cursor:pointer;">
            ${icon('upload', 18)}
            <span>Vorlagen-Datei laden (.json)</span>
            <input type="file" accept=".json,application/json" data-action="import-json" style="display:none;" />
          </label>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="share-active-template">
            ${icon('share2', 18)}
            <span>Aktive Vorlage als Link teilen</span>
          </button>
        </div>
      </div>

      ${storageWarning ? `
        <div class="cl-toast cl-toast--warning" role="alert">
          ${icon('alertTriangle', 18)}
          <span>${escapeHtml(storageWarning)}</span>
        </div>
      ` : ''}

      ${shareLinkOutput ? `
        <div class="share-box">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:var(--cl-space-2); flex-wrap:wrap;">
            <strong>Komprimierter Vorlagen-Link (#v1=..., ${shareLinkOutput.length} Zeichen)</strong>
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="copy-share-link">
              ${icon('copy', 18)}
              <span>Link kopieren</span>
            </button>
          </div>
          <p class="share-box__url">${escapeHtml(shareLinkOutput)}</p>
          <span class="cl-field__hint">Enthält nur die anonyme Kriterienvorlage, keinerlei Sitzungsdaten.</span>
        </div>
      ` : ''}

      <div class="notice-box" role="note">
        ${icon('shieldCheck', 20)}
        <div>
          <strong>Datenschutz &amp; Praxis-Tipp (iPadOS Safari):</strong>
          Es werden zu keinem Zeitpunkt Schülerdaten gespeichert. Wegen Apples 7-Tage-Regel löscht Safari den lokalen Browser-Speicher nach 7 Tagen ohne Besuch. Füge diese Seite auf dem iPad bei HTTPS-Hosting am besten über <em>Teilen → Zum Home-Bildschirm</em> hinzu oder sichere eigene Vorlagen regelmäßig über <em>Vorlagen sichern (.json)</em>.
        </div>
      </div>
    </section>

    <section class="cl-card setup-card" aria-label="Vorlage mit KI erstellen">
      <div class="toolbar-row">
        <div>
          <h2 style="margin:0; font:var(--cl-text-heading); display:flex; align-items:center; gap:var(--cl-space-2);">
            ${icon('sparkles', 20)}
            <span>Eigene Vorlage einfach mit KI erstellen (z. B. ChatGPT, fobizz KI)</span>
          </h2>
          <p class="cl-field__hint" style="margin:var(--cl-space-1) 0 0;">
            <strong>Was ist eine <code>.json</code>-Vorlagendatei?</strong> Das ist einfach eine kleine Textdatei, die nur deine Kriterien und Rückmeldesätze enthält (keinerlei Schülerdaten). Du musst sie nicht selbst schreiben – lass sie dir in zwei Schritten von einer KI erzeugen:
          </p>
        </div>
      </div>

      <div class="ki-assistant-grid">
        <div class="ki-step-box">
          <div class="ki-step-head">
            <strong>1. Beispiel-Prompt kopieren</strong>
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="copy-ki-prompt">
              ${icon('copy', 18)}
              <span>Prompt kopieren</span>
            </button>
          </div>
          <pre class="ki-prompt-pre">${escapeHtml(KI_PROMPT_TEMPLATE)}</pre>
        </div>

        <div class="ki-step-box">
          <div class="ki-step-head">
            <label for="ki-paste-input"><strong>2. KI-Antwort einfügen</strong> (kein Dateiupload nötig)</label>
          </div>
          <div class="cl-field">
            <textarea
              id="ki-paste-input"
              class="cl-textarea"
              style="min-height:170px;"
              data-action="ki-paste-input"
              placeholder="Füge hier die komplette Antwort der KI ein (auch mit Begleittext oder Code-Rahmen) …"
            >${escapeHtml(kiPasteText || '')}</textarea>
          </div>
          <div class="toolbar-actions" style="justify-content:flex-end;">
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="import-ki-paste">
              ${icon('sparkles', 18)}
              <span>Vorlage aus KI-Antwort übernehmen</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    ${editorFormHtml}

    <section class="category-section">
      <h2 class="category-heading">Alle verfügbaren Vorlagen</h2>
      <div class="criteria-list">${listHtml}</div>
    </section>
  `;
}

function renderDraftEditor(draft) {
  const phase1 = draft.phases[0] || { id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 };
  const phase2 = draft.phases[1] || null;

  const criteriaHtml = draft.criteria.map((c, idx) => `
    <div class="editor-criterion">
      <div class="editor-criterion__head">
        <strong>Kriterium ${idx + 1}</strong>
        <div class="toolbar-actions">
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="move-criterion" data-index="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Kriterium nach oben">${icon('arrowUp', 16)} Hoch</button>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="move-criterion" data-index="${idx}" data-dir="1" ${idx === draft.criteria.length - 1 ? 'disabled' : ''} aria-label="Kriterium nach unten">${icon('arrowDown', 16)} Runter</button>
          <button type="button" class="cl-button cl-button--danger btn-touch" data-action="remove-criterion" data-index="${idx}" ${draft.criteria.length <= 1 ? 'disabled' : ''} aria-label="Kriterium löschen">${icon('trash', 16)}</button>
        </div>
      </div>

      <div class="editor-grid">
        <div class="cl-field">
          <label for="ec-${idx}-category">Kategorie</label>
          <input class="cl-input" id="ec-${idx}-category" type="text" data-editor-crit="${idx}" data-field="category" value="${escapeHtml(c.category)}" />
        </div>
        <div class="cl-field">
          <label for="ec-${idx}-label">Kriteriumstitel</label>
          <input class="cl-input" id="ec-${idx}-label" type="text" data-editor-crit="${idx}" data-field="label" value="${escapeHtml(c.label)}" />
        </div>
        <div class="cl-field">
          <label for="ec-${idx}-weight">Gewichtung</label>
          <select class="cl-select" id="ec-${idx}-weight" data-editor-crit="${idx}" data-field="weight">
            <option value="1" ${Number(c.weight) === 1 ? 'selected' : ''}>1× (Standard)</option>
            <option value="2" ${Number(c.weight) === 2 ? 'selected' : ''}>2× (Doppelt)</option>
            <option value="3" ${Number(c.weight) === 3 ? 'selected' : ''}>3× (Dreifach)</option>
          </select>
        </div>
      </div>

      <div class="cl-field">
        <label for="ec-${idx}-description">Kurze Erklärung / Beobachtungshinweis (unter dem Titel sichtbar)</label>
        <input class="cl-input" id="ec-${idx}-description" type="text" data-editor-crit="${idx}" data-field="description" value="${escapeHtml(c.description || '')}" placeholder="z. B. Woran zeigt sich dieses Kriterium live im Vortrag?" />
      </div>

      <div class="toolbar-actions">
        <label class="checkbox-pill">
          <input type="checkbox" data-editor-crit="${idx}" data-field="isCoreContent" ${c.isCoreContent ? 'checked' : ''} />
          <span>Fachliches Kernkriterium (Warnhinweis bei 0 P.)</span>
        </label>
        <label class="checkbox-pill">
          <input type="checkbox" data-editor-crit="${idx}" data-field="sharedInGroup" ${c.sharedInGroup ? 'checked' : ''} />
          <span>Im Gruppenmodus gemeinsam für alle</span>
        </label>
      </div>

      <div class="editor-feedback-grid">
        ${draft.scaleMode === 4 ? `
          <div class="cl-field">
            <label for="efb-${idx}-du-3">Feedback Stufe 3 (überzeugend · Du)</label>
            <input class="cl-input" id="efb-${idx}-du-3" type="text" data-editor-fb="${idx}" data-form="du" data-level="3" value="${escapeHtml(c.feedback?.du?.['3'] || '')}" />
          </div>
          <div class="cl-field">
            <label for="efb-${idx}-sie-3">Feedback Stufe 3 (überzeugend · Sie)</label>
            <input class="cl-input" id="efb-${idx}-sie-3" type="text" data-editor-fb="${idx}" data-form="sie" data-level="3" value="${escapeHtml(c.feedback?.sie?.['3'] || '')}" />
          </div>
        ` : ''}
        <div class="cl-field">
          <label for="efb-${idx}-du-2">Feedback Stufe 2 (${draft.scaleMode === 4 ? 'sicher' : 'gelungen'} · Du)</label>
          <input class="cl-input" id="efb-${idx}-du-2" type="text" data-editor-fb="${idx}" data-form="du" data-level="2" value="${escapeHtml(c.feedback?.du?.['2'] || '')}" />
        </div>
        <div class="cl-field">
          <label for="efb-${idx}-sie-2">Feedback Stufe 2 (${draft.scaleMode === 4 ? 'sicher' : 'gelungen'} · Sie)</label>
          <input class="cl-input" id="efb-${idx}-sie-2" type="text" data-editor-fb="${idx}" data-form="sie" data-level="2" value="${escapeHtml(c.feedback?.sie?.['2'] || '')}" />
        </div>
        <div class="cl-field">
          <label for="efb-${idx}-du-1">Feedback Stufe 1 (teilweise · Du)</label>
          <input class="cl-input" id="efb-${idx}-du-1" type="text" data-editor-fb="${idx}" data-form="du" data-level="1" value="${escapeHtml(c.feedback?.du?.['1'] || '')}" />
        </div>
        <div class="cl-field">
          <label for="efb-${idx}-sie-1">Feedback Stufe 1 (teilweise · Sie)</label>
          <input class="cl-input" id="efb-${idx}-sie-1" type="text" data-editor-fb="${idx}" data-form="sie" data-level="1" value="${escapeHtml(c.feedback?.sie?.['1'] || '')}" />
        </div>
        <div class="cl-field">
          <label for="efb-${idx}-du-0">Feedback Stufe 0 (noch nicht · Du)</label>
          <input class="cl-input" id="efb-${idx}-du-0" type="text" data-editor-fb="${idx}" data-form="du" data-level="0" value="${escapeHtml(c.feedback?.du?.['0'] || '')}" />
        </div>
        <div class="cl-field">
          <label for="efb-${idx}-sie-0">Feedback Stufe 0 (noch nicht · Sie)</label>
          <input class="cl-input" id="efb-${idx}-sie-0" type="text" data-editor-fb="${idx}" data-form="sie" data-level="0" value="${escapeHtml(c.feedback?.sie?.['0'] || '')}" />
        </div>
      </div>
    </div>
  `).join('');

  return `
    <section class="cl-card setup-card" aria-label="Vorlagen-Editor">
      <div class="toolbar-row">
        <h2 style="margin:0; font:var(--cl-text-heading);">Vorlage bearbeiten: ${escapeHtml(draft.title)}</h2>
        <div class="toolbar-actions">
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="cancel-editor">Abbrechen</button>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="save-editor">
            ${icon('save', 18)}
            <span>Vorlage speichern &amp; aktivieren</span>
          </button>
        </div>
      </div>

      <div class="editor-grid">
        <div class="cl-field">
          <label for="ed-title">Titel der Vorlage</label>
          <input id="ed-title" class="cl-input" type="text" data-editor-meta="title" value="${escapeHtml(draft.title)}" />
        </div>
        <div class="cl-field">
          <label for="ed-subtitle">Kurzbeschreibung / Jahrgang</label>
          <input id="ed-subtitle" class="cl-input" type="text" data-editor-meta="subtitle" value="${escapeHtml(draft.subtitle || '')}" />
        </div>
        <div class="cl-field">
          <label for="ed-level">Stufe (Notenspiegel-Modus)</label>
          <select id="ed-level" class="cl-select" data-editor-meta="level">
            <option value="sek1" ${draft.level === 'sek1' ? 'selected' : ''}>Sekundarstufe I (Noten 1–6)</option>
            <option value="sek2" ${draft.level === 'sek2' ? 'selected' : ''}>Sekundarstufe II (0–15 Punkte)</option>
          </select>
        </div>
        <div class="cl-field">
          <label for="ed-scale">Bewertungsskala</label>
          <select id="ed-scale" class="cl-select" data-editor-meta="scaleMode">
            <option value="3" ${Number(draft.scaleMode) === 3 ? 'selected' : ''}>3-stufig (gelungen / teilweise / noch nicht)</option>
            <option value="4" ${Number(draft.scaleMode) === 4 ? 'selected' : ''}>4-stufig (überzeugend / sicher / teilweise / noch nicht)</option>
          </select>
        </div>
        <div class="cl-field">
          <label for="ed-min">Phase 1 Zielzeit Min (Sekunden)</label>
          <input id="ed-min" class="cl-input" type="number" min="30" step="30" data-editor-phase="0-minSec" value="${phase1.minSec}" />
        </div>
        <div class="cl-field">
          <label for="ed-max">Phase 1 Zielzeit Max (Sekunden)</label>
          <input id="ed-max" class="cl-input" type="number" min="30" step="30" data-editor-phase="0-maxSec" value="${phase1.maxSec}" />
        </div>
      </div>

      <div class="toolbar-actions">
        <label class="checkbox-pill">
          <input type="checkbox" data-editor-meta="twoPhases" ${phase2 ? 'checked' : ''} />
          <span>2-Phasen-Timer (Vortrag + Fachgespräch)</span>
        </label>
        <label class="checkbox-pill">
          <input type="checkbox" data-editor-meta="isPeerMode" ${draft.isPeerMode ? 'checked' : ''} />
          <span>Peer-Feedback-Modus („2 Sterne, 1 Wunsch“)</span>
        </label>
      </div>

      ${phase2 ? `
        <div class="editor-grid">
          <div class="cl-field">
            <label for="ed-p2-min">Phase 2 Zielzeit Min (Sekunden)</label>
            <input id="ed-p2-min" class="cl-input" type="number" min="30" step="30" data-editor-phase="1-minSec" value="${phase2.minSec}" />
          </div>
          <div class="cl-field">
            <label for="ed-p2-max">Phase 2 Zielzeit Max (Sekunden)</label>
            <input id="ed-p2-max" class="cl-input" type="number" min="30" step="30" data-editor-phase="1-maxSec" value="${phase2.maxSec}" />
          </div>
        </div>
      ` : ''}

      <div class="criteria-list">${criteriaHtml}</div>

      <div class="toolbar-row">
        <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="add-criterion">
          ${icon('plus', 18)}
          <span>Kriterium hinzufügen</span>
        </button>
        <button type="button" class="cl-button btn-touch" data-action="save-editor">
          ${icon('save', 18)}
          <span>Vorlage speichern &amp; aktivieren</span>
        </button>
      </div>
    </section>
  `;
}
