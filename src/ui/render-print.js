import { escapeHtml } from './escape.js';
import { formatTargetRange } from '../logic/timer.js';
import { version } from '../../package.json';

// shortcut: sehr lange Stichworte können A5 noch auf 2 Seiten schieben, dann Notizen auf A5 kürzen
const A5_MAX_ITEMS = 2;

function standLine() {
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `Stand: ${date} · Rubriken ${version}`;
}

function renderFeedbackSheetHtml(feedback, compact = false) {
  const formatPrintItemMeta = (item, includePriority = false) => {
    const tags = [];
    if (!compact && feedback.isSek2Structure) tags.push(item.category);
    if (includePriority && item.priorityTag) tags.push(item.priorityTag);
    return tags.length > 0 ? `[${escapeHtml(tags.join(' · '))}] ` : '';
  };
  const fit = (items) => (compact ? items.slice(0, A5_MAX_ITEMS) : items);

  const overviewHtml = !compact && feedback.categoryOverview && feedback.categoryOverview.length > 0
    ? `<div class="print-section">
        <div class="print-competence-grid">
          ${feedback.categoryOverview.map((cat) => `
            <div class="print-competence-box">
              <div class="print-competence-box__cat">${escapeHtml(cat.category)}</div>
              <div class="print-competence-box__val">${escapeHtml(cat.dotsString)} <span>${escapeHtml(cat.levelLabel)}</span></div>
            </div>
          `).join('')}
        </div>
      </div>`
    : '';

  const strengthsHtml = feedback.strengths.length > 0
    ? `<div class="print-section">
        <h3 class="print-section__title print-section__title--success">${escapeHtml(feedback.headings.strengths)}</h3>
        <ul class="print-list">
          ${fit(feedback.strengths).map((item) => `<li>${formatPrintItemMeta(item)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const middleStepsHtml = feedback.middleSteps && feedback.middleSteps.length > 0
    ? `<div class="print-section">
        <h3 class="print-section__title print-section__title--middle">${escapeHtml(feedback.headings.middleSteps)}</h3>
        <ul class="print-list">
          ${fit(feedback.middleSteps).map((item) => `<li>${formatPrintItemMeta(item)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const nextStepsHtml = feedback.nextSteps.length > 0
    ? `<div class="print-section">
        <h3 class="print-section__title print-section__title--step">${escapeHtml(feedback.headings.nextSteps)}</h3>
        <ul class="print-list">
          ${fit(feedback.nextSteps).map((item) => `<li>${formatPrintItemMeta(item, true)}<strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const unratedHtml = !compact && feedback.unrated.length > 0
    ? `<div class="print-section">
        <p style="margin:0; font-size:8.8pt;"><strong>${escapeHtml(feedback.headings.unrated)}:</strong> ${escapeHtml(feedback.unrated.join(', '))}</p>
      </div>`
    : '';

  const notesHtml = feedback.notes
    ? `<div class="print-section">
        <div class="print-notes">
          <strong>${escapeHtml(feedback.headings.notes)}:</strong> ${escapeHtml(feedback.notes)}
        </div>
      </div>`
    : '';

  const reflectionHtml = feedback.reflectionPrompt
    ? `<div class="print-reflection">
        <div class="print-reflection__label">${escapeHtml(feedback.reflectionPrompt)}</div>
        <div class="print-reflection__line"></div>
        ${!compact ? '<div class="print-reflection__line"></div>' : ''}
      </div>`
    : '';

  const courseParts = [feedback.subject, feedback.classGroup].filter(Boolean);
  const contextParts = [];
  if (courseParts.length > 0) contextParts.push(courseParts.join(' · '));
  if (feedback.topic) contextParts.push(`Thema: ${feedback.topic}`);
  const contextText = contextParts.join(' · ');

  return `
    <article class="print-sheet">
      <header class="print-sheet__header">
        <div>
          <div class="print-sheet__brand">Curricu:lr Rubriken · Rückmeldung</div>
          <h2 class="print-sheet__title">${escapeHtml(feedback.title)}${feedback.personLabel ? ` (${escapeHtml(feedback.personLabel)})` : ''}</h2>
          ${feedback.subtitle ? `<p class="print-sheet__subtitle">${escapeHtml(feedback.subtitle)}</p>` : ''}
          ${contextText ? `<p class="print-sheet__subtitle" style="color:var(--cl-ink-900); font-weight:600; margin-top:2pt;">${escapeHtml(contextText)}</p>` : ''}
        </div>
      </header>

      <div class="print-sheet__analog-line">
        Name: _____________________________ &nbsp;&nbsp;&nbsp; Datum: ______________
      </div>

      ${overviewHtml}
      ${strengthsHtml}
      ${middleStepsHtml}
      ${nextStepsHtml}
      ${unratedHtml}
      ${notesHtml}
      ${reflectionHtml}

      <footer class="print-meta-bar">
        <span>Redezeit: ${escapeHtml(feedback.durationLabel || '—')}</span>
        <span>Punktestand: ${escapeHtml(feedback.scoreSummary)}</span>
        <span class="print-stand">${standLine()}</span>
      </footer>
    </article>
  `;
}

export function renderPrintA4(feedback) {
  return `
    <div class="print-page">
      ${renderFeedbackSheetHtml(feedback, false)}
    </div>
  `;
}

export function renderPrintA5Batch(feedbackList) {
  const first = feedbackList[0];
  const second = feedbackList[1];

  return `
    <div class="print-page print-a5-stack">
      ${first ? `<div class="print-a5-slot">${renderFeedbackSheetHtml(first, true)}</div>` : ''}
      ${second ? `<div class="print-cut-line"><span>Schnittlinie</span></div><div class="print-a5-slot">${renderFeedbackSheetHtml(second, true)}</div>` : ''}
    </div>
  `;
}

export function renderPrintFeedUp(template, criteria, scaleMode, options = {}) {
  const phases = template.phases || [];
  const phaseSummary = phases
    .map((p) => `${p.label}: ${formatTargetRange(p.minSec, p.maxSec)}`)
    .join(' · ');

  const scaleLegend = scaleMode === 4
    ? 'Bewertungsstufen: überzeugend (3 P.) · sicher (2 P.) · teilweise (1 P.) · noch nicht (0 P.)'
    : 'Bewertungsstufen: gelungen (2 P.) · teilweise (1 P.) · noch nicht (0 P.)';

  const isSek1 = template.level === 'sek1' && !template.isPeerMode;
  const courseLevel = options.courseLevel === 'g-kurs' ? 'Basis (G-Kurs)' : 'Erweitert (E-Kurs)';

  const rows = criteria.map((c) => {
    const indicator = c.description || '';
    const tags = [];
    if (c.isCoreContent) tags.push('Kernkriterium');
    if (isSek1 && c.extensionOnly) tags.push('E-Kurs / optional');

    return `
      <tr>
        <td>${escapeHtml(c.category || 'Allgemein')}</td>
        <td>
          <strong>${escapeHtml(c.label)}</strong>
          ${tags.length > 0 ? ` <span>(${escapeHtml(tags.join(' · '))})</span>` : ''}
          ${indicator ? `<div style="font-size:8.2pt; color:var(--cl-ink-500); margin-top:2pt;">Zielbild: ${escapeHtml(indicator)}</div>` : ''}
        </td>
        <td style="white-space:nowrap;">${Number(c.weight) || 1}×</td>
        <td style="white-space:nowrap;"><span class="print-checkbox"></span> Vorbereitet</td>
      </tr>
    `;
  }).join('');

  const topic = typeof options.topic === 'string' ? options.topic.trim() : '';
  const subject = typeof options.subject === 'string' ? options.subject.trim() : '';
  const classGroup = typeof options.classGroup === 'string' ? options.classGroup.trim() : '';
  const courseParts = [subject, classGroup].filter(Boolean);
  const contextParts = [];
  if (courseParts.length > 0) contextParts.push(courseParts.join(' · '));
  if (topic) contextParts.push(`Thema: ${topic}`);
  const contextText = contextParts.join(' · ');

  return `
    <div class="print-page">
      <article class="print-sheet">
        <header class="print-sheet__header">
          <div>
            <div class="print-sheet__brand">Curricu:lr Rubriken · Kriterienbogen zur Vorbereitung (Feed Up)</div>
            <h2 class="print-sheet__title">${escapeHtml(template.title)}</h2>
            ${template.subtitle ? `<p class="print-sheet__subtitle">${escapeHtml(template.subtitle)}</p>` : ''}
            ${contextText ? `<p class="print-sheet__subtitle" style="color:var(--cl-ink-900); font-weight:600; margin-top:2pt;">${escapeHtml(contextText)}</p>` : ''}
          </div>
        </header>

        <div class="print-sheet__analog-line">
          Name: _____________________________ &nbsp;&nbsp;&nbsp; ${topic ? 'Datum: ______________________' : 'Thema / Datum: ______________________'}
        </div>

        <p style="margin:0 0 6pt; font-size:9pt;">
          <strong>Zielzeit:</strong> ${escapeHtml(phaseSummary)}${isSek1 ? ` &nbsp;·&nbsp; <strong>Anforderungsniveau:</strong> ${escapeHtml(courseLevel)}` : ''}<br>
          <strong>${escapeHtml(scaleLegend)}</strong>
        </p>

        <table class="print-feedup-table">
          <thead>
            <tr>
              <th>Bereich</th>
              <th>Kriterium &amp; Zielbild</th>
              <th>Gewicht</th>
              <th>Selbstcheck</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
        <p class="print-stand">${standLine()}</p>
      </article>
    </div>
  `;
}
