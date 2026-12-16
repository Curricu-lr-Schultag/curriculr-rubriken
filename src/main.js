import './design/curriculr-tokens.css';
import './design/curriculr-ui.css';
import './design/curriculr-print.css';
import './styles/app.css';
import './styles/print.css';

import logoLightUrl from './assets/curriculr-logo-auf-hell.svg';
import logoDarkUrl from './assets/curriculr-logo-auf-dunkel.svg';

import situationsData from './presets/situations.json';
import addonsData from './presets/addons.json';
import { GROUP_TEAMWORK_CRITERION } from './presets/group-criterion.js';
import { version } from '../package.json';

import {
  GROUP_PERSON_IDS,
  computeTimeManagementScore,
  createTimerState,
  formatDuration,
  getPersonElapsedMs,
  getPhaseElapsedMs,
  getTotalElapsedMs,
  getTrafficLightStatus,
  pauseTimer,
  resumeTimer,
  startTimer,
  stopTimer,
  switchPerson,
  switchPhase
} from './logic/timer.js';
import {
  applyWeightOverrides, calculateScore, getDefaultThresholds, getScaleOptions } from './logic/scoring.js';
import { buildFeedback, formatFeedbackPlainText } from './logic/feedback.js';
import {
  buildOwnTemplate,
  createDefaultFeedbackSet,
  exportTemplatesJson,
  importTemplatesJson,
  loadCustomTemplates,
  sanitizeTemplateForPersistence,
  saveCustomTemplates
} from './logic/storage.js';
import { decodeTemplateFromHash, encodeTemplateToHash } from './logic/share.js';
import { copyTextSyncStart } from './logic/clipboard.js';

import { icon } from './ui/icons.js';
import { escapeHtml } from './ui/escape.js';
import {
  countPersonIndividualProgress,
  formatPersonLabel,
  renderLiveView,
  renderTimerBar
} from './ui/render-live.js';
import {
  buildMergedRatingsForPerson,
  formatDurationLabelForPerson,
  renderResultView
} from './ui/render-result.js';
import { KI_PROMPT_TEMPLATE, renderEditorView } from './ui/render-editor.js';
import { renderPrintA4, renderPrintA5Batch, renderPrintFeedUp } from './ui/render-print.js';

const appRoot = document.getElementById('app');

function computeEffectiveCriteria(template, addons, activeAddonIds, groupMode = false) {
  // Gespeicherte Vorlagen können Gruppen- und Add-on-Kriterien schon enthalten
  const combined = (Array.isArray(template.criteria) ? template.criteria : [])
    .filter((c) => groupMode || c.id !== GROUP_TEAMWORK_CRITERION.id);
  for (const addon of addons) {
    if (activeAddonIds.includes(addon.id)) {
      combined.push(...addon.criteria.filter((a) => !combined.some((c) => c.id === a.id)));
    }
  }
  if (groupMode && !template.isPeerMode && !combined.some((c) => c.id === GROUP_TEAMWORK_CRITERION.id)) {
    combined.push(GROUP_TEAMWORK_CRITERION);
  }
  return combined;
}

function refreshEffectiveCriteria() {
  state.effectiveCriteria = applyWeightOverrides(
    computeEffectiveCriteria(state.activeTemplate, state.addons, state.activeAddonIds, state.groupMode),
    state.weightOverrides
  );
}

function createEmptySessionData(template) {
  return {
    timer: createTimerState(template.phases, 'A'),
    sharedRatings: {},
    personRatings: { A: {}, B: {}, C: {}, D: {} },
    personNotes: { A: '', B: '', C: '', D: '' },
    personRoles: { A: '', B: '', C: '', D: '' },
    autoTimeCriteria: { shared: {}, A: {}, B: {}, C: {}, D: {} },
    manualTimeOverride: { shared: false, A: false, B: false, C: false, D: false },
    activePersonId: 'A',
    setupCollapsed: true,
    sessionTopic: ''
  };
}

const initialStorage = loadCustomTemplates();
const initialTemplate = situationsData[1]; // Kurzreferat / Plakatvortrag als alltagsnaher Start

const state = {
  builtInPresets: situationsData,
  addons: addonsData,
  customTemplates: initialStorage.templates,
  storageWarning: initialStorage.error,

  activeTemplate: initialTemplate,
  activeAddonIds: [],
  effectiveCriteria: computeEffectiveCriteria(initialTemplate, addonsData, [], Boolean(initialTemplate.groupMode)),

  // Flüchtige Sitzungsdaten (STRIKT NUR IM RAM)
  activeTab: 'live', // 'live' | 'result' | 'editor'
  scaleMode: initialTemplate.scaleMode,
  addressForm: initialTemplate.addressForm || 'du',
  groupMode: Boolean(initialTemplate.groupMode),
  groupCount: 2,
  phaseWeightRatio: initialTemplate.phaseWeightRatio || '1:1',
  languageRatioMode: false,
  weightOverrides: {}, // { kriteriumId: 1|2|3 }, nur im RAM, Vorlagenwechsel leert
  weightsOpen: false,
  courseLevel: 'e-kurs', // 'g-kurs' | 'e-kurs' (Gesamtschule NRW Sek I)
  focusNextSteps: true, // Hattie-Fokus: Top 2–3 nächste Schritte
  sessionSubject: '',
  sessionClassGroup: '',
  resetKeepCourseContext: true,
  ...createEmptySessionData(initialTemplate),

  // RAM-Puffer für A5-Doppeldruck (max. 2 anonyme Feedbackbögen)
  a5Buffer: [],
  pendingClearA5AfterPrint: false,

  // Sitzungs-Notenschlüssel (RAM)
  customThresholds: {
    sek1: getDefaultThresholds('sek1'),
    sek2: getDefaultThresholds('sek2')
  },

  // UI-Zustand (vorübergehend im Browserfenster)
  theme: null, // null = System, 'light' | 'dark'
  toast: null, // { tone, text }
  editorDraft: null,
  shareLinkOutput: '',
  kiPasteText: '',
  pendingHashTemplate: null,
  confirmResetOpen: false,
  helpDialogOpen: false
};

let toastTimerId = null;
let tickerId = null;
let lastAnnouncedTrafficState = 'idle';
let lastFocusTriggerSelector = null;
let wasDialogOpen = false;

function showToast(text, tone = 'success') {
  state.toast = { text, tone };
  if (toastTimerId) clearTimeout(toastTimerId);
  renderToastOnly();
  toastTimerId = setTimeout(() => {
    state.toast = null;
    renderToastOnly();
  }, 4200);
}

