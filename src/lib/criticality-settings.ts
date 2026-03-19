export type CriticalitySettings = {
  criticalScoreThreshold: number;
  dueSoonDays: number;
  blockedWindowDays: number;
  highPriorityWindowDays: number;
  weightLate: number;
  weightDueToday: number;
  weightDueSoon: number;
  weightBlockedNearDue: number;
  weightHighPriorityNearDue: number;
};

export const DEFAULT_CRITICALITY_SETTINGS: CriticalitySettings = {
  criticalScoreThreshold: 3,
  dueSoonDays: 3,
  blockedWindowDays: 1,
  highPriorityWindowDays: 1,
  weightLate: 5,
  weightDueToday: 2,
  weightDueSoon: 1,
  weightBlockedNearDue: 3,
  weightHighPriorityNearDue: 2,
};

export function normalizeCriticalitySettings(
  input?: Partial<CriticalitySettings>,
): CriticalitySettings {
  return {
    criticalScoreThreshold: clampInt(input?.criticalScoreThreshold, 1, 20, 3),
    dueSoonDays: clampInt(input?.dueSoonDays, 1, 14, 3),
    blockedWindowDays: clampInt(input?.blockedWindowDays, 0, 14, 1),
    highPriorityWindowDays: clampInt(input?.highPriorityWindowDays, 0, 14, 1),
    weightLate: clampInt(input?.weightLate, 1, 20, 5),
    weightDueToday: clampInt(input?.weightDueToday, 0, 20, 2),
    weightDueSoon: clampInt(input?.weightDueSoon, 0, 20, 1),
    weightBlockedNearDue: clampInt(input?.weightBlockedNearDue, 0, 20, 3),
    weightHighPriorityNearDue: clampInt(
      input?.weightHighPriorityNearDue,
      0,
      20,
      2,
    ),
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}
