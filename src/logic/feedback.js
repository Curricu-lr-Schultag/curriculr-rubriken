/**
 * Synchroner, dreigliedriger Hattie-Feedback-Generator (Sek I & Sek II differenziert)
 * in Du/Sie-Form. Enthält strikt KEINE Noten und KEINE Lehrkraft-Warnhinweise.
 */

import { getMaxRating, getScaleOptionLabel } from './scoring.js';

function resolveFeedbackText(criterion, rating, addressForm) {
  const form = addressForm === 'sie' ? 'sie' : 'du';
  const map = criterion.feedback?.[form] || criterion.feedback?.du || {};
  const direct = map[String(rating)];
  if (direct) return direct;

  const fallbackKeys = ['3', '2', '1', '0'];
  for (const key of fallbackKeys) {
    if (map[key]) return map[key];
  }
  return criterion.label;
}

function buildSek2CategoryOverview(ratedEntries) {
  const buckets = new Map();
  for (const entry of ratedEntries) {
    const cat = entry.category || 'Allgemein';
    if (!buckets.has(cat)) {
      buckets.set(cat, { earned: 0, possible: 0 });
    }
    const b = buckets.get(cat);
    b.earned += entry.rating * entry.weight;
    b.possible += 3 * entry.weight;
  }

  const overview = [];
  for (const [category, b] of buckets.entries()) {
    if (b.possible <= 0) continue;
    const ratio = b.earned / b.possible;
    let filledDots = 1;
    let levelLabel = 'Grundlagen sichern';
    if (ratio >= 0.84) {
      filledDots = 4;
      levelLabel = 'überzeugend';
    } else if (ratio >= 0.58) {
      filledDots = 3;
      levelLabel = 'sicher';
    } else if (ratio >= 0.3) {
      filledDots = 2;
      levelLabel = 'ausbaufähig';
    }
    overview.push({
      category,
      filledDots,
      totalDots: 4,
      dotsString: '●'.repeat(filledDots) + '○'.repeat(4 - filledDots),
      levelLabel
    });
  }
  return overview;
}

/**
 * Erzeugt ein strukturiertes Feedback-Objekt synchron (ohne Note).
 */