function renderToastOnly() {
  const existing = document.getElementById('toast-container');
  if (!existing) return;
  if (!state.toast) {
    existing.innerHTML = '';
    return;
  }
  const toastIcon = state.toast.tone === 'danger'
    ? icon('alertTriangle', 18)
    : state.toast.tone === 'warning'
      ? icon('alertTriangle', 18)
      : icon('check', 18);
  existing.innerHTML = `
    <div class="cl-toast cl-toast--${state.toast.tone} toast-banner cl-no-print" role="status" aria-live="polite">
      ${toastIcon}
      <span>${escapeHtml(state.toast.text)}</span>
    </div>
  `;
}

function getAllTemplates() {
  return [...state.builtInPresets, ...state.customTemplates];
}

function applyTemplate(template, preserveTab = false) {
  state.activeTemplate = template;
  state.scaleMode = template.scaleMode === 4 ? 4 : 3;
  state.addressForm = template.addressForm === 'sie' ? 'sie' : 'du';
  state.groupMode = Boolean(template.groupMode);
  state.phaseWeightRatio = template.phaseWeightRatio || '1:1';
  state.weightOverrides = {};
  refreshEffectiveCriteria();
  const { setupCollapsed } = state; // Vorlagenwechsel soll offene Einstellungen nicht zuklappen
  Object.assign(state, createEmptySessionData(template), { setupCollapsed });
  if (!preserveTab) {
    state.activeTab = 'live';
  }
  syncTicker();
}

function patchRatingDOM(critId, activeValue) {
  const card = document.querySelector(`[data-criterion-card="${CSS.escape(critId)}"]`);
  if (!card) return false;

  const scaleOptions = getScaleOptions(state.scaleMode);
  const activeOption = scaleOptions.find((o) => o.value === activeValue);
  if (activeOption) {
    card.setAttribute('data-rated-tone', activeOption.tone);
  } else {
    card.removeAttribute('data-rated-tone');
  }

  const buttons = card.querySelectorAll('[data-action="rate"]');
  for (const btn of buttons) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.value) === activeValue));
  }

  if (critId === 'zeitmanagement' || critId === 'zeitmanagement-qa') {
    const autoBadge = card.querySelector('[data-auto-time-badge]');
    if (autoBadge) autoBadge.remove();
  }

  const currentPersonRatings = state.personRatings[state.activePersonId] || {};
  const ratedCount = state.effectiveCriteria.reduce((acc, c) => {
    const isShared = state.groupMode && Boolean(c.sharedInGroup);
    const val = isShared ? state.sharedRatings[c.id] : currentPersonRatings[c.id];
    return typeof val === 'number' ? acc + 1 : acc;
  }, 0);

  const progressEl = document.querySelector('[data-progress-count]');
  if (progressEl) {
    progressEl.textContent = `${ratedCount} / ${state.effectiveCriteria.length} bewertet`;
  }

  if (state.groupMode) {
    for (const pid of GROUP_PERSON_IDS.slice(0, state.groupCount)) {
      const tabProg = document.querySelector(`[data-person-tab-progress="${pid}"]`);
      if (tabProg) {
        const prog = countPersonIndividualProgress(state, pid);
        tabProg.textContent = `${prog.rated}/${prog.total}`;
      }
    }
  }
  return true;
}

function autoScoreTimeCriteria(now = Date.now()) {
  const phases = state.activeTemplate.phases || [];
  if (phases.length === 0) return;

  const targetCriteria = state.effectiveCriteria.filter(
    (c) => c.id === 'zeitmanagement' || c.id === 'zeitmanagement-qa'
  );
  if (targetCriteria.length === 0) return;

  for (const crit of targetCriteria) {
    const phaseId = crit.phaseId || (crit.id === 'zeitmanagement-qa' ? 'qa' : phases[0].id);
    const phase = phases.find((p) => p.id === phaseId) || phases[0];
    const elapsedMs = getPhaseElapsedMs(state.timer, phase.id, now);
    const autoVal = computeTimeManagementScore(elapsedMs, phase.minSec, phase.maxSec, state.scaleMode);
    if (autoVal === null) continue;

    if (state.groupMode && crit.sharedInGroup) {
      if (!state.manualTimeOverride.shared) {
        state.sharedRatings[crit.id] = autoVal;
        state.autoTimeCriteria.shared[crit.id] = true;
      }
    } else {
      const pid = state.activePersonId;
      if (!state.manualTimeOverride[pid]) {
        state.personRatings[pid][crit.id] = autoVal;
        state.autoTimeCriteria[pid][crit.id] = true;
      }
    }
  }
}

function updateTimerDOM() {
  const now = Date.now();
  const phases = state.activeTemplate.phases || [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }];
  const activePhase = phases.find((p) => p.id === state.timer.activePhaseId) || phases[0];

  const activePhaseMs = getPhaseElapsedMs(state.timer, activePhase.id, now);
  const totalMs = getTotalElapsedMs(state.timer, now);
  const displayMs = phases.length > 1 ? activePhaseMs : totalMs;

  const clockEl = document.querySelector('[data-timer-clock]');
  if (clockEl) {
    clockEl.textContent = formatDuration(displayMs);
  }

  const totalEl = document.querySelector('[data-timer-total]');
  if (totalEl) {
    totalEl.textContent = formatDuration(totalMs);
  }

  for (const phase of phases) {
    const pEl = document.querySelector(`[data-timer-phase="${CSS.escape(phase.id)}"]`);
    if (pEl) {
      pEl.textContent = formatDuration(getPhaseElapsedMs(state.timer, phase.id, now));
    }
  }

  const traffic = getTrafficLightStatus(displayMs, activePhase.minSec, activePhase.maxSec);
  const displayBox = document.querySelector('[data-timer-display]');
  if (displayBox) {
    displayBox.setAttribute('data-timer-state', traffic.state);
    displayBox.setAttribute('data-timer-running', String(state.timer.status === 'running'));
  }

  const progressBar = document.querySelector('[data-timer-progress-bar]');
  if (progressBar) {
    const scaleMaxSec = Math.max(activePhase.maxSec * 1.25, activePhase.maxSec + 60);
    const pct = Math.min(100, Math.max(0, ((displayMs / 1000) / scaleMaxSec) * 100));
    progressBar.style.width = `${pct.toFixed(1)}%`;
  }

  const trafficBox = document.querySelector('[data-timer-traffic]');
  const trafficText = document.querySelector('[data-timer-traffic-text]');
  if (trafficBox && trafficText) {
    trafficBox.className = 'timer-traffic' + (traffic.state === 'idle' ? '' : ` timer-traffic--${traffic.state}`);
    trafficText.textContent = traffic.label;
  }

  if (traffic.state !== lastAnnouncedTrafficState) {
    lastAnnouncedTrafficState = traffic.state;
    const srEl = document.querySelector('[data-timer-sr-status]');
    if (srEl) {
      srEl.textContent = traffic.state === 'in-range'
        ? 'Zielkorridor erreicht.'
        : traffic.state === 'over'
          ? 'Zielzeit überschritten.'
          : '';
    }
  }

  if (state.groupMode) {
    const activePersonClock = document.querySelector('[data-timer-person-clock]');
    if (activePersonClock) {
      activePersonClock.textContent = formatDuration(getPersonElapsedMs(state.timer, state.timer.activePersonId, now));
    }
    for (const pid of GROUP_PERSON_IDS.slice(0, state.groupCount)) {
      const tabTime = document.querySelector(`[data-person-tab-time="${pid}"]`);
      if (tabTime) {
        tabTime.textContent = formatDuration(getPersonElapsedMs(state.timer, pid, now));
      }
    }
  }
}

