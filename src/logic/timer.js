/**
 * Driftfreie Stoppuhr und 2-Phasen-/Gruppen-Timer auf Basis von Date.now().
 * Niemals seconds++ – alle Berechnungen nutzen Zeitstempel + akkumulierte Millisekunden.
 */

export const GROUP_PERSON_IDS = ['A', 'B', 'C', 'D'];

export function createTimerState(phases = [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }], activePersonId = 'A') {
  const safePhases = Array.isArray(phases) && phases.length > 0
    ? phases
    : [{ id: 'talk', label: 'Vortrag', minSec: 300, maxSec: 480 }];

  const phaseAccumulatedMs = {};
  for (const phase of safePhases) {
    phaseAccumulatedMs[phase.id] = 0;
  }

  const personAccumulatedMs = {};
  for (const pid of GROUP_PERSON_IDS) {
    personAccumulatedMs[pid] = 0;
  }

  return {
    status: 'idle', // 'idle' | 'running' | 'paused' | 'stopped'
    activePhaseId: safePhases[0].id,
    phaseStartedAt: null,
    phaseAccumulatedMs,
    activePersonId,
    personStartedAt: null,
    personAccumulatedMs
  };
}

function commitRunningElapsed(timer, now) {
  if (timer.status !== 'running') return timer;

  const phaseAccumulatedMs = { ...timer.phaseAccumulatedMs };
  if (timer.phaseStartedAt !== null) {
    const delta = Math.max(0, now - timer.phaseStartedAt);
    phaseAccumulatedMs[timer.activePhaseId] = (phaseAccumulatedMs[timer.activePhaseId] || 0) + delta;
  }

  const personAccumulatedMs = { ...timer.personAccumulatedMs };
  if (timer.personStartedAt !== null) {
    const delta = Math.max(0, now - timer.personStartedAt);
    personAccumulatedMs[timer.activePersonId] = (personAccumulatedMs[timer.activePersonId] || 0) + delta;
  }

  return {
    ...timer,
    phaseAccumulatedMs,
    phaseStartedAt: now,
    personAccumulatedMs,
    personStartedAt: now
  };
}

export function startTimer(timer, now = Date.now()) {
  if (timer.status === 'running') return timer;
  if (timer.status === 'stopped') return timer;
  return {
    ...timer,
    status: 'running',
    phaseStartedAt: now,
    personStartedAt: now
  };
}

export function pauseTimer(timer, now = Date.now()) {
  if (timer.status !== 'running') return timer;
  const committed = commitRunningElapsed(timer, now);
  return {
    ...committed,
    status: 'paused',
    phaseStartedAt: null,
    personStartedAt: null
  };
}

export function resumeTimer(timer, now = Date.now()) {
  if (timer.status !== 'paused' && timer.status !== 'stopped') return timer;
  return {
    ...timer,
    status: 'running',
    phaseStartedAt: now,
    personStartedAt: now
  };
}

export function stopTimer(timer, now = Date.now()) {
  const committed = timer.status === 'running' ? commitRunningElapsed(timer, now) : timer;
  return {
    ...committed,
    status: 'stopped',
    phaseStartedAt: null,
    personStartedAt: null
  };
}

export function switchPhase(timer, nextPhaseId, now = Date.now()) {
  if (!nextPhaseId || nextPhaseId === timer.activePhaseId) return timer;
  const committed = timer.status === 'running' ? commitRunningElapsed(timer, now) : timer;
  const phaseAccumulatedMs = {
    [nextPhaseId]: 0,
    ...committed.phaseAccumulatedMs
  };
  return {
    ...committed,
    activePhaseId: nextPhaseId,
    phaseAccumulatedMs,
    phaseStartedAt: committed.status === 'running' ? now : null
  };
}

