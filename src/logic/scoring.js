/**
 * Bewertungsskalen, Gewichtung, Kerninhalts-Warnung und Lehrkraft-Notenspiegel.
 */

export const SCALE_DEFINITIONS = {
  3: [
    { value: 2, label: 'gelungen', shortLabel: 'gelungen', tone: 'success', symbol: '✓' },
    { value: 1, label: 'teilweise', shortLabel: 'teilweise', tone: 'warning', symbol: '◐' },
    { value: 0, label: 'noch nicht', shortLabel: 'noch nicht', tone: 'danger', symbol: '○' }
  ],
  4: [
    { value: 3, label: 'überzeugend', shortLabel: 'überzeugend', tone: 'success', symbol: '✓✓' },
    { value: 2, label: 'sicher', shortLabel: 'sicher', tone: 'marine', symbol: '✓' },
    { value: 1, label: 'teilweise', shortLabel: 'teilweise', tone: 'warning', symbol: '◐' },
    { value: 0, label: 'noch nicht', shortLabel: 'noch nicht', tone: 'danger', symbol: '○' }
  ]
};

export function getScaleOptions(scaleMode = 3) {
  return scaleMode === 4 ? SCALE_DEFINITIONS[4] : SCALE_DEFINITIONS[3];
}

export function getMaxRating(scaleMode = 3) {
  return scaleMode === 4 ? 3 : 2;
}

export function getScaleOptionLabel(scaleMode, value) {
  const options = getScaleOptions(scaleMode);
  const found = options.find((opt) => opt.value === value);
  return found ? found.label : String(value);
}

/** Sitzungs-Gewichtung: liefert Kopien, Vorlagen bleiben unverändert. */
export function applyWeightOverrides(criteria, overrides = {}) {
  return criteria.map((c) => ([1, 2, 3].includes(overrides[c.id]) ? { ...c, weight: overrides[c.id] } : c));
}

/**
 * Standard-Schwellenwerte (Mindestprozentwert für die jeweilige Note / Punkte).
 */
export function getDefaultThresholds(level = 'sek1') {
  if (level === 'sek2') {
    return [
      { grade: '15 Punkte (1+)', short: '15 P.', minPercent: 95 },
      { grade: '14 Punkte (1)', short: '14 P.', minPercent: 90 },
      { grade: '13 Punkte (1-)', short: '13 P.', minPercent: 85 },
      { grade: '12 Punkte (2+)', short: '12 P.', minPercent: 80 },
      { grade: '11 Punkte (2)', short: '11 P.', minPercent: 75 },
      { grade: '10 Punkte (2-)', short: '10 P.', minPercent: 70 },
      { grade: '9 Punkte (3+)', short: '9 P.', minPercent: 65 },
      { grade: '8 Punkte (3)', short: '8 P.', minPercent: 60 },
      { grade: '7 Punkte (3-)', short: '7 P.', minPercent: 55 },
      { grade: '6 Punkte (4+)', short: '6 P.', minPercent: 50 },
      { grade: '5 Punkte (4)', short: '5 P.', minPercent: 45 },
      { grade: '4 Punkte (4-)', short: '4 P.', minPercent: 40 },
      { grade: '3 Punkte (5+)', short: '3 P.', minPercent: 33 },
      { grade: '2 Punkte (5)', short: '2 P.', minPercent: 27 },
      { grade: '1 Punkt (5-)', short: '1 P.', minPercent: 20 },
      { grade: '0 Punkte (6)', short: '0 P.', minPercent: 0 }
    ];
  }

  return [
    { grade: 'Note 1 (sehr gut)', short: 'Note 1', minPercent: 87.5 },
    { grade: 'Note 2 (gut)', short: 'Note 2', minPercent: 75 },
    { grade: 'Note 3 (befriedigend)', short: 'Note 3', minPercent: 60 },
    { grade: 'Note 4 (ausreichend)', short: 'Note 4', minPercent: 45 },
    { grade: 'Note 5 (mangelhaft)', short: 'Note 5', minPercent: 25 },
    { grade: 'Note 6 (ungenügend)', short: 'Note 6', minPercent: 0 }
  ];
}

export function getGradeProposal(percentage, level = 'sek1', customThresholds = null) {
  if (percentage === null || Number.isNaN(percentage)) {
    return null;
  }
  const thresholds = Array.isArray(customThresholds) && customThresholds.length > 0
    ? [...customThresholds].sort((a, b) => b.minPercent - a.minPercent)
    : getDefaultThresholds(level);

  for (const row of thresholds) {
    if (percentage >= row.minPercent) {
      return row;
    }
  }
  return thresholds[thresholds.length - 1];
}

/**
 * Berechnet Gesamtpunktzahl, gewichteten Prozentwert, Phasen-Teilwerte,
 * optionale Fremdsprachen-Gewichtung (60 % Sprache / 40 % Inhalt) sowie Kerninhalts-Warnungen.
 */
