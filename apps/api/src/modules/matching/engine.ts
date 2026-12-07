export interface MatchWeights {
  reciprocalSkillFit: number;
  proficiencyFit: number;
  availabilityOverlap: number;
  formatCompatibility: number;
  interestAlignment: number;
  interactionHistory: number;
}

export const MATCH_WEIGHTS: MatchWeights = {
  reciprocalSkillFit: 40,
  proficiencyFit: 15,
  availabilityOverlap: 20,
  formatCompatibility: 10,
  interestAlignment: 10,
  interactionHistory: 5,
};

export interface UserSkillEntry {
  skillId: string;
  skillName: string;
  categoryId: string;
  kind: 'teach' | 'learn';
  proficiency: number; // 1..5
}

export interface AvailabilityEntry {
  weekday: number; // 0 (Sun) .. 6 (Sat)
  startMinute: number; // 0..1439
  endMinute: number; // 1..1440
}

export interface MatchCandidateProfile {
  userId: string;
  displayName: string;
  institutionId: string | null;
  timezone: string;
  preferredFormats: string[];
  skills: UserSkillEntry[];
  availability: AvailabilityEntry[];
  positiveSharedSessions?: number;
}

export interface MatchComponentBreakdown {
  key: keyof MatchWeights;
  label: string;
  weight: number;
  rawRatio: number; // 0..1
  points: number;
}

export interface MatchScoreResult {
  score: number;
  label: 'Mutual swap' | 'Mentor match' | 'Discovery match';
  components: MatchComponentBreakdown[];
  explanation: string[];
  overlapMinutesPerWeek: number;
  matchedTeachToCandidate: string[];
  matchedLearnFromCandidate: string[];
}

const MINUTES_PER_WEEK = 7 * 24 * 60;

/**
 * Approximates an IANA timezone's standard UTC offset in minutes for weekly recurring slots.
 */
export function getTimeZoneMinutesFromUtc(timeZone: string, refDate = new Date('2026-01-15T12:00:00Z')): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const map: Record<string, number> = {};
    for (const part of formatter.formatToParts(refDate)) {
      if (part.type !== 'literal') map[part.type] = Number(part.value);
    }
    const asUtc = Date.UTC(
      map.year ?? 2026,
      (map.month ?? 1) - 1,
      map.day ?? 1,
      map.hour ?? 0,
      map.minute ?? 0,
      map.second ?? 0,
    );
    return Math.round((asUtc - refDate.getTime()) / 60000);
  } catch {
    return 0;
  }
}

function toUtcWeeklyIntervals(
  slots: AvailabilityEntry[],
  timeZone: string,
): Array<[number, number]> {
  const offsetMin = getTimeZoneMinutesFromUtc(timeZone);
  const intervals: Array<[number, number]> = [];

  for (const slot of slots) {
    if (slot.endMinute <= slot.startMinute) continue;
    const baseStart = slot.weekday * 1440 + slot.startMinute - offsetMin;
    const baseEnd = slot.weekday * 1440 + slot.endMinute - offsetMin;

    // Normalize into [0, 10080) wrapping around the week boundary
    const startMod = ((baseStart % MINUTES_PER_WEEK) + MINUTES_PER_WEEK) % MINUTES_PER_WEEK;
    const duration = baseEnd - baseStart;
    if (startMod + duration <= MINUTES_PER_WEEK) {
      intervals.push([startMod, startMod + duration]);
    } else {
      intervals.push([startMod, MINUTES_PER_WEEK]);
      intervals.push([0, startMod + duration - MINUTES_PER_WEEK]);
    }
  }
  return intervals;
}

export function computeWeeklyOverlapMinutes(
  slotsA: AvailabilityEntry[],
  tzA: string,
  slotsB: AvailabilityEntry[],
  tzB: string,
): number {
  const a = toUtcWeeklyIntervals(slotsA, tzA);
  const b = toUtcWeeklyIntervals(slotsB, tzB);
  let total = 0;

  for (const [aStart, aEnd] of a) {
    for (const [bStart, bEnd] of b) {
      const overlap = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
      if (overlap > 0) total += overlap;
    }
  }
  return total;
}

function skillAdequacy(teacherLevel: number, learnerTarget: number): number {
  if (teacherLevel >= learnerTarget) return 1.0;
  if (teacherLevel === learnerTarget - 1) return 0.6;
  return 0.3;
}

function proficiencyAlignment(teacherLevel: number, learnerTarget: number): number {
  const diff = teacherLevel - learnerTarget;
  if (diff >= 0 && diff <= 2) return 1.0;
  if (diff > 2) return 0.85;
  if (diff === -1) return 0.5;
  return 0.2;
}

