import { icon } from './icons.js';
import { escapeHtml } from './escape.js';
import {
  GROUP_PERSON_IDS,
  formatDuration,
  getPhaseElapsedMs,
  getPersonElapsedMs,
  getTotalElapsedMs
} from '../logic/timer.js';
import { calculateScore, getDefaultThresholds, getGradeProposal } from '../logic/scoring.js';
import { buildFeedback } from '../logic/feedback.js';
import { formatPersonLabel } from './render-live.js';

export function buildMergedRatingsForPerson(state, personId) {
  const personMap = state.personRatings[personId] || {};
  if (!state.groupMode) {
    return personMap;
  }
  const merged = {};
  for (const crit of state.effectiveCriteria) {
    if (crit.sharedInGroup) {
      if (typeof state.sharedRatings[crit.id] === 'number') {
        merged[crit.id] = state.sharedRatings[crit.id];
      }
    } else if (typeof personMap[crit.id] === 'number') {
      merged[crit.id] = personMap[crit.id];
    }
  }
  return merged;
}

export function getGroupSpeakingMetrics(state, personId, now = Date.now()) {
  const { timer, groupCount } = state;
  const personIds = GROUP_PERSON_IDS.slice(0, groupCount);
  const personMs = getPersonElapsedMs(timer, personId, now);
  const totalGroupPersonsMs = personIds.reduce((sum, pid) => sum + getPersonElapsedMs(timer, pid, now), 0);
  const sharePercent = totalGroupPersonsMs > 0 ? Math.round((personMs / totalGroupPersonsMs) * 100) : null;
  return { personMs, totalGroupPersonsMs, sharePercent };
}

export function formatDurationLabelForPerson(state, personId, now = Date.now()) {
  const { activeTemplate, timer, groupMode } = state;
  const phases = activeTemplate.phases || [];

  if (groupMode) {
    const { personMs, totalGroupPersonsMs, sharePercent } = getGroupSpeakingMetrics(state, personId, now);
    const shareText = sharePercent !== null ? ` · ${sharePercent} % der Gruppenzeit` : '';
    return `${formatDuration(personMs)}${shareText} (Gruppe gesamt: ${formatDuration(totalGroupPersonsMs)})`;
  }

  if (phases.length > 1) {
    const parts = phases.map((p) => `${p.label}: ${formatDuration(getPhaseElapsedMs(timer, p.id, now))}`);
    parts.push(`Gesamt: ${formatDuration(getTotalElapsedMs(timer, now))}`);
    return parts.join(' · ');
  }

  return formatDuration(getTotalElapsedMs(timer, now));
}

function renderPersonPrintButtons(personId, a5Buffer) {
  return `
    <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="print-a4" data-person-id="${escapeHtml(personId)}">
      ${icon('printer', 18)}
      <span>A4 drucken</span>
    </button>
    <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="add-a5-buffer" data-person-id="${escapeHtml(personId)}" ${a5Buffer.length >= 2 ? 'disabled' : ''}>
      ${icon('plus', 18)}
      <span>Für A5-Doppeldruck merken (${a5Buffer.length}/2)</span>
    </button>
  `;
}