function syncTicker() {
  if (state.timer.status === 'running') {
    if (!tickerId) {
      tickerId = setInterval(updateTimerDOM, 250);
    }
  } else if (tickerId) {
    clearInterval(tickerId);
    tickerId = null;
  }
}

function buildFeedbackForPerson(personId, now = Date.now()) {
  const ratings = buildMergedRatingsForPerson(state, personId);
  const scoreResult = calculateScore(state.effectiveCriteria, ratings, {
    scaleMode: state.scaleMode,
    phaseWeightRatio: (state.activeTemplate.phases || []).length > 1 ? state.phaseWeightRatio : null,
    languageRatioMode: state.languageRatioMode && state.activeAddonIds.includes('addon-fremdsprachen')
  });
  return buildFeedback(
    { ...state.activeTemplate, scaleMode: state.scaleMode },
    state.effectiveCriteria,
    ratings,
    {
      addressForm: state.addressForm,
      notes: state.personNotes[personId] || '',
      durationLabel: formatDurationLabelForPerson(state, personId, now),
      personLabel: state.groupMode ? formatPersonLabel(personId, state.personRoles) : '',
      topic: state.sessionTopic,
      subject: state.sessionSubject,
      classGroup: state.sessionClassGroup,
      scoreResult,
      focusNextSteps: state.focusNextSteps
    }
  );
}

function triggerPrint(mode, personId = 'A') {
  const printRoot = document.getElementById('print-root');
  if (!printRoot) return;

  if (mode === 'a4') {
    printRoot.innerHTML = renderPrintA4(buildFeedbackForPerson(personId));
    state.pendingClearA5AfterPrint = false;
  } else if (mode === 'a5-batch') {
    if (state.a5Buffer.length === 0) return;
    printRoot.innerHTML = renderPrintA5Batch(state.a5Buffer);
    state.pendingClearA5AfterPrint = true;
  } else if (mode === 'feed-up') {
    printRoot.innerHTML = renderPrintFeedUp(state.activeTemplate, state.effectiveCriteria, state.scaleMode, {
      courseLevel: state.courseLevel,
      topic: state.sessionTopic,
      subject: state.sessionSubject,
      classGroup: state.sessionClassGroup
    });
    state.pendingClearA5AfterPrint = false;
  }

  window.print();
}

