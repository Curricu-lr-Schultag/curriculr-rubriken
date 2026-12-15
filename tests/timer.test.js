import { describe, it, expect } from 'vitest';
import {
  createTimerState,
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  switchPhase,
  switchPerson,
  getPhaseElapsedMs,
  getTotalElapsedMs,
  getPersonElapsedMs,
  getTrafficLightStatus,
  computeTimeManagementScore,
  formatDuration
} from '../src/logic/timer.js';

describe('timer.js', () => {
  it('computes elapsed time drift-free from Date.now timestamps across pause/resume', () => {
    const phases = [{ id: 'talk', label: 'Vortrag', minSec: 240, maxSec: 360 }];
    let t = createTimerState(phases);
    t = startTimer(t, 1000);
    expect(getTotalElapsedMs(t, 61000)).toBe(60000);

    // Simuliere langen Standby / Hintergrund-Tab (5 Minuten Sprung)
    t = pauseTimer(t, 301000);
    expect(getTotalElapsedMs(t, 500000)).toBe(300000);

    t = resumeTimer(t, 500000);
    t = stopTimer(t, 560000);
    expect(getTotalElapsedMs(t, 900000)).toBe(360000);
  });

  it('tracks two phases and group persons independently and seamlessly', () => {
    const phases = [
      { id: 'talk', label: 'Vortrag', minSec: 780, maxSec: 930 },
      { id: 'qa', label: 'Fachgespräch', minSec: 780, maxSec: 930 }
    ];
    let t = createTimerState(phases, 'A');
    t = startTimer(t, 0);
    t = switchPerson(t, 'B', 120000); // Person A: 120s
    t = switchPhase(t, 'qa', 180000); // Person B: 60s, Phase talk: 180s
    t = stopTimer(t, 240000); // Person B: +60s = 120s, Phase qa: 60s

    expect(getPhaseElapsedMs(t, 'talk', 240000)).toBe(180000);
    expect(getPhaseElapsedMs(t, 'qa', 240000)).toBe(60000);
    expect(getPersonElapsedMs(t, 'A', 240000)).toBe(120000);
    expect(getPersonElapsedMs(t, 'B', 240000)).toBe(120000);
    expect(getTotalElapsedMs(t, 240000)).toBe(240000);
  });

  it('evaluates traffic light status and auto time management scores', () => {
    expect(getTrafficLightStatus(0, 240, 360).state).toBe('idle');
    expect(getTrafficLightStatus(120000, 240, 360).state).toBe('under');
    expect(getTrafficLightStatus(300000, 240, 360).state).toBe('in-range');
    expect(getTrafficLightStatus(400000, 240, 360).state).toBe('over');

    expect(computeTimeManagementScore(300000, 240, 360, 3)).toBe(2);
    expect(computeTimeManagementScore(300000, 240, 360, 4)).toBe(3);
    expect(computeTimeManagementScore(390000, 240, 360, 4)).toBe(2);
    expect(computeTimeManagementScore(600000, 240, 360, 3)).toBe(0);
    expect(formatDuration(125000)).toBe('02:05');
  });
});
