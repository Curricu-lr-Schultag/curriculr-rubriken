import { icon } from './icons.js';
import { escapeHtml } from './escape.js';
import { getScaleOptions } from '../logic/scoring.js';
import {
  GROUP_PERSON_IDS,
  formatDuration,
  formatTargetRange,
  getPhaseElapsedMs,
  getPersonElapsedMs,
  getTotalElapsedMs,
  getTrafficLightStatus
} from '../logic/timer.js';

export const PERSON_ORDINAL_LABELS = {
  A: '1. Person',
  B: '2. Person',
  C: '3. Person',
  D: '4. Person'
};

export const PERSON_ROLE_OPTIONS = [
  '',
  'Einstieg',
  'Hauptteil',
  'Vertiefung',
  'Fazit',
  'Links',
  'Mitte',
  'Rechts'
];

export function formatPersonLabel(personId, personRoles = {}) {
  const base = PERSON_ORDINAL_LABELS[personId] || `Person ${personId}`;
  const role = personRoles?.[personId];
  return role ? `${base} · ${role}` : base;
}

export function countPersonIndividualProgress(state, personId) {
  const indivCriteria = state.effectiveCriteria.filter((c) => !c.sharedInGroup);
  const pMap = state.personRatings[personId] || {};
  const rated = indivCriteria.reduce((acc, c) => (typeof pMap[c.id] === 'number' ? acc + 1 : acc), 0);
  return { rated, total: indivCriteria.length };
}