function renderDialogsHtml() {
  const resetDialog = state.confirmResetOpen
    ? `<div class="modal-backdrop cl-no-print" data-backdrop-close="reset">
        <dialog class="cl-dialog" open aria-labelledby="reset-dialog-title">
          <h2 id="reset-dialog-title" class="cl-dialog__title">Nächsten Vortrag starten?</h2>
          <p style="margin:0 0 var(--cl-space-3);">Alle aktuellen Bewertungen, gemessenen Redezeiten, das Referatsthema und Live-Stichworte werden vollständig gelöscht. Die Vorlagen bleiben erhalten.</p>
          <label class="checkbox-pill">
            <input type="checkbox" data-action="toggle-reset-keep-context" ${state.resetKeepCourseContext ? 'checked' : ''} />
            <span>Unterrichtsfach &amp; Klasse für den nächsten Vortrag behalten</span>
          </label>
          <div class="cl-dialog__actions">
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="cancel-reset">Abbrechen</button>
            <button type="button" class="cl-button cl-button--danger btn-touch" data-action="confirm-reset">Zurücksetzen &amp; leeren</button>
          </div>
        </dialog>
      </div>`
    : '';

  const hashDialog = state.pendingHashTemplate
    ? `<div class="modal-backdrop cl-no-print" data-backdrop-close="hash">
        <dialog class="cl-dialog" open aria-labelledby="hash-dialog-title">
          <h2 id="hash-dialog-title" class="cl-dialog__title">Geteilte Vorlage importieren?</h2>
          <p style="margin:0 0 var(--cl-space-2);">Im geöffneten Link wurde eine Bewertungsvorlage gefunden:</p>
          <p style="margin:0;"><strong>${escapeHtml(state.pendingHashTemplate.title)}</strong> (${state.pendingHashTemplate.criteria.length} Kriterien · ${state.pendingHashTemplate.scaleMode}-stufig)</p>
          <div class="cl-dialog__actions">
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="dismiss-hash-import">Verwerfen</button>
            <button type="button" class="cl-button btn-touch" data-action="confirm-hash-import">Vorlage importieren &amp; öffnen</button>
          </div>
        </dialog>
      </div>`
    : '';

  const helpDialog = state.helpDialogOpen
    ? `<div class="modal-backdrop cl-no-print" data-backdrop-close="help">
        <dialog class="cl-dialog cl-dialog--wide" open aria-labelledby="help-dialog-title">
          <div class="toolbar-row" style="margin-bottom:var(--cl-space-3);">
            <h2 id="help-dialog-title" class="cl-dialog__title" style="margin:0;">Kurzanleitung: Curricu:lr Rubriken</h2>
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="close-help-dialog" aria-label="Hilfe schließen">
              ${icon('x', 20)}
            </button>
          </div>

          <div class="help-grid">
            <div class="help-card">
              <h3>1. Was ist das Tool?</h3>
              <p>Ein datenschutzkonformer Live-Bewertungshelfer für Schülerreferate, Plakatvorträge, GFS und Kolloquien in Sek I &amp; Sek II – komplett ohne Server, ohne Login und offline lauffähig.</p>
            </div>
            <div class="help-card">
              <h3>2. Ablauf während des Vortrags</h3>
              <p>Vorlage wählen (weitere Optionen unter „Einstellungen ändern“) → beim ersten Tippen auf ein Kriterium startet die Stoppuhr automatisch → bei Gruppen oben direkt zwischen 1.–4. Person umschalten → „Stopp“ (Zeitmanagement wird automatisch vorbewertet) → Feedback kopieren oder als A4 / A5-Doppeldruck ausdrucken.</p>
            </div>
            <div class="help-card">
              <h3>3. Wo finde ich welche Einstellungen?</h3>
              <ul>
                <li><strong>Live-Bewertung:</strong> Vorlage sowie unter „Einstellungen ändern“: Skala (3- oder 4-stufig), Gesamtschul-Niveau (G-Kurs / E-Kurs), Du/Sie-Anrede, Einzel- vs. Gruppenmodus (2–4 Personen), Fach-Add-ons (z. B. MINT, Fremdsprachen, KI-Transparenz) und Gewichtung.</li>
                <li><strong>Feedback &amp; Druck:</strong> Top-2–3-Fokus oder alle Hinweise, eingeklappter Lehrkraft-Notenspiegel (wird nie mitgedruckt), Feed-Up-Vorbereitungsbogen mit Zielbild für Schülerinnen und Schüler. A4 enthält alle Hinweise, A5 höchstens zwei je Abschnitt.</li>
                <li><strong>Vorlagen &amp; Editor:</strong> Vorlagen duplizieren, anpassen, mit KI-Prompt neu erzeugen, als <code>.json</code> sichern oder per Link teilen.</li>
              </ul>
            </div>
            <div class="help-card">
              <h3>4. Gewichtung anpassen</h3>
              <p>„Einstellungen ändern“ → „Gewichtung anpassen“: jedes Kriterium auf 1×, 2× oder 3× stellen. Das gilt bis zum Wechsel der Vorlage oder bis zum Schließen der Seite. Am besten vor dem Austeilen des Feed-Up-Bogens umstellen.</p>
              <p><strong>Dauerhaft behalten:</strong> „Als eigene Vorlage speichern“. Gespeichert werden Gewichtung, Kriterien, Skala, Du/Sie, Einzel/Gruppe und Prüfungsgewichtung. Nicht gespeichert: Bewertungen, G-/E-Kurs, Gruppengröße, Positionen und 60/40-Sprachgewichtung. Aktive Fach-Add-ons werden fest in die Vorlage übernommen. Zum Weitergeben unter „Vorlagen &amp; Editor“ als Link teilen oder als <code>.json</code> sichern.</p>
            </div>
            <div class="help-card" id="help-privacy">
              <h3>5. Datenschutz einfach erklärt</h3>
              <p>Es gibt bewusst kein Feld für Schülernamen. Alle Bewertungen, Zeiten und Stichworte existieren nur, solange das Fenster geöffnet ist – beim Schließen oder über „Nächster Vortrag“ verschwinden sie spurlos. Dauerhaft lokal bleiben nur eigene, anonyme Kriterien-Vorlagen. Beim Aufruf als Website erhält der Anbieter (GitHub Pages) wie jeder Webserver Ihre IP-Adresse.</p>
              <p><strong>Datenschutz und Entwicklung mit KI:</strong> Das Tool wurde mit KI-Unterstützung (Claude Code) entwickelt. Beim Benutzen werden keine Daten an KI-Dienste übertragen. Verantwortlich für den Datenschutz ist die Schule.</p>
            </div>
          </div>

          <div class="cl-dialog__actions">
            <button type="button" class="cl-button btn-touch" data-action="close-help-dialog">Schließen</button>
          </div>
        </dialog>
      </div>`
    : '';

  return `${resetDialog}${hashDialog}${helpDialog}`;
}