export function buildFeedback(template, criteria, ratings = {}, options = {}) {
  const scaleMode = template.scaleMode === 4 ? 4 : 3;
  const maxPerCriterion = getMaxRating(scaleMode);
  const addressForm = options.addressForm === 'sie' ? 'sie' : 'du';
  const isPeerMode = Boolean(template.isPeerMode);
  const notes = typeof options.notes === 'string' ? options.notes.trim() : '';
  const durationLabel = typeof options.durationLabel === 'string' ? options.durationLabel.trim() : '';
  const personLabel = typeof options.personLabel === 'string' ? options.personLabel.trim() : '';
  const topic = typeof options.topic === 'string' ? options.topic.trim() : '';
  const subject = typeof options.subject === 'string' ? options.subject.trim() : '';
  const classGroup = typeof options.classGroup === 'string' ? options.classGroup.trim() : '';
  const scoreResult = options.scoreResult;

  const ratedEntries = [];
  const rawStrengths = [];
  const rawMiddleSteps = [];
  const rawNextSteps = [];
  const unrated = [];

  for (const criterion of criteria) {
    const rating = ratings[criterion.id];
    const hasRating = typeof rating === 'number' && rating >= 0 && rating <= maxPerCriterion;
    if (!hasRating) {
      unrated.push(criterion.label);
      continue;
    }

    const entry = {
      id: criterion.id,
      label: criterion.label,
      category: criterion.category || 'Allgemein',
      weight: Number(criterion.weight) || 1,
      isCoreContent: Boolean(criterion.isCoreContent),
      rating,
      ratingLabel: getScaleOptionLabel(scaleMode, rating),
      text: resolveFeedbackText(criterion, rating, addressForm)
    };
    ratedEntries.push(entry);

    if (isPeerMode) {
      if (rating >= 2) {
        rawStrengths.push(entry);
      } else {
        rawNextSteps.push(entry);
      }
    } else if (scaleMode === 4) {
      // Sek II (4-stufig): 3 = Besondere Stärken | 2 = Solide Basis | 1 & 0 = Nächste Entwicklungsschritte
      if (rating === 3) {
        rawStrengths.push(entry);
      } else if (rating === 2) {
        rawMiddleSteps.push(entry);
      } else {
        entry.priorityTag = rating === 0 ? 'Grundlage sichern' : 'Gezielt vertiefen';
        rawNextSteps.push(entry);
      }
    } else {
      // Sek I (3-stufig): 2 = Gut gelungen | 1 = Auf einem guten Weg | 0 = Nächster Schwerpunkt
      if (rating === 2) {
        rawStrengths.push(entry);
      } else if (rating === 1) {
        rawMiddleSteps.push(entry);
      } else {
        rawNextSteps.push(entry);
      }
    }
  }

  let strengths;
  let middleSteps = [];
  let nextSteps;
  const focusNextSteps = options.focusNextSteps !== false;
  const maxFocusSteps = scaleMode === 4 || template.level === 'sek2' ? 3 : 2;
  let totalNextStepsCount;
  let omittedNextStepsCount = 0;

  if (isPeerMode) {
    strengths = [...rawStrengths]
      .sort((a, b) => (b.rating - a.rating) || (b.weight - a.weight))
      .slice(0, 2);

    nextSteps = [...rawNextSteps]
      .sort((a, b) => (Number(b.isCoreContent) - Number(a.isCoreContent)) || (a.rating - b.rating) || (b.weight - a.weight))
      .slice(0, 1);
    totalNextStepsCount = rawNextSteps.length;
    omittedNextStepsCount = Math.max(0, rawNextSteps.length - nextSteps.length);
  } else {
    strengths = [...rawStrengths].sort((a, b) => (b.rating - a.rating) || (b.weight - a.weight));
    middleSteps = [...rawMiddleSteps].sort((a, b) => (b.weight - a.weight));
    const sortedNextSteps = [...rawNextSteps].sort(
      (a, b) => (Number(b.isCoreContent) - Number(a.isCoreContent)) || (a.rating - b.rating) || (b.weight - a.weight)
    );
    totalNextStepsCount = sortedNextSteps.length;
    if (focusNextSteps && sortedNextSteps.length > maxFocusSteps) {
      nextSteps = sortedNextSteps.slice(0, maxFocusSteps);
      omittedNextStepsCount = sortedNextSteps.length - maxFocusSteps;
    } else {
      nextSteps = sortedNextSteps;
    }
  }

  const isSek2Structure = !isPeerMode && scaleMode === 4;
  const categoryOverview = isSek2Structure ? buildSek2CategoryOverview(ratedEntries) : [];

  const headings = isPeerMode
    ? {
        strengths: 'Zwei Sterne – Das ist besonders gelungen',
        middleSteps: '',
        nextSteps: 'Ein Wunsch – Tipp für deinen nächsten Vortrag',
        unrated: 'Nicht bewertet',
        notes: 'Persönliche Notizen'
      }
    : isSek2Structure
      ? {
          strengths: 'Besondere Stärken (überzeugend)',
          middleSteps: 'Solide Basis (sicher erfüllt)',
          nextSteps: addressForm === 'sie'
            ? 'Ihre nächsten Entwicklungsschritte & Vertiefung'
            : 'Deine nächsten Entwicklungsschritte & Vertiefung',
          unrated: 'Nicht bewertet',
          notes: 'Kurze Beobachtungen'
        }
      : addressForm === 'sie'
        ? {
            strengths: 'Das ist Ihnen gut gelungen',
            middleSteps: 'Auf einem guten Weg – hier lohnt sich Feinschliff',
            nextSteps: 'Ihr nächster Schwerpunkt',
            unrated: 'Nicht bewertet',
            notes: 'Kurze Beobachtungen'
          }
        : {
            strengths: 'Das ist dir gut gelungen',
            middleSteps: 'Auf einem guten Weg – hier lohnt sich Feinschliff',
            nextSteps: 'Dein nächster Schwerpunkt',
            unrated: 'Nicht bewertet',
            notes: 'Kurze Beobachtungen'
          };

  const reflectionPrompt = isPeerMode
    ? ''
    : isSek2Structure
      ? 'Mein konkreter Schwerpunkt für die nächste Präsentation / das Kolloquium:'
      : addressForm === 'sie'
        ? 'Das nehme ich mir für meinen nächsten Vortrag vor:'
        : 'Das nehme ich mir für mein nächstes Referat vor:';

  const earned = scoreResult ? scoreResult.earnedPoints : 0;
  const possible = scoreResult ? scoreResult.possiblePoints : 0;
  const scoreSummary = possible > 0 ? `${earned} von ${possible} Punkten` : 'Noch keine Punkte vergeben';

  return {
    title: template.title,
    subtitle: template.subtitle || '',
    topic,
    subject,
    classGroup,
    personLabel,
    addressForm,
    scaleMode,
    isPeerMode,
    isSek2Structure,
    headings,
    categoryOverview,
    strengths,
    middleSteps,
    nextSteps,
    totalNextStepsCount,
    omittedNextStepsCount,
    unrated,
    notes,
    reflectionPrompt,
    durationLabel,
    scoreSummary
  };
}