export function calculateScore(criteria, ratings = {}, options = {}) {
  const scaleMode = options.scaleMode === 4 ? 4 : 3;
  const maxPerCriterion = getMaxRating(scaleMode);
  const phaseWeightRatio = options.phaseWeightRatio || null; // '1:1' | '2:1' | null
  const languageRatioMode = Boolean(options.languageRatioMode);

  let earnedPoints = 0;
  let possiblePoints = 0;
  const ratedCriteria = [];
  const unratedCriteria = [];

  const phaseBuckets = {};
  let langEarned = 0;
  let langPossible = 0;
  let contentEarned = 0;
  let contentPossible = 0;

  let coreEarned = 0;
  let corePossible = 0;
  const zeroCoreCriteria = [];
  const lowCoreCriteria = [];

  for (const criterion of criteria) {
    const weight = Number(criterion.weight) || 1;
    const rawRating = ratings[criterion.id];
    const hasRating = typeof rawRating === 'number' && rawRating >= 0 && rawRating <= maxPerCriterion;

    if (!hasRating) {
      unratedCriteria.push(criterion);
      continue;
    }

    const earned = rawRating * weight;
    const possible = maxPerCriterion * weight;
    earnedPoints += earned;
    possiblePoints += possible;
    ratedCriteria.push({ criterion, rating: rawRating, earned, possible });

    if (criterion.phaseId) {
      if (!phaseBuckets[criterion.phaseId]) {
        phaseBuckets[criterion.phaseId] = { earned: 0, possible: 0 };
      }
      phaseBuckets[criterion.phaseId].earned += earned;
      phaseBuckets[criterion.phaseId].possible += possible;
    }

    if (criterion.domain === 'language') {
      langEarned += earned;
      langPossible += possible;
    } else {
      contentEarned += earned;
      contentPossible += possible;
    }

    if (criterion.isCoreContent) {
      coreEarned += earned;
      corePossible += possible;
      if (rawRating === 0) {
        zeroCoreCriteria.push(criterion);
      } else if (scaleMode === 4 && rawRating === 1) {
        lowCoreCriteria.push(criterion);
      }
    }
  }

  let percentage = possiblePoints > 0 ? (earnedPoints / possiblePoints) * 100 : null;
  let weightingNote = null;

  // Optionale 2-Phasen-Gewichtung (1:1 oder 2:1 zwischen Phase "talk" und Phase "qa")
  const talkBucket = phaseBuckets.talk;
  const qaBucket = phaseBuckets.qa;
  if (phaseWeightRatio && talkBucket?.possible > 0 && qaBucket?.possible > 0) {
    const talkPct = (talkBucket.earned / talkBucket.possible) * 100;
    const qaPct = (qaBucket.earned / qaBucket.possible) * 100;
    const talkFactor = phaseWeightRatio === '2:1' ? 2 : 1;
    const qaFactor = 1;
    percentage = (talkPct * talkFactor + qaPct * qaFactor) / (talkFactor + qaFactor);
    weightingNote = `Phasengewichtung ${phaseWeightRatio} (Vortrag ${Math.round(talkPct)}% · Fachgespräch ${Math.round(qaPct)}%)`;
  } else if (languageRatioMode && langPossible > 0 && contentPossible > 0) {
    // Optionale Fremdsprachen-Gewichtung: 60 % Sprache / 40 % Inhalt & Vortrag
    const langPct = (langEarned / langPossible) * 100;
    const contentPct = (contentEarned / contentPossible) * 100;
    percentage = langPct * 0.6 + contentPct * 0.4;
    weightingNote = `Sprachanteil 60 % (${Math.round(langPct)}%) · Inhalt/Vortrag 40 % (${Math.round(contentPct)}%)`;
  }

  const roundedPercent = percentage !== null ? Math.round(percentage * 10) / 10 : null;

  // Kerninhalts-Warnhinweis (nur für Lehrkraft-Ansicht!)
  const corePercent = corePossible > 0 ? (coreEarned / corePossible) * 100 : null;
  const severeCoreAverage = corePercent !== null && corePercent < 34;
  const triggered = zeroCoreCriteria.length > 0 || severeCoreAverage;

  const warningReasons = [];
  if (zeroCoreCriteria.length > 0) {
    warningReasons.push(
      `Fachliches Kernkriterium mit „noch nicht“ (0 Punkte) bewertet: ${zeroCoreCriteria.map((c) => c.label).join(', ')}.`
    );
  }
  if (severeCoreAverage && zeroCoreCriteria.length === 0) {
    warningReasons.push(
      `Durchschnitt der fachlichen Kernkriterien liegt bei nur ${Math.round(corePercent)}% – prüfe, ob Medien/Rhetorik fachliche Schwächen überdecken.`
    );
  }

  const phaseBreakdown = {};
  for (const [phaseId, bucket] of Object.entries(phaseBuckets)) {
    phaseBreakdown[phaseId] = {
      earnedPoints: bucket.earned,
      possiblePoints: bucket.possible,
      percentage: bucket.possible > 0 ? Math.round((bucket.earned / bucket.possible) * 1000) / 10 : null
    };
  }

  return {
    earnedPoints,
    possiblePoints,
    percentage: roundedPercent,
    ratedCount: ratedCriteria.length,
    unratedCriteria,
    ratedCriteria,
    phaseBreakdown,
    weightingNote,
    coreContentWarning: {
      triggered,
      corePercent: corePercent !== null ? Math.round(corePercent) : null,
      affectedCriteria: zeroCoreCriteria.length > 0 ? zeroCoreCriteria : lowCoreCriteria,
      reasons: warningReasons
    }
  };
}