function render() {
  const now = Date.now();
  const isDark = state.theme === 'dark' ||
    (state.theme === null && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const mainContent = state.activeTab === 'live'
    ? renderLiveView(state, now)
    : state.activeTab === 'result'
      ? renderResultView(state, now)
      : renderEditorView(state);

  const showTimerBar = state.activeTab === 'live';
  const hasOpenDialog = Boolean(state.helpDialogOpen || state.confirmResetOpen || state.pendingHashTemplate);

  appRoot.innerHTML = `
    <div class="app-content-shell"${hasOpenDialog ? ' inert' : ''}>
      <a href="#main-content" class="skip-link cl-no-print">Zum Inhalt springen</a>
      <header class="app-header cl-no-print">
        <div class="app-header__inner">
          <div class="app-brand">
            <img src="${logoLightUrl}" alt="Curricu:lr" class="app-brand__logo app-brand__logo--light" />
            <img src="${logoDarkUrl}" alt="Curricu:lr" class="app-brand__logo app-brand__logo--dark" />
            <span class="app-brand__divider" aria-hidden="true"></span>
            <span class="app-brand__product">Rubriken</span>
          </div>

          <div class="app-header__actions">
            <span class="privacy-badge" title="Bewertungen, Redezeiten und Stichworte werden nur für diesen Vortrag im offenen Fenster gehalten und beim Schließen spurlos gelöscht.">
              ${icon('shieldCheck', 15)}
              <span>DSGVO · Keine Schülerdaten gespeichert</span>
            </span>
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="open-reset-dialog">
              ${icon('rotateCcw', 18)}
              <span>Nächster Vortrag</span>
            </button>
            ${location.protocol.startsWith('http') ? `<a class="cl-button cl-button--quiet btn-touch app-header__back" href="../curriculr-federmaeppchen/" aria-label="Zurück zur Übersicht" title="Zurück zur Übersicht">
              ${icon('layoutGrid', 18)}
              <span class="btn-label-desktop">Übersicht</span>
            </a>` : ''}
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="toggle-theme" aria-label="Farbschema wechseln (${isDark ? 'Hell' : 'Dunkel'})" title="Hell / Dunkel umschalten">
              ${icon(isDark ? 'sun' : 'moon', 18)}
              <span class="btn-label-desktop">${isDark ? 'Hell' : 'Dunkel'}</span>
            </button>
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="open-help-dialog" aria-label="Hilfe und Anleitung öffnen" title="Hilfe &amp; Kurzanleitung">
              ${icon('helpCircle', 18)}
              <span class="btn-label-desktop">Hilfe</span>
            </button>
          </div>
        </div>
      </header>

      <nav class="app-nav cl-no-print" aria-label="Hauptbereiche">
        <div class="app-nav__inner cl-tabs" role="tablist">
          <button type="button" role="tab" class="cl-tab" data-action="switch-tab" data-tab="live" aria-selected="${state.activeTab === 'live'}">
            ${icon('clock', 16)}
            <span>Live-Bewertung</span>
          </button>
          <button type="button" role="tab" class="cl-tab" data-action="switch-tab" data-tab="result" aria-selected="${state.activeTab === 'result'}">
            ${icon('fileText', 16)}
            <span>Feedback &amp; Druck</span>
          </button>
          <button type="button" role="tab" class="cl-tab" data-action="switch-tab" data-tab="editor" aria-selected="${state.activeTab === 'editor'}">
            ${icon('sliders', 16)}
            <span>Vorlagen &amp; Editor</span>
          </button>
        </div>
      </nav>

      ${showTimerBar ? renderTimerBar(state, now) : ''}

      <main id="main-content" class="app-main cl-no-print">
        ${mainContent}
      </main>

      <footer class="cl-footer app-footer cl-no-print">
        <div class="app-footer__inner">
          Curricu:lr Rubriken · Live-Bewertung für Referate &amp; Vorträge (Sek I &amp; Sek II) · Keine Schülerdaten gespeichert – alles bleibt lokal im Browser.
          <div class="app-footer__family">
            <span>Teil der Curricu:lr-Familie · Version ${version}</span>
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="open-help-dialog" data-section="privacy">Datenschutz</button>
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="open-help-dialog" data-section="help">Hilfe</button>
          </div>
        </div>
      </footer>
    </div>

    <div id="print-root" class="print-only-root" aria-hidden="true"></div>
    <div id="toast-container"></div>
    ${renderDialogsHtml()}
  `;

  if (!wasDialogOpen && hasOpenDialog) {
    const firstModalControl = appRoot.querySelector('.modal-backdrop dialog button, .modal-backdrop dialog [href], .modal-backdrop dialog input');
    firstModalControl?.focus();
  } else if (wasDialogOpen && !hasOpenDialog && lastFocusTriggerSelector) {
    const triggerEl = appRoot.querySelector(lastFocusTriggerSelector);
    triggerEl?.focus();
    lastFocusTriggerSelector = null;
  }
  wasDialogOpen = hasOpenDialog;

  renderToastOnly();
  syncTicker();
}

function handleClick(event) {
  if (event.target.dataset?.backdropClose) {
    const which = event.target.dataset.backdropClose;
    if (which === 'help') state.helpDialogOpen = false;
    if (which === 'reset') state.confirmResetOpen = false;
    if (which === 'hash') state.pendingHashTemplate = null;
    render();
    return;
  }

  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  const now = Date.now();

  switch (action) {
    case 'switch-tab': {
      state.activeTab = target.dataset.tab;
      render();
      break;
    }

    case 'toggle-theme': {
      const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const currentlyDark = state.theme === 'dark' || (state.theme === null && systemDark);
      state.theme = currentlyDark ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      render();
      break;
    }

    case 'timer-start': {
      state.timer = startTimer(state.timer, now);
      state.setupCollapsed = true;
      render();
      break;
    }
    case 'toggle-setup': {
      state.setupCollapsed = !state.setupCollapsed;
      render();
      break;
    }
    case 'timer-pause': {
      state.timer = pauseTimer(state.timer, now);
      render();
      break;
    }
    case 'timer-resume': {
      state.timer = resumeTimer(state.timer, now);
      render();
      break;
    }
    case 'timer-stop': {
      state.timer = stopTimer(state.timer, now);
      autoScoreTimeCriteria(now);
      render();
      showToast('Zeit gestoppt & Zeitmanagement vorbewertet.');
      break;
    }

    case 'switch-phase': {
      const phaseId = target.dataset.phaseId;
      state.timer = switchPhase(state.timer, phaseId, now);
      render();
      break;
    }

    case 'goto-result': {
      if (state.timer.status === 'running') {
        state.timer = stopTimer(state.timer, now);
        autoScoreTimeCriteria(now);
      }
      state.activeTab = 'result';
      render();
      break;
    }

    case 'rate': {
      const critId = target.dataset.criterionId;
      const val = Number(target.dataset.value);

      // Auto-Start beim allerersten Klick auf ein beliebiges Kriterium
      const didAutoStart = state.timer.status === 'idle';
      if (didAutoStart) {
        state.timer = startTimer(state.timer, now);
      }

      const crit = state.effectiveCriteria.find((c) => c.id === critId);
      const isShared = state.groupMode && Boolean(crit?.sharedInGroup);
      const bucket = isShared ? state.sharedRatings : state.personRatings[state.activePersonId];
      const autoBucket = isShared ? state.autoTimeCriteria.shared : state.autoTimeCriteria[state.activePersonId];

      let nextVal;
      if (bucket[critId] === val) {
        delete bucket[critId];
        nextVal = undefined;
      } else {
        bucket[critId] = val;
        nextVal = val;
      }

      if (critId === 'zeitmanagement' || critId === 'zeitmanagement-qa') {
        delete autoBucket[critId];
        state.manualTimeOverride[isShared ? 'shared' : state.activePersonId] = true;
      }

      if (didAutoStart || !patchRatingDOM(critId, nextVal)) {
        render();
      }
      break;
    }

    case 'set-scale': {
      state.scaleMode = Number(target.dataset.scale) === 4 ? 4 : 3;
      // Werte über 2 bei Rückwechsel auf 3-stufig deckeln
      if (state.scaleMode === 3) {
        for (const map of [state.sharedRatings, ...Object.values(state.personRatings)]) {
          for (const [k, v] of Object.entries(map)) {
            if (v > 2) map[k] = 2;
          }
        }
      }
      render();
      break;
    }

    case 'set-address': {
      state.addressForm = target.dataset.address === 'sie' ? 'sie' : 'du';
      render();
      break;
    }

    case 'toggle-group-mode': {
      state.groupMode = target.dataset.group === 'true';
      if (!state.groupMode) {
        state.activePersonId = 'A';
        state.timer = switchPerson(state.timer, 'A', now);
      }
      refreshEffectiveCriteria();
      render();
      break;
    }

    case 'set-course-level': {
      state.courseLevel = target.dataset.courseLevel === 'g-kurs' ? 'g-kurs' : 'e-kurs';
      render();
      break;
    }

    case 'toggle-focus-steps': {
      state.focusNextSteps = target.dataset.focus === 'true';
      render();
      break;
    }

    case 'set-group-count': {
      state.groupCount = Math.min(4, Math.max(2, Number(target.dataset.count) || 2));
      const allowed = GROUP_PERSON_IDS.slice(0, state.groupCount);
      if (!allowed.includes(state.activePersonId)) {
        state.activePersonId = 'A';
        state.timer = switchPerson(state.timer, 'A', now);
      }
      render();
      break;
    }

    case 'switch-person': {
      const nextPerson = target.dataset.personId;
      state.activePersonId = nextPerson;
      state.timer = switchPerson(state.timer, nextPerson, now);
      render();
      break;
    }

    case 'set-phase-ratio': {
      state.phaseWeightRatio = target.dataset.ratio === '2:1' ? '2:1' : '1:1';
      render();
      break;
    }

    case 'toggle-addon': {
      const addonId = target.dataset.addonId;
      if (state.activeAddonIds.includes(addonId)) {
        state.activeAddonIds = state.activeAddonIds.filter((id) => id !== addonId);
      } else {
        state.activeAddonIds = [...state.activeAddonIds, addonId];
      }
      refreshEffectiveCriteria();
      render();
      break;
    }

    case 'toggle-weights': {
      state.weightsOpen = !state.weightsOpen;
      render();
      break;
    }

    case 'set-weight': {
      const critId = target.dataset.criterionId;
      const val = Number(target.dataset.value);
      const original = computeEffectiveCriteria(state.activeTemplate, state.addons, state.activeAddonIds, state.groupMode)
        .find((c) => c.id === critId);
      if ((Number(original?.weight) || 1) === val) {
        delete state.weightOverrides[critId];
      } else {
        state.weightOverrides[critId] = val;
      }
      refreshEffectiveCriteria();
      render();
      break;
    }

    case 'reset-weights': {
      state.weightOverrides = {};
      refreshEffectiveCriteria();
      render();
      break;
    }

    case 'save-weighted': {
      const saved = buildOwnTemplate(state.activeTemplate, state.effectiveCriteria, {
        scaleMode: state.scaleMode,
        addressForm: state.addressForm,
        groupMode: state.groupMode,
        phaseWeightRatio: state.phaseWeightRatio
      }, getAllTemplates().map((t) => t.title));
      state.customTemplates = [...state.customTemplates, saved];
      const result = saveCustomTemplates(state.customTemplates);
      state.storageWarning = result.error;
      // Bewusst kein applyTemplate: laufende Bewertungen und Stoppuhr müssen erhalten bleiben
      state.activeTemplate = saved;
      state.weightOverrides = {};
      refreshEffectiveCriteria();
      render();
      showToast(
        result.ok ? `Gespeichert als „${saved.title}“.` : 'Vorlage gilt nur für diese Sitzung (Browserspeicher blockiert).',
        result.ok ? 'success' : 'warning'
      );
      break;
    }

    case 'toggle-language-ratio': {
      state.languageRatioMode = !state.languageRatioMode;
      render();
      break;
    }

    case 'copy-feedback': {
      // WICHTIG (Safari): Text synchron erzeugen und navigator.clipboard.writeText als allererste Operation aufrufen
      const personId = target.dataset.personId || 'A';
      const plainText = formatFeedbackPlainText(buildFeedbackForPerson(personId, now));
      copyTextSyncStart(plainText).then((res) => {
        if (res.ok) {
          showToast('Feedback in die Zwischenablage kopiert.');
        } else {
          showToast('Kopieren fehlgeschlagen. Bitte Text markieren und manuell kopieren.', 'danger');
        }
      });
      break;
    }

    case 'print-a4': {
      triggerPrint('a4', target.dataset.personId || 'A');
      break;
    }

    case 'add-a5-buffer': {
      if (state.a5Buffer.length >= 2) break;
      const personId = target.dataset.personId || 'A';
      state.a5Buffer = [...state.a5Buffer, buildFeedbackForPerson(personId, now)];
      render();
      showToast(`Bogen für A5-Doppeldruck gemerkt (${state.a5Buffer.length}/2).`);
      break;
    }

    case 'open-help-dialog': {
      const section = target.dataset.section;
      lastFocusTriggerSelector = section
        ? `[data-action="open-help-dialog"][data-section="${section}"]`
        : '[data-action="open-help-dialog"]';
      state.helpDialogOpen = true;
      render();
      if (section === 'privacy') appRoot.querySelector('#help-privacy')?.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'close-help-dialog': {
      state.helpDialogOpen = false;
      render();
      break;
    }

    case 'copy-ki-prompt': {
      copyTextSyncStart(KI_PROMPT_TEMPLATE).then((res) => {
        showToast(res.ok ? 'KI-Prompt kopiert. Jetzt in ChatGPT / fobizz einfügen.' : 'Kopieren fehlgeschlagen.', res.ok ? 'success' : 'danger');
      });
      break;
    }

    case 'import-ki-paste': {
      if (!state.kiPasteText || !state.kiPasteText.trim()) {
        showToast('Bitte zuerst die KI-Antwort in das Textfeld einfügen.', 'warning');
        break;
      }
      const res = importTemplatesJson(state.kiPasteText);
      if (!res.ok) {
        showToast(res.errors.join(' '), 'danger');
        break;
      }
      const importedWithIds = res.templates.map((t, i) => ({
        ...t,
        id: state.builtInPresets.some((b) => b.id === t.id) ? `${t.id}-ki-${Date.now()}-${i}` : `ki-${Date.now()}-${i}`
      }));
      const merged = [...state.customTemplates, ...importedWithIds];
      state.customTemplates = merged;
      const saveRes = saveCustomTemplates(merged);
      state.storageWarning = saveRes.error;
      state.kiPasteText = '';
      applyTemplate(importedWithIds[0], false);
      render();
      showToast(`Vorlage „${importedWithIds[0].title}“ übernommen und aktiviert.`);
      break;
    }

    case 'print-a5-batch': {
      triggerPrint('a5-batch');
      break;
    }

    case 'clear-a5-buffer': {
      state.a5Buffer = [];
      render();
      showToast('A5-Druckpuffer geleert.');
      break;
    }

    case 'print-feedup': {
      triggerPrint('feed-up');
      break;
    }

    case 'open-reset-dialog': {
      lastFocusTriggerSelector = '[data-action="open-reset-dialog"]';
      state.confirmResetOpen = true;
      render();
      break;
    }
    case 'cancel-reset': {
      state.confirmResetOpen = false;
      render();
      break;
    }
    case 'confirm-reset': {
      state.confirmResetOpen = false;
      Object.assign(state, createEmptySessionData(state.activeTemplate));
      if (!state.resetKeepCourseContext) {
        state.sessionSubject = '';
        state.sessionClassGroup = '';
      }
      state.activeTab = 'live';
      render();
      showToast('Sitzung geleert. Bereit für den nächsten Vortrag.');
      break;
    }

    // ---- Editor & Vorlagenverwaltung ----
    case 'use-template': {
      const tpl = getAllTemplates().find((t) => t.id === target.dataset.templateId);
      if (tpl) {
        applyTemplate(tpl, false);
        render();
        showToast(`Vorlage „${tpl.title}“ aktiviert.`);
      }
      break;
    }

    case 'duplicate-template': {
      const tpl = getAllTemplates().find((t) => t.id === target.dataset.templateId);
      if (tpl) {
        const clone = sanitizeTemplateForPersistence(tpl);
        clone.id = `custom-${Date.now()}`;
        clone.title = `${tpl.title} (Kopie)`;
        state.editorDraft = clone;
        state.shareLinkOutput = '';
        render();
      }
      break;
    }

    case 'edit-custom-template': {
      const tpl = state.customTemplates.find((t) => t.id === target.dataset.templateId);
      if (tpl) {
        state.editorDraft = sanitizeTemplateForPersistence(tpl);
        state.shareLinkOutput = '';
        render();
      }
      break;
    }

    case 'delete-custom-template': {
      const id = target.dataset.templateId;
      state.customTemplates = state.customTemplates.filter((t) => t.id !== id);
      const saveRes = saveCustomTemplates(state.customTemplates);
      state.storageWarning = saveRes.error;
      if (state.activeTemplate.id === id) {
        applyTemplate(state.builtInPresets[0], true);
      }
      if (state.editorDraft?.id === id) {
        state.editorDraft = null;
      }
      render();
      showToast('Eigene Vorlage gelöscht.');
      break;
    }

    case 'create-new-template': {
      state.editorDraft = {
        schemaVersion: 1,
        id: `custom-${Date.now()}`,
        title: 'Neue Bewertungsvorlage',
        subtitle: 'Eigene Vorlage',
        level: 'sek1',
        scaleMode: 3,
        addressForm: 'du',
        isPeerMode: false,
        groupMode: false,
        phases: [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }],
        criteria: [
          {
            id: `crit-${Date.now()}`,
            category: 'Inhalt & Struktur',
            label: 'Sachliche Richtigkeit & Aufbau',
            weight: 2,
            isCoreContent: true,
            sharedInGroup: false,
            feedback: createDefaultFeedbackSet('Sachliche Richtigkeit & Aufbau')
          }
        ]
      };
      render();
      break;
    }

    case 'cancel-editor': {
      state.editorDraft = null;
      render();
      break;
    }

    case 'add-criterion': {
      if (!state.editorDraft) break;
      const num = state.editorDraft.criteria.length + 1;
      const defaultLabel = `Neues Kriterium ${num}`;
      state.editorDraft.criteria.push({
        id: `crit-${Date.now()}-${num}`,
        category: 'Allgemein',
        label: defaultLabel,
        weight: 1,
        isCoreContent: false,
        sharedInGroup: false,
        feedback: createDefaultFeedbackSet(defaultLabel)
      });
      render();
      break;
    }

    case 'remove-criterion': {
      if (!state.editorDraft || state.editorDraft.criteria.length <= 1) break;
      const idx = Number(target.dataset.index);
      state.editorDraft.criteria.splice(idx, 1);
      render();
      break;
    }

    case 'move-criterion': {
      if (!state.editorDraft) break;
      const idx = Number(target.dataset.index);
      const dir = Number(target.dataset.dir);
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= state.editorDraft.criteria.length) break;
      const list = state.editorDraft.criteria;
      [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
      render();
      break;
    }

    case 'save-editor': {
      if (!state.editorDraft) break;
      const clean = sanitizeTemplateForPersistence(state.editorDraft);
      const existingIdx = state.customTemplates.findIndex((t) => t.id === clean.id);
      if (existingIdx >= 0) {
        state.customTemplates[existingIdx] = clean;
      } else {
        state.customTemplates = [...state.customTemplates, clean];
      }
      const saveRes = saveCustomTemplates(state.customTemplates);
      state.storageWarning = saveRes.error;
      state.editorDraft = null;
      applyTemplate(clean, true);
      state.activeTab = 'live';
      render();
      showToast(saveRes.ok ? 'Vorlage gespeichert und aktiviert.' : 'Vorlage für diese Sitzung aktiviert (Browserspeicher blockiert).', saveRes.ok ? 'success' : 'warning');
      break;
    }

    case 'export-json': {
      const toExport = state.customTemplates.length > 0 ? state.customTemplates : [state.activeTemplate];
      const json = exportTemplatesJson(toExport);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'curriculr-rubriken-vorlagen.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Vorlagen als JSON-Backup exportiert.');
      break;
    }

    case 'share-active-template': {
      const toShare = {
        ...state.activeTemplate,
        scaleMode: state.scaleMode,
        addressForm: state.addressForm,
        criteria: state.effectiveCriteria
      };
      encodeTemplateToHash(toShare)
        .then((hash) => {
          const baseUrl = window.location.href.split('#')[0];
          state.shareLinkOutput = `${baseUrl}${hash}`;
          render();
          showToast('Vorlagen-Link erzeugt.');
        })
        .catch(() => {
          showToast('Link-Kompression wird in diesem Browser nicht unterstützt. Bitte nutzen Sie den JSON-Export.', 'warning');
        });
      break;
    }

    case 'copy-share-link': {
      if (!state.shareLinkOutput) break;
      copyTextSyncStart(state.shareLinkOutput).then((res) => {
        showToast(res.ok ? 'Vorlagen-Link kopiert.' : 'Link konnte nicht kopiert werden.', res.ok ? 'success' : 'danger');
      });
      break;
    }

    case 'dismiss-hash-import': {
      state.pendingHashTemplate = null;
      if (window.location.hash.startsWith('#v1=')) {
        history.replaceState(null, '', window.location.href.split('#')[0]);
      }
      render();
      break;
    }

    case 'confirm-hash-import': {
      if (!state.pendingHashTemplate) break;
      const imported = sanitizeTemplateForPersistence(state.pendingHashTemplate);
      imported.id = `shared-${Date.now()}`;
      state.customTemplates = [...state.customTemplates, imported];
      const saveRes = saveCustomTemplates(state.customTemplates);
      state.storageWarning = saveRes.error;
      state.pendingHashTemplate = null;
      if (window.location.hash.startsWith('#v1=')) {
        history.replaceState(null, '', window.location.href.split('#')[0]);
      }
      applyTemplate(imported, false);
      render();
      showToast(`Vorlage „${imported.title}“ importiert.`);
      break;
    }

    default:
      break;
  }
}