export function scorePair(
  viewer: MatchCandidateProfile,
  candidate: MatchCandidateProfile,
  weights: MatchWeights = MATCH_WEIGHTS,
): MatchScoreResult {
  const viewerTeach = new Map(
    viewer.skills.filter((s) => s.kind === 'teach').map((s) => [s.skillId, s]),
  );
  const viewerLearn = viewer.skills.filter((s) => s.kind === 'learn');
  const candTeach = new Map(
    candidate.skills.filter((s) => s.kind === 'teach').map((s) => [s.skillId, s]),
  );
  const candLearn = candidate.skills.filter((s) => s.kind === 'learn');

  const matchedLearnFromCandidate: string[] = [];
  const matchedTeachToCandidate: string[] = [];
  const proficiencyScores: number[] = [];

  let forwardSum = 0;
  for (const want of viewerLearn) {
    const teach = candTeach.get(want.skillId);
    if (teach) {
      forwardSum += skillAdequacy(teach.proficiency, want.proficiency);
      proficiencyScores.push(proficiencyAlignment(teach.proficiency, want.proficiency));
      matchedLearnFromCandidate.push(want.skillName);
    }
  }
  const forward = viewerLearn.length > 0 ? forwardSum / viewerLearn.length : 0;

  let backwardSum = 0;
  for (const want of candLearn) {
    const teach = viewerTeach.get(want.skillId);
    if (teach) {
      backwardSum += skillAdequacy(teach.proficiency, want.proficiency);
      proficiencyScores.push(proficiencyAlignment(teach.proficiency, want.proficiency));
      matchedTeachToCandidate.push(want.skillName);
    }
  }
  const backward = candLearn.length > 0 ? backwardSum / candLearn.length : 0;

  const isMutual = forward > 0 && backward > 0;
  const isOneWay = !isMutual && (forward > 0 || backward > 0);
  const reciprocalRatio = isMutual
    ? (2 * forward * backward) / (forward + backward)
    : isOneWay
      ? Math.max(forward, backward) * 0.5
      : 0;

  const proficiencyRatio =
    proficiencyScores.length > 0
      ? proficiencyScores.reduce((a, b) => a + b, 0) / proficiencyScores.length
      : 0;

  const overlapMinutes = computeWeeklyOverlapMinutes(
    viewer.availability,
    viewer.timezone,
    candidate.availability,
    candidate.timezone,
  );
  const availabilityRatio = Math.min(1, overlapMinutes / 240);

  const sameInstitution =
    Boolean(viewer.institutionId) && viewer.institutionId === candidate.institutionId;
  const candFormats = new Set(candidate.preferredFormats);
  const compatibleFormats = viewer.preferredFormats.filter((fmt) => {
    if (!candFormats.has(fmt)) return false;
    if (fmt === 'in_person' && !sameInstitution) return false;
    return true;
  });
  const formatDenom = Math.max(
    1,
    Math.min(viewer.preferredFormats.length, candidate.preferredFormats.length),
  );
  const formatRatio =
    viewer.preferredFormats.length === 0 || candidate.preferredFormats.length === 0
      ? 0
      : Math.min(1, compatibleFormats.length / formatDenom);

  const catsA = new Set(viewer.skills.map((s) => s.categoryId));
  const catsB = new Set(candidate.skills.map((s) => s.categoryId));
  const catUnion = new Set([...catsA, ...catsB]);
  let catInter = 0;
  for (const c of catsA) if (catsB.has(c)) catInter += 1;
  const interestRatio = catUnion.size > 0 ? catInter / catUnion.size : 0;

  const priorGood = Math.max(0, candidate.positiveSharedSessions ?? 0);
  const historyRatio = Math.min(1, priorGood / 3);

  const components: MatchComponentBreakdown[] = [
    {
      key: 'reciprocalSkillFit',
      label: 'Reciprocal skill fit',
      weight: weights.reciprocalSkillFit,
      rawRatio: reciprocalRatio,
      points: Math.round(weights.reciprocalSkillFit * reciprocalRatio * 10) / 10,
    },
    {
      key: 'proficiencyFit',
      label: 'Proficiency alignment',
      weight: weights.proficiencyFit,
      rawRatio: proficiencyRatio,
      points: Math.round(weights.proficiencyFit * proficiencyRatio * 10) / 10,
    },
    {
      key: 'availabilityOverlap',
      label: 'Availability overlap',
      weight: weights.availabilityOverlap,
      rawRatio: availabilityRatio,
      points: Math.round(weights.availabilityOverlap * availabilityRatio * 10) / 10,
    },
    {
      key: 'formatCompatibility',
      label: 'Format compatibility',
      weight: weights.formatCompatibility,
      rawRatio: formatRatio,
      points: Math.round(weights.formatCompatibility * formatRatio * 10) / 10,
    },
    {
      key: 'interestAlignment',
      label: 'Category alignment',
      weight: weights.interestAlignment,
      rawRatio: interestRatio,
      points: Math.round(weights.interestAlignment * interestRatio * 10) / 10,
    },
    {
      key: 'interactionHistory',
      label: 'Positive session history',
      weight: weights.interactionHistory,
      rawRatio: historyRatio,
      points: Math.round(weights.interactionHistory * historyRatio * 10) / 10,
    },
  ];

  const rawTotal = Math.round(
    components.reduce((acc, c) => acc + c.weight * c.rawRatio, 0),
  );
  const label: MatchScoreResult['label'] = isMutual
    ? 'Mutual swap'
    : isOneWay
      ? 'Mentor match'
      : 'Discovery match';

  const score = Math.max(0, Math.min(isOneWay ? 60 : 100, rawTotal));

  const explanation: string[] = [];
  if (isMutual) {
    explanation.push(
      `Mutual swap: you teach ${matchedTeachToCandidate.join(', ')} and learn ${matchedLearnFromCandidate.join(', ')}`,
    );
  } else if (matchedLearnFromCandidate.length > 0) {
    explanation.push(`Mentor match: can teach you ${matchedLearnFromCandidate.join(', ')}`);
  } else if (matchedTeachToCandidate.length > 0) {
    explanation.push(`Peer match: wants to learn ${matchedTeachToCandidate.join(', ')} from you`);
  }

  if (overlapMinutes > 0) {
    const h = Math.floor(overlapMinutes / 60);
    const m = overlapMinutes % 60;
    const timeStr = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
    explanation.push(`${timeStr} of overlapping weekly availability`);
  } else {
    explanation.push('No shared weekly availability listed yet');
  }

  if (compatibleFormats.length > 0) {
    explanation.push(`Shared format: ${compatibleFormats.join(', ')}`);
  }

  return {
    score,
    label,
    components,
    explanation,
    overlapMinutesPerWeek: overlapMinutes,
    matchedTeachToCandidate,
    matchedLearnFromCandidate,
  };
}