export function renderTimerBar(state, now = Date.now()) {
  const { activeTemplate, timer, groupMode, groupCount, activePersonId, personRoles } = state;
  const phases = activeTemplate.phases || [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }];
  const activePhase = phases.find((p) => p.id === timer.activePhaseId) || phases[0];

  const activePhaseMs = getPhaseElapsedMs(timer, activePhase.id, now);
  const totalMs = getTotalElapsedMs(timer, now);
  const displayMs = phases.length > 1 ? activePhaseMs : totalMs;
  const traffic = getTrafficLightStatus(displayMs, activePhase.minSec, activePhase.maxSec);
  const targetText = formatTargetRange(activePhase.minSec, activePhase.maxSec);

  const scaleMaxSec = Math.max(activePhase.maxSec * 1.25, activePhase.maxSec + 60);
  const progressPct = Math.min(100, Math.max(0, ((displayMs / 1000) / scaleMaxSec) * 100));
  const zoneStartPct = Math.min(100, (activePhase.minSec / scaleMaxSec) * 100);
  const zoneWidthPct = Math.max(4, Math.min(100 - zoneStartPct, ((activePhase.maxSec - activePhase.minSec) / scaleMaxSec) * 100));

  const trafficClass = traffic.state === 'idle'
    ? ''
    : ` timer-traffic--${traffic.state}`;

  const trafficIcon = traffic.state === 'over'
    ? icon('alertTriangle', 16)
    : traffic.state === 'in-range'
      ? icon('check', 16)
      : icon('clock', 16);

  const phasePillsHtml = phases.length > 1
    ? `<div class="timer-phases" role="group" aria-label="Prüfungsphasen">
        ${phases.map((p) => {
          const pMs = getPhaseElapsedMs(timer, p.id, now);
          const isCurrent = p.id === activePhase.id;
          return `<button type="button" class="phase-pill" data-action="switch-phase" data-phase-id="${escapeHtml(p.id)}" aria-pressed="${isCurrent}">
            <span>${escapeHtml(p.label)}</span>
            <span class="phase-pill__time" data-timer-phase="${escapeHtml(p.id)}">${formatDuration(pMs)}</span>
          </button>`;
        }).join('')}
      </div>`
    : '';

  const controlsHtml = timer.status === 'idle'
    ? `<button type="button" class="cl-button btn-touch" data-action="timer-start">
        ${icon('play', 18)}
        <span>Start</span>
      </button>`
    : timer.status === 'running'
      ? `<button type="button" class="cl-button cl-button--secondary btn-touch" data-action="timer-pause">
          ${icon('pause', 18)}
          <span>Pause</span>
        </button>
        <button type="button" class="cl-button cl-button--danger btn-touch" data-action="timer-stop">
          ${icon('square', 18)}
          <span>Stopp</span>
        </button>`
      : timer.status === 'paused'
        ? `<button type="button" class="cl-button btn-touch" data-action="timer-resume">
            ${icon('play', 18)}
            <span>Weiter</span>
          </button>
          <button type="button" class="cl-button cl-button--danger btn-touch" data-action="timer-stop">
            ${icon('square', 18)}
            <span>Stopp</span>
          </button>`
        : `<button type="button" class="cl-button cl-button--secondary btn-touch" data-action="timer-resume">
            ${icon('play', 18)}
            <span>Weiter</span>
          </button>
          <button type="button" class="cl-button btn-touch" data-action="goto-result">
            ${icon('fileText', 18)}
            <span>Feedback ansehen</span>
          </button>`;

  const stickyGroupRow = groupMode && state.activeTab === 'live'
    ? `<div class="timer-group-row" role="tablist" aria-label="Sprechende Person wählen">
        ${GROUP_PERSON_IDS.slice(0, groupCount).map((pid) => {
          const isSelected = pid === activePersonId;
          const pMs = getPersonElapsedMs(timer, pid, now);
          const prog = countPersonIndividualProgress(state, pid);
          return `<button type="button" role="tab" aria-selected="${isSelected}" class="person-tab" data-action="switch-person" data-person-id="${pid}">
            <span>${escapeHtml(formatPersonLabel(pid, personRoles))}</span>
            <span class="person-tab__time" data-person-tab-time="${pid}">${formatDuration(pMs)}</span>
            <span class="person-tab__progress" data-person-tab-progress="${pid}">${prog.rated}/${prog.total}</span>
          </button>`;
        }).join('')}
      </div>`
    : '';

  return `
    <section class="timer-sticky cl-no-print" aria-label="Stoppuhr und Zielzeit">
      <div class="timer-sticky__inner">
        <div class="timer-sticky__top">
          <div class="timer-readout">
            <div class="timer-display" data-timer-display data-timer-state="${traffic.state}" data-timer-running="${timer.status === 'running'}">
              <div class="timer-display__main">
                <span class="timer-live-dot" aria-hidden="true"></span>
                <div class="timer-clock" data-timer-clock aria-live="off">${formatDuration(displayMs)}</div>
              </div>
              <div class="timer-progress" aria-hidden="true">
                <div class="timer-progress__zone" style="left:${zoneStartPct.toFixed(1)}%; width:${zoneWidthPct.toFixed(1)}%;"></div>
                <div class="timer-progress__fill" data-timer-progress-bar style="width:${progressPct.toFixed(1)}%;"></div>
              </div>
            </div>
            <div class="timer-badges">
              <div class="timer-traffic${trafficClass}" data-timer-traffic>
                ${trafficIcon}
                <span data-timer-traffic-text>${escapeHtml(timer.status === 'idle' ? 'Startet beim ersten Tipp' : traffic.label)}</span>
              </div>
              <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-timer-sr-status></div>
              <span class="cl-chip cl-chip--neutral timer-target">Zielzeit: ${escapeHtml(targetText)}</span>
              ${phases.length > 1 ? `<span class="cl-chip cl-chip--neutral">Gesamt: <strong data-timer-total>${formatDuration(totalMs)}</strong></span>` : ''}
            </div>
          </div>
          ${phasePillsHtml}
          <div class="timer-controls">
            ${controlsHtml}
          </div>
        </div>
        ${stickyGroupRow}
      </div>
    </section>
  `;
}