export function switchPerson(timer, nextPersonId, now = Date.now()) {
  if (!nextPersonId || nextPersonId === timer.activePersonId) return timer;
  const committed = timer.status === 'running' ? commitRunningElapsed(timer, now) : timer;
  const personAccumulatedMs = {
    [nextPersonId]: 0,
    ...committed.personAccumulatedMs
  };
  return {
    ...committed,
    activePersonId: nextPersonId,
    personAccumulatedMs,
    personStartedAt: committed.status === 'running' ? now : null
  };
}

export function getPhaseElapsedMs(timer, phaseId, now = Date.now()) {
  const base = timer.phaseAccumulatedMs[phaseId] || 0;
  if (timer.status === 'running' && timer.activePhaseId === phaseId && timer.phaseStartedAt !== null) {
    return base + Math.max(0, now - timer.phaseStartedAt);
  }
  return base;
}

export function getTotalElapsedMs(timer, now = Date.now()) {
  let total = 0;
  for (const phaseId of Object.keys(timer.phaseAccumulatedMs)) {
    total += getPhaseElapsedMs(timer, phaseId, now);
  }
  return total;
}

export function getPersonElapsedMs(timer, personId, now = Date.now()) {
  const base = timer.personAccumulatedMs[personId] || 0;
  if (timer.status === 'running' && timer.activePersonId === personId && timer.personStartedAt !== null) {
    return base + Math.max(0, now - timer.personStartedAt);
  }
  return base;
}

/**
 * Bewertet die aktuelle Laufzeit relativ zum Zielkorridor [minSec, maxSec].
 * Gibt immer Zustand, Farbe-Semantik und Klartext zurück (Barrierefreiheit: nie nur Farbe).
 */
export function getTrafficLightStatus(elapsedMs, minSec, maxSec) {
  const elapsedSec = Math.floor(Math.max(0, elapsedMs) / 1000);
  if (elapsedMs <= 0) {
    return {
      state: 'idle',
      label: 'Bereit',
      shortLabel: 'Bereit'
    };
  }
  if (elapsedSec < minSec) {
    const remaining = minSec - elapsedSec;
    return {
      state: 'under',
      label: `Unter Zielzeit (noch ${formatDuration(remaining * 1000)})`,
      shortLabel: 'Unter Zielzeit'
    };
  }
  if (elapsedSec <= maxSec) {
    return {
      state: 'in-range',
      label: 'Im Zielkorridor',
      shortLabel: 'Zielkorridor'
    };
  }
  const over = elapsedSec - maxSec;
  return {
    state: 'over',
    label: `Über Zielzeit (+${formatDuration(over * 1000)})`,
    shortLabel: 'Überzogen'
  };
}

/**
 * Berechnet einen automatischen Vorbewertungswert für das Kriterium "Zeitmanagement"
 * anhand des Zielkorridors und der Skala (3- oder 4-stufig).
 */
export function computeTimeManagementScore(elapsedMs, minSec, maxSec, scaleMode = 3) {
  if (!elapsedMs || elapsedMs <= 0) return null;
  const sec = Math.round(elapsedMs / 1000);
  if (sec <= 0) return null;

  const isFourStep = scaleMode === 4;

  if (sec >= minSec && sec <= maxSec) {
    return isFourStep ? 3 : 2;
  }

  const diff = sec < minSec ? minSec - sec : sec - maxSec;
  const bound = sec < minSec ? minSec : maxSec;
  const rel = bound > 0 ? diff / bound : 1;

  if (isFourStep) {
    if (rel <= 0.15 || diff <= 45) return 2;
    if (rel <= 0.35 || diff <= 120) return 1;
    return 0;
  }

  if (rel <= 0.3 || diff <= 90) return 1;
  return 0;
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatTargetRange(minSec, maxSec) {
  const minMin = Math.round(minSec / 60);
  const maxMin = Math.round(maxSec / 60);
  if (minSec % 60 === 0 && maxSec % 60 === 0) {
    return minMin === maxMin ? `${minMin} Min.` : `${minMin}–${maxMin} Min.`;
  }
  return `${formatDuration(minSec * 1000)}–${formatDuration(maxSec * 1000)}`;
}