/**
 * Formatiert das Feedback vollständig synchron als Klartext für die Zwischenablage.
 * Enthält ausdrücklich KEINE Noten und KEINE Lehrkraft-Warnungen.
 */
export function formatFeedbackPlainText(feedback) {
  const lines = [];
  const header = feedback.personLabel
    ? `${feedback.title} (${feedback.personLabel})`
    : feedback.title;

  lines.push(header);
  lines.push('='.repeat(Math.min(48, header.length)));

  const courseMeta = [feedback.subject, feedback.classGroup].filter(Boolean).join(' · ');
  if (courseMeta) {
    lines.push(`Fach / Klasse: ${courseMeta}`);
  }
  if (feedback.topic) {
    lines.push(`Thema: ${feedback.topic}`);
  }
  lines.push('');

  if (feedback.categoryOverview && feedback.categoryOverview.length > 0) {
    lines.push('Kompetenzbereiche:');
    for (const cat of feedback.categoryOverview) {
      lines.push(`• ${cat.category}: ${cat.dotsString} (${cat.levelLabel})`);
    }
    lines.push('');
  }

  if (feedback.strengths.length > 0) {
    lines.push(`${feedback.headings.strengths}:`);
    for (const item of feedback.strengths) {
      const catPrefix = feedback.isSek2Structure ? `[${item.category}] ` : '';
      lines.push(`• ${catPrefix}${item.label}: ${item.text}`);
    }
    lines.push('');
  }

  if (feedback.middleSteps && feedback.middleSteps.length > 0) {
    lines.push(`${feedback.headings.middleSteps}:`);
    for (const item of feedback.middleSteps) {
      const catPrefix = feedback.isSek2Structure ? `[${item.category}] ` : '';
      lines.push(`• ${catPrefix}${item.label}: ${item.text}`);
    }
    lines.push('');
  }

  if (feedback.nextSteps.length > 0) {
    lines.push(`${feedback.headings.nextSteps}:`);
    for (const item of feedback.nextSteps) {
      const tags = [];
      if (feedback.isSek2Structure) tags.push(item.category);
      if (item.priorityTag) tags.push(item.priorityTag);
      const prefix = tags.length > 0 ? `[${tags.join(' · ')}] ` : '';
      lines.push(`• ${prefix}${item.label}: ${item.text}`);
    }
    lines.push('');
  }

  if (feedback.unrated.length > 0) {
    lines.push(`${feedback.headings.unrated}: ${feedback.unrated.join(', ')}`);
    lines.push('');
  }

  if (feedback.notes) {
    lines.push(`${feedback.headings.notes}:`);
    lines.push(feedback.notes);
    lines.push('');
  }

  const metaParts = [];
  if (feedback.durationLabel) {
    metaParts.push(`Redezeit: ${feedback.durationLabel}`);
  }
  metaParts.push(`Punktestand: ${feedback.scoreSummary}`);
  lines.push(metaParts.join(' · '));

  return lines.join('\n').trim();
}