function renderCriteriaGroupBlocks(criteriaList, state) {
  const {
    scaleMode,
    groupMode,
    activePersonId,
    sharedRatings,
    personRatings,
    autoTimeCriteria,
    courseLevel,
    activeTemplate,
    personRoles
  } = state;

  const scaleOptions = getScaleOptions(scaleMode);
  const currentPersonRatings = personRatings[activePersonId] || {};
  const isPeerMode = Boolean(activeTemplate.isPeerMode);
  const isSek1 = activeTemplate.level === 'sek1' && !isPeerMode;

  const categoryOrder = [];
  const byCategory = new Map();
  for (const crit of criteriaList) {
    const cat = crit.category || 'Allgemein';
    if (!byCategory.has(cat)) {
      categoryOrder.push(cat);
      byCategory.set(cat, []);
    }
    byCategory.get(cat).push(crit);
  }

  return categoryOrder.map((cat) => {
    const items = byCategory.get(cat);
    const cards = items.map((crit) => {
      const isShared = groupMode && Boolean(crit.sharedInGroup);
      const activeRating = isShared ? sharedRatings[crit.id] : currentPersonRatings[crit.id];
      const activeOption = scaleOptions.find((o) => o.value === activeRating);
      const ratedToneAttr = activeOption ? ` data-rated-tone="${activeOption.tone}"` : '';
      const isAutoTime = Boolean(autoTimeCriteria[isShared ? 'shared' : activePersonId]?.[crit.id]);
      const isExtensionMuted = isSek1 && courseLevel === 'g-kurs' && Boolean(crit.extensionOnly);

      const weight = Number(crit.weight) || 1;
      const weightClass = weight >= 2 ? 'cl-chip cl-chip--weight' : 'cl-chip cl-chip--neutral';
      const badges = [
        `<span class="${weightClass}">${weight}×</span>`
      ];
      if (crit.isCoreContent) {
        badges.push(`<span class="cl-chip cl-chip--core">${icon('alertTriangle', 13)} Kernkriterium</span>`);
      }
      if (isSek1 && crit.extensionOnly) {
        badges.push(
          courseLevel === 'g-kurs'
            ? `<span class="cl-chip cl-chip--neutral">E-Kurs / optional</span>`
            : `<span class="cl-chip cl-chip--neutral">E-Kurs-Vertiefung</span>`
        );
      }
      if (groupMode) {
        badges.push(
          isShared
            ? `<span class="cl-chip cl-chip--neutral">Gemeinsam (alle)</span>`
            : `<span class="cl-chip cl-chip--neutral">${escapeHtml(formatPersonLabel(activePersonId, personRoles))}</span>`
        );
      }
      if (isAutoTime) {
        badges.push(`<span class="cl-chip cl-chip--neutral" data-auto-time-badge>Auto aus Zeit</span>`);
      }

      const buttons = scaleOptions.map((opt) => {
        const pressed = activeRating === opt.value;
        return `<button type="button" class="rating-btn rating-btn--${opt.tone}" data-action="rate" data-criterion-id="${escapeHtml(crit.id)}" data-value="${opt.value}" aria-pressed="${pressed}">
          <span aria-hidden="true">${opt.symbol}</span>
          <span>${escapeHtml(opt.label)}</span>
        </button>`;
      }).join('');

      return `
        <article class="cl-card criterion-card" data-criterion-card="${escapeHtml(crit.id)}"${ratedToneAttr}${isExtensionMuted ? ' data-extension-muted="true"' : ''}>
          <div class="criterion-card__info">
            <h3 class="criterion-card__title">${escapeHtml(crit.label)}</h3>
            ${crit.description ? `<p class="criterion-card__desc">${escapeHtml(crit.description)}</p>` : ''}
            <div class="criterion-card__badges">${badges.join('')}</div>
          </div>
          <div class="rating-group" role="group" aria-label="Bewertung für ${escapeHtml(crit.label)}">
            ${buttons}
          </div>
        </article>
      `;
    }).join('');

    return `
      <section class="category-section">
        <h2 class="category-heading">${escapeHtml(cat)}</h2>
        <div class="criteria-list">${cards}</div>
      </section>
    `;
  }).join('');
}