function handleChange(event) {
  const target = event.target;
  const action = target.dataset.action;

  if (action === 'select-template') {
    const selected = getAllTemplates().find((t) => t.id === target.value);
    if (selected) {
      applyTemplate(selected, true);
      render();
    }
    return;
  }

  if (action === 'set-person-role') {
    const pid = target.dataset.personId;
    if (pid && state.personRoles[pid] !== undefined) {
      state.personRoles[pid] = target.value;
      render();
    }
    return;
  }

  if (action === 'toggle-reset-keep-context') {
    state.resetKeepCourseContext = Boolean(target.checked);
    return;
  }

  if (action === 'update-threshold') {
    const level = target.dataset.level === 'sek2' ? 'sek2' : 'sek1';
    const idx = Number(target.dataset.index);
    const val = Math.max(0, Math.min(100, Number(target.value) || 0));
    if (state.customThresholds[level]?.[idx]) {
      state.customThresholds[level][idx].minPercent = val;
      render();
    }
    return;
  }

  if (action === 'import-json') {
    const file = target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importTemplatesJson(String(reader.result || ''));
      if (!res.ok) {
        showToast(res.errors.join(' '), 'danger');
        return;
      }
      const importedWithIds = res.templates.map((t, i) => ({
        ...t,
        id: state.builtInPresets.some((b) => b.id === t.id) ? `${t.id}-import-${Date.now()}-${i}` : t.id
      }));
      const merged = [...state.customTemplates];
      for (const tpl of importedWithIds) {
        const idx = merged.findIndex((m) => m.id === tpl.id);
        if (idx >= 0) merged[idx] = tpl;
        else merged.push(tpl);
      }
      state.customTemplates = merged;
      const saveRes = saveCustomTemplates(merged);
      state.storageWarning = saveRes.error;
      render();
      showToast(`${importedWithIds.length} Vorlage(n) importiert.`);
    };
    reader.readAsText(file);
    return;
  }

  // Editor-Selects & Checkboxen
  if (state.editorDraft) {
    if (target.dataset.editorMeta === 'level') {
      state.editorDraft.level = target.value === 'sek2' ? 'sek2' : 'sek1';
      return;
    }
    if (target.dataset.editorMeta === 'scaleMode') {
      state.editorDraft.scaleMode = Number(target.value) === 4 ? 4 : 3;
      render();
      return;
    }
    if (target.dataset.editorMeta === 'twoPhases') {
      if (target.checked) {
        if (state.editorDraft.phases.length < 2) {
          state.editorDraft.phases.push({ id: 'qa', label: 'Phase 2: Fachgespräch', minSec: 300, maxSec: 480 });
        }
      } else {
        state.editorDraft.phases = [state.editorDraft.phases[0]];
      }
      render();
      return;
    }
    if (target.dataset.editorMeta === 'isPeerMode') {
      state.editorDraft.isPeerMode = Boolean(target.checked);
      return;
    }
    if (target.dataset.editorCrit !== undefined) {
      const idx = Number(target.dataset.editorCrit);
      const field = target.dataset.field;
      const crit = state.editorDraft.criteria[idx];
      if (!crit) return;
      if (field === 'weight') crit.weight = Number(target.value) || 1;
      if (field === 'isCoreContent') crit.isCoreContent = Boolean(target.checked);
      if (field === 'sharedInGroup') crit.sharedInGroup = Boolean(target.checked);
    }
  }
}