function renderSingleResultCard(state, personId, now) {
  const {
    activeTemplate,
    scaleMode,
    addressForm,
    groupMode,
    effectiveCriteria,
    phaseWeightRatio,
    languageRatioMode,
    personNotes,
    personRoles,
    a5Buffer,
    customThresholds,
    focusNextSteps,
    courseLevel,
    sessionTopic,
    sessionSubject,
    sessionClassGroup
  } = state;

  const ratings = buildMergedRatingsForPerson(state, personId);
  const scoreResult = calculateScore(effectiveCriteria, ratings, {
    scaleMode,
    phaseWeightRatio: (activeTemplate.phases || []).length > 1 ? phaseWeightRatio : null,
    languageRatioMode: languageRatioMode && state.activeAddonIds.includes('addon-fremdsprachen')
  });

  const durationLabel = formatDurationLabelForPerson(state, personId, now);
  const templateForFeedback = {
    ...activeTemplate,
    scaleMode
  };

  const feedback = buildFeedback(templateForFeedback, effectiveCriteria, ratings, {
    addressForm,
    notes: personNotes[personId] || '',
    durationLabel,
    personLabel: groupMode ? formatPersonLabel(personId, personRoles) : '',
    topic: sessionTopic,
    subject: sessionSubject,
    classGroup: sessionClassGroup,
    scoreResult,
    focusNextSteps
  });

  const level = activeTemplate.level === 'sek2' ? 'sek2' : 'sek1';
  const thresholds = customThresholds[level] || getDefaultThresholds(level);
  const gradeProposal = getGradeProposal(scoreResult.percentage, level, thresholds);
  const isSek1 = level === 'sek1' && !feedback.isPeerMode;

  const hasAnyRated = feedback.strengths.length > 0 || (feedback.middleSteps?.length || 0) > 0 || feedback.nextSteps.length > 0;

  const overviewHtml = feedback.categoryOverview && feedback.categoryOverview.length > 0
    ? `<div class="competence-overview" aria-label="Überblick über die Kompetenzbereiche">
        ${feedback.categoryOverview.map((cat) => `
          <div class="competence-pill">
            <span class="competence-pill__cat">${escapeHtml(cat.category)}</span>
            <span class="competence-dots" aria-hidden="true">${escapeHtml(cat.dotsString)}</span>
            <span class="competence-pill__level">${escapeHtml(cat.levelLabel)}</span>
          </div>
        `).join('')}
      </div>`
    : '';

  const formatItemMeta = (item, includePriority = false) => {
    const parts = [];
    if (feedback.isSek2Structure) {
      parts.push(`<span class="step-tag">${escapeHtml(item.category)}</span>`);
    }
    if (includePriority && item.priorityTag) {
      const tagClass = item.rating === 0 ? 'step-tag step-tag--core' : 'step-tag';
      parts.push(`<span class="${tagClass}">${escapeHtml(item.priorityTag)}</span>`);
    }
    return parts.length > 0 ? `${parts.join(' ')} ` : '';
  };

  const strengthsHtml = feedback.strengths.length > 0
    ? `<div class="feedback-block feedback-block--success">
        <h3 class="feedback-block__heading feedback-block__heading--success">
          ${icon(feedback.isPeerMode ? 'star' : 'check', 20)}
          <span>${escapeHtml(feedback.headings.strengths)}</span>
        </h3>
        <ul class="feedback-list">
          ${feedback.strengths.map((item) => `<li>${formatItemMeta(item)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
      </div>`
    : !hasAnyRated
      ? `<p class="cl-field__hint">Noch keine Kriterien bewertet.</p>`
      : '';

  const middleStepsHtml = feedback.middleSteps && feedback.middleSteps.length > 0
    ? `<div class="feedback-block feedback-block--marine">
        <h3 class="feedback-block__heading feedback-block__heading--marine">
          ${icon('check', 20)}
          <span>${escapeHtml(feedback.headings.middleSteps)}</span>
        </h3>
        <ul class="feedback-list">
          ${feedback.middleSteps.map((item) => `<li>${formatItemMeta(item)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const nextStepsHtml = feedback.nextSteps.length > 0
    ? `<div class="feedback-block feedback-block--warning">
        <h3 class="feedback-block__heading feedback-block__heading--warning">
          ${icon('compass', 20)}
          <span>${escapeHtml(feedback.headings.nextSteps)}</span>
        </h3>
        <ul class="feedback-list">
          ${feedback.nextSteps.map((item) => `<li>${formatItemMeta(item, true)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
        ${feedback.omittedNextStepsCount > 0 ? `<p class="cl-field__hint" style="margin:0;">Fokus auf die wichtigsten Entwicklungsschritte (+${feedback.omittedNextStepsCount} weitere im Modus „Alle Hinweise“).</p>` : ''}
      </div>`
    : '';

  const unratedHtml = feedback.unrated.length > 0
    ? `<div class="feedback-block">
        <p class="cl-field__hint"><strong>${escapeHtml(feedback.headings.unrated)}:</strong> ${escapeHtml(feedback.unrated.join(', '))}</p>
      </div>`
    : '';

  const notesHtml = feedback.notes
    ? `<div class="feedback-block">
        <h3 class="feedback-block__heading">${icon('fileText', 18)} <span>${escapeHtml(feedback.headings.notes)}</span></h3>
        <p>${escapeHtml(feedback.notes).replace(/\n/g, '<br>')}</p>
      </div>`
    : '';


  const coreWarningHtml = scoreResult.coreContentWarning.triggered
    ? `<div class="cl-toast cl-toast--danger" role="alert">
        ${icon('alertTriangle', 20)}
        <div>
          <strong>Inhalts-Warnhinweis (nur Lehrkraft-Ansicht):</strong>
          ${scoreResult.coreContentWarning.reasons.map((r) => `<div>${escapeHtml(r)}</div>`).join('')}
        </div>
      </div>`
    : '';

  let groupBalanceWarningHtml = '';
  if (groupMode) {
    const { totalGroupPersonsMs, sharePercent } = getGroupSpeakingMetrics(state, personId, now);
    if (totalGroupPersonsMs >= 60000 && sharePercent !== null && (sharePercent < 15 || sharePercent > 60)) {
      groupBalanceWarningHtml = `<div class="cl-toast cl-toast--warning" role="status">
        ${icon('users', 20)}
        <div>
          <strong>Hinweis Redeanteil (${escapeHtml(formatPersonLabel(personId, personRoles))}):</strong>
          Anteil an der Gruppenredezeit beträgt ${sharePercent} % (${sharePercent < 15 ? 'sehr geringer Eigenanteil' : 'sehr dominanter Redeanteil'}).
        </div>
      </div>`;
    }
  }

  const thresholdRows = thresholds.map((row, idx) => `
    <tr>
      <td>${escapeHtml(row.grade)}</td>
      <td>
        <input
          type="number"
          min="0"
          max="100"
          step="0.5"
          class="cl-input threshold-input"
          data-action="update-threshold"
          data-level="${level}"
          data-index="${idx}"
          value="${row.minPercent}"
          aria-label="Mindestprozent für ${escapeHtml(row.grade)}"
        /> %
      </td>
    </tr>
  `).join('');

  const courseParts = [feedback.subject, feedback.classGroup].filter(Boolean);
  const contextParts = [];
  if (courseParts.length > 0) contextParts.push(courseParts.join(' · '));
  if (feedback.topic) contextParts.push(`Thema: „${feedback.topic}“`);
  const contextLine = contextParts.join(' · ');

  return `
    <article class="cl-card feedback-card" aria-label="Feedback ${groupMode ? escapeHtml(formatPersonLabel(personId, personRoles)) : ''}">
      <div class="feedback-header">
        <div>
          <h2 class="feedback-title">${escapeHtml(feedback.title)}${feedback.personLabel ? ` · ${escapeHtml(feedback.personLabel)}` : ''}</h2>
          ${feedback.subtitle ? `<p class="feedback-subtitle">${escapeHtml(feedback.subtitle)}</p>` : ''}
          ${contextLine ? `<p class="feedback-context">${escapeHtml(contextLine)}</p>` : ''}
        </div>
        <div class="toolbar-actions cl-no-print">
          <button type="button" class="cl-button ${groupMode ? 'cl-button--secondary' : ''} btn-touch" data-action="copy-feedback" data-person-id="${escapeHtml(personId)}">
            ${icon('copy', 18)}
            <span>Feedback kopieren</span>
          </button>
          ${groupMode ? renderPersonPrintButtons(personId, a5Buffer) : ''}
        </div>
      </div>

      ${overviewHtml}
      ${strengthsHtml}
      ${middleStepsHtml}
      ${nextStepsHtml}
      ${unratedHtml}
      ${notesHtml}

      <div class="feedback-meta">
        <span>Redezeit: <strong>${escapeHtml(feedback.durationLabel)}</strong></span>
        <span>Punktestand: <strong>${escapeHtml(feedback.scoreSummary)}</strong></span>
      </div>
    </article>

    ${!feedback.isPeerMode ? `
      <details class="teacher-panel cl-no-print no-print">
        <summary class="teacher-panel__summary">
          <span>${icon('sliders', 18)} Lehrkraft-Notenspiegel &amp; Orientierung (wird weder gedruckt noch kopiert)${groupMode ? ` · ${escapeHtml(formatPersonLabel(personId, personRoles))}` : ''}</span>
          ${icon('chevronDown', 18)}
        </summary>
        <div class="teacher-panel__body">
          ${coreWarningHtml}
          ${groupBalanceWarningHtml}

          <div class="teacher-score-grid">
            <div class="stat-box">
              <div class="stat-box__label">Erreichte Punkte</div>
              <div class="stat-box__value">${scoreResult.earnedPoints} / ${scoreResult.possiblePoints}</div>
            </div>
            <div class="stat-box">
              <div class="stat-box__label">Gewichteter Prozentwert</div>
              <div class="stat-box__value">${scoreResult.percentage !== null ? `${scoreResult.percentage} %` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="stat-box__label">Unverbindlicher Orientierungsvorschlag</div>
              <div class="stat-box__value">${gradeProposal ? escapeHtml(gradeProposal.grade) : '—'}</div>
            </div>
          </div>

          ${isSek1 ? `<p class="cl-field__hint">Anforderungsniveau Gesamtschule NRW: <strong>${courseLevel === 'g-kurs' ? 'Basis (G-Kurs)' : 'Erweitert (E-Kurs)'}</strong></p>` : ''}
          ${scoreResult.weightingNote ? `<p class="cl-field__hint">${escapeHtml(scoreResult.weightingNote)}</p>` : ''}

          <details>
            <summary class="cl-field__hint" style="cursor:pointer; font-weight:600;">Notenschlüssel für diese Sitzung anpassen (${level === 'sek2' ? 'Sek II: 0–15 Punkte' : 'Sek I: Noten 1–6'})</summary>
            <div style="margin-top: var(--cl-space-3); overflow-x: auto;">
              <table class="threshold-table">
                <thead>
                  <tr>
                    <th>Note / Punkte</th>
                    <th>Ab Prozent</th>
                  </tr>
                </thead>
                <tbody>${thresholdRows}</tbody>
              </table>
            </div>
          </details>
        </div>
      </details>
    ` : ''}
  `;
}

export function renderResultView(state, now = Date.now()) {
  const { addressForm, groupMode, groupCount, a5Buffer, activeTemplate, focusNextSteps } = state;
  const personIds = groupMode ? GROUP_PERSON_IDS.slice(0, groupCount) : ['A'];
  const isPeerMode = Boolean(activeTemplate.isPeerMode);

  const cardsHtml = personIds.map((pid) => renderSingleResultCard(state, pid, now)).join('');

  return `
    <div class="view-header cl-no-print">
      <div>
        <h1 class="view-title">Feedback &amp; Druck</h1>
        <p class="view-subtitle">${escapeHtml(activeTemplate.title)}${activeTemplate.subtitle ? ` · ${escapeHtml(activeTemplate.subtitle)}` : ''}</p>
      </div>
      <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="switch-tab" data-tab="live">
        ${icon('clock', 16)}
        <span>Zurück zur Live-Bewertung</span>
      </button>
    </div>

    <section class="cl-card setup-card cl-no-print">
      <div class="toolbar-row">
        <div class="toolbar-actions">
          <div class="segmented" role="group" aria-label="Anrede umschalten">
            <button type="button" class="segmented__btn" data-action="set-address" data-address="du" aria-pressed="${addressForm === 'du'}">Anrede: Du</button>
            <button type="button" class="segmented__btn" data-action="set-address" data-address="sie" aria-pressed="${addressForm === 'sie'}">Anrede: Sie</button>
          </div>
          ${!isPeerMode ? `
            <div class="segmented" role="group" aria-label="Umfang der nächsten Schritte">
              <button type="button" class="segmented__btn" data-action="toggle-focus-steps" data-focus="true" aria-pressed="${focusNextSteps}">Fokus: Top 2–3 Schritte</button>
              <button type="button" class="segmented__btn" data-action="toggle-focus-steps" data-focus="false" aria-pressed="${!focusNextSteps}">Alle Hinweise</button>
            </div>
          ` : ''}
        </div>

        <div class="toolbar-actions">
          ${!groupMode ? renderPersonPrintButtons('A', a5Buffer) : ''}
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="print-feedup">
            ${icon('fileText', 18)}
            <span>Leeren Kriterienbogen drucken (Feed Up)</span>
          </button>
          <button type="button" class="cl-button cl-button--secondary btn-touch" data-action="print-a5-batch" ${a5Buffer.length === 0 ? 'disabled' : ''}>
            ${icon('printer', 18)}
            <span>A5-Doppeldruck drucken (${a5Buffer.length}/2)</span>
          </button>
          ${a5Buffer.length > 0 ? `
            <button type="button" class="cl-button cl-button--quiet btn-touch" data-action="clear-a5-buffer">
              ${icon('trash', 18)}
              <span>A5-Auswahl leeren</span>
            </button>
          ` : ''}
        </div>
      </div>

      <p class="cl-field__hint" style="margin:0;">
        Datenschutz: Beim Drucken erscheint statt eines digitalen Namensfeldes eine analoge Schreiblinie (<code>Name: _____________________   Datum: __________</code>). Auf A5 stehen höchstens zwei Hinweise je Abschnitt, auf A4 alle. Der A5-Doppeldruck merkt sich bis zu 2 Bögen nur bis zum Ausdrucken oder Schließen der Seite – nichts wird dauerhaft gespeichert.
      </p>
    </section>

    ${cardsHtml}
  `;
}