export function renderLiveView(state) {
  const {
    builtInPresets,
    customTemplates,
    activeTemplate,
    activeAddonIds,
    addons,
    scaleMode,
    addressForm,
    groupMode,
    groupCount,
    activePersonId,
    phaseWeightRatio,
    languageRatioMode,
    weightOverrides,
    weightsOpen,
    effectiveCriteria,
    sharedRatings,
    personRatings,
    personNotes,
    personRoles,
    courseLevel,
    setupCollapsed,
    sessionTopic,
    sessionSubject,
    sessionClassGroup
  } = state;

  const currentPersonRatings = personRatings[activePersonId] || {};
  const hasLanguageAddon = activeAddonIds.includes('addon-fremdsprachen');
  const hasTwoPhases = (activeTemplate.phases || []).length > 1;
  const isPeerMode = Boolean(activeTemplate.isPeerMode);
  const isSek1 = activeTemplate.level === 'sek1' && !isPeerMode;

  const ratedCount = effectiveCriteria.reduce((acc, crit) => {
    const isShared = groupMode && Boolean(crit.sharedInGroup);
    const val = isShared ? sharedRatings[crit.id] : currentPersonRatings[crit.id];
    return typeof val === 'number' ? acc + 1 : acc;
  }, 0);

  const builtInOptions = builtInPresets
    .map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === activeTemplate.id ? 'selected' : ''}>${escapeHtml(p.title)}${p.subtitle ? ` (${escapeHtml(p.subtitle)})` : ''}</option>`)
    .join('');

  const customOptions = customTemplates.length > 0
    ? `<optgroup label="Eigene Vorlagen">
        ${customTemplates.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === activeTemplate.id ? 'selected' : ''}>${escapeHtml(p.title)}${p.subtitle ? ` (${escapeHtml(p.subtitle)})` : ''}</option>`).join('')}
      </optgroup>`
    : '';

  const addonChips = addons.map((addon) => {
    const active = activeAddonIds.includes(addon.id);
    return `<button type="button" class="addon-chip" data-action="toggle-addon" data-addon-id="${escapeHtml(addon.id)}" aria-pressed="${active}">
      ${active ? icon('check', 16) : icon('plus', 16)}
      <span>${escapeHtml(addon.shortLabel)}</span>
    </button>`;
  }).join('');

  const summaryParts = [
    `${scaleMode}-stufig`,
    addressForm === 'sie' ? 'Sie-Form' : 'Du-Form',
    groupMode ? `Gruppe (${groupCount})` : 'Einzelvortrag'
  ];
  if (isSek1) {
    summaryParts.push(courseLevel === 'g-kurs' ? 'G-Kurs' : 'E-Kurs');
  }
  const activeAddonNames = addons
    .filter((a) => activeAddonIds.includes(a.id))
    .map((a) => `+${a.shortLabel}`);
  if (activeAddonNames.length > 0) {
    summaryParts.push(activeAddonNames.join(' '));
  }
  const weightsChanged = !isPeerMode && effectiveCriteria.some((c) => c.id in weightOverrides);
  if (weightsChanged) {
    summaryParts.push('Gewichtung angepasst');
  }
  const weightRows = effectiveCriteria.map((c) => `
    <div class="weight-row">
      <span>${escapeHtml(c.label)}</span>
      <div class="segmented" role="group" aria-label="Gewichtung für ${escapeHtml(c.label)}">
        ${[1, 2, 3].map((w) => `<button type="button" class="segmented__btn" data-action="set-weight" data-criterion-id="${escapeHtml(c.id)}" data-value="${w}" aria-pressed="${(Number(c.weight) || 1) === w}">${w}×</button>`).join('')}
      </div>
    </div>
  `).join('');
  const courseSummary = [sessionSubject.trim(), sessionClassGroup.trim()].filter(Boolean).join(' · ');
  if (courseSummary) {
    summaryParts.push(courseSummary);
  }
  if (sessionTopic.trim()) {
    summaryParts.push(`Thema: „${sessionTopic.trim()}“`);
  }

  const templateSelectHtml = `
          <div class="cl-field setup-primary">
            <label for="preset-select">Vortragssituation / Vorlage</label>
            <select id="preset-select" class="cl-select" data-action="select-template">
              <optgroup label="Eingebaute Situations-Presets">
                ${builtInOptions}
              </optgroup>
              ${customOptions}
            </select>
          </div>`;

  const setupSectionHtml = setupCollapsed
    ? `<section class="cl-card setup-compact" aria-label="Vorlage und Einstellungen">
        ${templateSelectHtml}
        <div class="setup-compact__summary">
          <strong>Einstellungen:</strong> ${escapeHtml(summaryParts.join(' · '))}
        </div>
        <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="toggle-setup">
          ${icon('sliders', 16)}
          <span>Einstellungen ändern</span>
        </button>
      </section>`
    : `<section class="cl-card setup-card" aria-label="Vorlage und Einstellungen">
        <div class="setup-grid">
          ${templateSelectHtml}

          <div class="meta-inputs-grid">
            <div class="cl-field">
              <label for="session-topic-input">Thema des Referats (optional)</label>
              <input
                id="session-topic-input"
                type="text"
                class="cl-input"
                data-action="update-session-meta"
                data-meta-key="sessionTopic"
                value="${escapeHtml(sessionTopic)}"
                placeholder="z. B. Ökosystem Wald, Weimarer Republik"
              />
            </div>
            <div class="cl-field">
              <label for="session-subject-input">Unterrichtsfach (optional)</label>
              <input
                id="session-subject-input"
                type="text"
                class="cl-input"
                data-action="update-session-meta"
                data-meta-key="sessionSubject"
                value="${escapeHtml(sessionSubject)}"
                placeholder="z. B. Biologie, Deutsch"
              />
            </div>
            <div class="cl-field">
              <label for="session-class-input">Klasse / Jahrgang (optional)</label>
              <input
                id="session-class-input"
                type="text"
                class="cl-input"
                data-action="update-session-meta"
                data-meta-key="sessionClassGroup"
                value="${escapeHtml(sessionClassGroup)}"
                placeholder="z. B. 8b, EF, Q1 GK"
              />
            </div>
          </div>

          <div class="setup-controls">
            ${!isPeerMode ? `
              <div class="cl-field">
                <label>Bewertungsskala (Sek I / II)</label>
                <div class="segmented" role="group" aria-label="Bewertungsskala">
                  <button type="button" class="segmented__btn" data-action="set-scale" data-scale="3" aria-pressed="${scaleMode === 3}">3-stufig</button>
                  <button type="button" class="segmented__btn" data-action="set-scale" data-scale="4" aria-pressed="${scaleMode === 4}">4-stufig</button>
                </div>
              </div>
            ` : ''}

            ${isSek1 ? `
              <div class="cl-field">
                <label>Anforderungsniveau (Gesamtschule)</label>
                <div class="segmented" role="group" aria-label="Anforderungsniveau">
                  <button type="button" class="segmented__btn" data-action="set-course-level" data-course-level="g-kurs" aria-pressed="${courseLevel === 'g-kurs'}">G-Kurs</button>
                  <button type="button" class="segmented__btn" data-action="set-course-level" data-course-level="e-kurs" aria-pressed="${courseLevel === 'e-kurs'}">E-Kurs</button>
                </div>
              </div>
            ` : ''}

            <div class="cl-field">
              <label>Anrede im Feedback</label>
              <div class="segmented" role="group" aria-label="Anrede">
                <button type="button" class="segmented__btn" data-action="set-address" data-address="du" aria-pressed="${addressForm === 'du'}">Du</button>
                <button type="button" class="segmented__btn" data-action="set-address" data-address="sie" aria-pressed="${addressForm === 'sie'}">Sie</button>
              </div>
            </div>

            <div class="cl-field">
              <label>Vortragsmodus</label>
              <div class="segmented" role="group" aria-label="Vortragsmodus">
                <button type="button" class="segmented__btn" data-action="toggle-group-mode" data-group="false" aria-pressed="${!groupMode}">Einzel</button>
                <button type="button" class="segmented__btn" data-action="toggle-group-mode" data-group="true" aria-pressed="${groupMode}">${icon('users', 16)} Gruppe</button>
              </div>
            </div>
          </div>
        </div>

        ${groupMode ? `
          <div class="addons-row">
            <span class="addons-row__label">Gruppengröße &amp; anonyme Positionen:</span>
            <div class="segmented" role="group" aria-label="Gruppengröße">
              ${[2, 3, 4].map((cnt) => `<button type="button" class="segmented__btn" data-action="set-group-count" data-count="${cnt}" aria-pressed="${groupCount === cnt}">${cnt} Pers.</button>`).join('')}
            </div>
            ${GROUP_PERSON_IDS.slice(0, groupCount).map((pid) => `
              <label class="role-select-chip">
                <span>${escapeHtml(PERSON_ORDINAL_LABELS[pid])}:</span>
                <select class="cl-select role-select" data-action="set-person-role" data-person-id="${pid}" aria-label="Position oder Rolle für ${escapeHtml(PERSON_ORDINAL_LABELS[pid])}">
                  ${PERSON_ROLE_OPTIONS.map((opt) => `<option value="${escapeHtml(opt)}" ${personRoles[pid] === opt ? 'selected' : ''}>${escapeHtml(opt || 'ohne Tag')}</option>`).join('')}
                </select>
              </label>
            `).join('')}
          </div>
        ` : ''}

        ${hasTwoPhases ? `
          <div class="addons-row">
            <span class="addons-row__label">Prüfungsgewichtung (Vortrag : Fachgespräch):</span>
            <button type="button" class="addon-chip" data-action="set-phase-ratio" data-ratio="1:1" aria-pressed="${phaseWeightRatio === '1:1'}">1 : 1 (gleichgewichtet)</button>
            <button type="button" class="addon-chip" data-action="set-phase-ratio" data-ratio="2:1" aria-pressed="${phaseWeightRatio === '2:1'}">2 : 1 (Vortrag doppelt)</button>
          </div>
        ` : ''}

        ${!isPeerMode ? `
          <div class="addons-row">
            <span class="addons-row__label">Fach-Add-ons:</span>
            ${addonChips}
            ${hasLanguageAddon ? `
              <button type="button" class="addon-chip" data-action="toggle-language-ratio" aria-pressed="${languageRatioMode}">
                ${languageRatioMode ? icon('check', 16) : icon('sliders', 16)}
                <span>60 % Sprache / 40 % Inhalt</span>
              </button>
            ` : ''}
          </div>
        ` : ''}

        ${!isPeerMode ? `
          <div class="addons-row">
            <button type="button" class="addon-chip" data-action="toggle-weights" aria-expanded="${weightsOpen}">
              ${icon('sliders', 16)}
              <span>${weightsOpen ? 'Gewichtung schließen' : 'Gewichtung anpassen'}</span>
            </button>
            ${weightsOpen ? `<button type="button" class="cl-button cl-button--secondary btn-touch" data-action="reset-weights" ${weightsChanged ? '' : 'disabled'}>Gewichtung zurücksetzen</button>
            <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="save-weighted" ${weightsChanged ? '' : 'disabled'}>${icon('save', 16)} Als eigene Vorlage speichern</button>` : ''}
          </div>
          ${weightsOpen ? `<div class="weight-list">${weightRows}</div>` : ''}
        ` : ''}

        <div class="toolbar-actions" style="justify-content:flex-end; padding-top:var(--cl-space-2); border-top:1px solid var(--cl-line);">
          <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="toggle-setup">Einstellungen einklappen</button>
        </div>
      </section>`;

  let criteriaBodyHtml;
  if (groupMode) {
    const individualCriteria = effectiveCriteria.filter((c) => !c.sharedInGroup);
    const sharedCriteria = effectiveCriteria.filter((c) => Boolean(c.sharedInGroup));
    criteriaBodyHtml = `
      <div class="group-section-banner">
        <strong>Individuelle Leistung · ${escapeHtml(formatPersonLabel(activePersonId, personRoles))}</strong>
        <span class="cl-field__hint">Bewertung gilt ausschließlich für die oben ausgewählte Person (§ 6 APO-SI / § 13 APO-GOSt).</span>
      </div>
      ${renderCriteriaGroupBlocks(individualCriteria, state)}
      <div class="group-section-banner group-section-banner--shared">
        <strong>Gemeinsame Gruppenleistung</strong>
        <span class="cl-field__hint">Gilt einmalig getippt für alle Gruppenmitglieder gemeinsam.</span>
      </div>
      ${renderCriteriaGroupBlocks(sharedCriteria, state)}
    `;
  } else {
    criteriaBodyHtml = renderCriteriaGroupBlocks(effectiveCriteria, state);
  }

  const currentNotes = personNotes[activePersonId] || '';

  return `
    <div class="view-header">
      <div>
        <h1 class="view-title">${escapeHtml(activeTemplate.title)}</h1>
        ${activeTemplate.subtitle ? `<p class="view-subtitle">${escapeHtml(activeTemplate.subtitle)}</p>` : ''}
      </div>
      <span class="cl-chip cl-chip--weight" data-progress-count aria-live="polite">${ratedCount} / ${effectiveCriteria.length} bewertet</span>
    </div>

    ${setupSectionHtml}

    ${criteriaBodyHtml}

    <section class="cl-card" aria-label="Live-Stichworte">
      <div class="cl-field">
        <label for="live-notes-input">
          Kurze Live-Stichworte${groupMode ? ` (${escapeHtml(formatPersonLabel(activePersonId, personRoles))})` : ''} – optional, werden nicht gespeichert
        </label>
        <textarea
          id="live-notes-input"
          class="cl-textarea"
          data-action="update-notes"
          placeholder="z. B. starkes Eingangsbeispiel, Grafik auf Folie 4 sehr klar erklärt … (keine Schülernamen eingeben)"
        >${escapeHtml(currentNotes)}</textarea>
        <span class="cl-field__hint">Datenschutz-Hinweis: Es gibt kein Namensfeld. Bewertungen und Stichworte verschwinden beim Schließen der Seite oder bei „Nächster Vortrag“ spurlos.</span>
      </div>
    </section>

    <div class="toolbar-row">
      <span class="cl-field__hint">Tipp: Erster Klick auf ein Kriterium startet die Stoppuhr automatisch. Erneutes Tippen wählt eine Stufe wieder ab.</span>
      <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="goto-result">
        ${icon('fileText', 18)}
        <span>Feedback &amp; Druck öffnen</span>
      </button>
    </div>
  `;
}