function handleInput(event) {
  const target = event.target;
  if (target.dataset.action === 'update-notes') {
    state.personNotes[state.activePersonId] = target.value;
    return;
  }
  if (target.dataset.action === 'ki-paste-input') {
    state.kiPasteText = target.value;
    return;
  }
  if (target.dataset.action === 'update-session-meta') {
    const key = target.dataset.metaKey;
    if (key === 'sessionTopic' || key === 'sessionSubject' || key === 'sessionClassGroup') {
      state[key] = target.value;
    }
    return;
  }

  if (!state.editorDraft) return;

  if (target.dataset.editorMeta === 'title') {
    state.editorDraft.title = target.value;
    return;
  }
  if (target.dataset.editorMeta === 'subtitle') {
    state.editorDraft.subtitle = target.value;
    return;
  }
  if (target.dataset.editorPhase) {
    const [phaseIdxStr, key] = target.dataset.editorPhase.split('-');
    const phase = state.editorDraft.phases[Number(phaseIdxStr)];
    if (phase) {
      phase[key] = Math.max(30, Number(target.value) || 30);
    }
    return;
  }
  if (target.dataset.editorCrit !== undefined) {
    const idx = Number(target.dataset.editorCrit);
    const field = target.dataset.field;
    const crit = state.editorDraft.criteria[idx];
    if (crit && (field === 'category' || field === 'label' || field === 'description')) {
      crit[field] = target.value;
    }
    return;
  }
  if (target.dataset.editorFb !== undefined) {
    const idx = Number(target.dataset.editorFb);
    const form = target.dataset.form;
    const level = target.dataset.level;
    const crit = state.editorDraft.criteria[idx];
    if (crit?.feedback?.[form]) {
      crit.feedback[form][level] = target.value;
    }
  }
}

appRoot.addEventListener('click', handleClick);
appRoot.addEventListener('change', handleChange);
appRoot.addEventListener('input', handleInput);

window.addEventListener('afterprint', () => {
  if (state.pendingClearA5AfterPrint) {
    state.pendingClearA5AfterPrint = false;
    state.a5Buffer = [];
    render();
    showToast('A5-Doppeldruck abgeschlossen – Auswahl geleert.');
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (state.helpDialogOpen) {
      state.helpDialogOpen = false;
      render();
    } else if (state.confirmResetOpen) {
      state.confirmResetOpen = false;
      render();
    } else if (state.pendingHashTemplate) {
      state.pendingHashTemplate = null;
      render();
    }
  }
});

async function checkInitialHash() {
  if (window.location.hash && window.location.hash.startsWith('#v1=')) {
    const res = await decodeTemplateFromHash(window.location.hash);
    if (res.ok) {
      state.pendingHashTemplate = res.template;
      render();
    } else {
      showToast(res.error, 'warning');
    }
  }
}

const colorSchemeMedia = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;
colorSchemeMedia?.addEventListener?.('change', () => {
  if (state.theme === null) {
    render();
  }
});

render();
checkInitialHash();
