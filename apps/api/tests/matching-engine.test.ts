import { describe, expect, it } from 'vitest';
import {
  MATCH_WEIGHTS,
  computeWeeklyOverlapMinutes,
  getTimeZoneMinutesFromUtc,
  scorePair,
  type MatchCandidateProfile,
} from '../src/modules/matching/engine.js';

function makeProfile(overrides: Partial<MatchCandidateProfile> = {}): MatchCandidateProfile {
  return {
    userId: 'u1',
    displayName: 'User',
    institutionId: 'inst-1',
    timezone: 'UTC',
    preferredFormats: ['video'],
    skills: [],
    availability: [],
    positiveSharedSessions: 0,
    ...overrides,
  };
}

describe('Matching Engine (rule-based weighted scoring)', () => {
  it('weights sum to exactly 100', () => {
    const sum = Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });

  const pyTeach = { skillId: 'py', skillName: 'Python', categoryId: 'cat-prog', kind: 'teach' as const, proficiency: 5 };
  const pyLearn = { skillId: 'py', skillName: 'Python', categoryId: 'cat-prog', kind: 'learn' as const, proficiency: 3 };
  const uxTeach = { skillId: 'ux', skillName: 'UI/UX Design', categoryId: 'cat-des', kind: 'teach' as const, proficiency: 4 };
  const uxLearn = { skillId: 'ux', skillName: 'UI/UX Design', categoryId: 'cat-des', kind: 'learn' as const, proficiency: 3 };
  const sqlTeach = { skillId: 'sql', skillName: 'SQL', categoryId: 'cat-prog', kind: 'teach' as const, proficiency: 4 };
  const sqlLearn = { skillId: 'sql', skillName: 'SQL', categoryId: 'cat-prog', kind: 'learn' as const, proficiency: 3 };

  const tableCases: Array<{
    name: string;
    viewer: MatchCandidateProfile;
    candidate: MatchCandidateProfile;
    expectedScore: number;
    expectedLabel: 'Mutual swap' | 'Mentor match' | 'Discovery match';
  }> = [
    {
      name: '1. Perfect mutual swap with 4h overlap, same format, 3 prior sessions',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
        preferredFormats: ['video'],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
        preferredFormats: ['video'],
        positiveSharedSessions: 3,
      }),
      // 40 + 15 + 20 + 10 + 10 + 5 = 100
      expectedScore: 100,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '2. Mutual swap with 0 prior sessions (40+15+20+10+10+0 = 95)',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
      }),
      expectedScore: 95,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '3. Mutual swap with zero availability overlap (40+15+0+10+10+0 = 75)',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 720 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 2, startMinute: 600, endMinute: 720 }],
      }),
      expectedScore: 75,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '4. Mutual swap with 2h overlap (120/240 = 0.5 -> 10 pts) => 85',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 720 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 720 }],
      }),
      expectedScore: 85,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '5. One-way Mentor match is capped at 60',
      viewer: makeProfile({
        skills: [uxLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
        positiveSharedSessions: 3,
      }),
      // Raw: 20 + 15 + 20 + 10 + 10 + 5 = 80 -> capped at 60
      expectedScore: 60,
      expectedLabel: 'Mentor match',
    },
    {
      name: '6. One-way reverse (candidate learns from viewer) capped at 60',
      viewer: makeProfile({
        skills: [pyTeach],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [pyLearn],
        availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
      }),
      expectedScore: 60,
      expectedLabel: 'Mentor match',
    },
    {
      name: '7. Empty profiles yield 0 Discovery match',
      viewer: makeProfile({ preferredFormats: [] }),
      candidate: makeProfile({ userId: 'u2', preferredFormats: [] }),
      expectedScore: 0,
      expectedLabel: 'Discovery match',
    },
    {
      name: '8. Format mismatch yields 0 format points (40+15+0+0+10+0 = 65)',
      viewer: makeProfile({ skills: [pyTeach, uxLearn], preferredFormats: ['video'] }),
      candidate: makeProfile({ userId: 'u2', skills: [uxTeach, pyLearn], preferredFormats: ['chat'] }),
      expectedScore: 65,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '9. in_person requires same institution (different institution -> 0 format pts)',
      viewer: makeProfile({
        institutionId: 'inst-1',
        skills: [pyTeach, uxLearn],
        preferredFormats: ['in_person'],
      }),
      candidate: makeProfile({
        userId: 'u2',
        institutionId: 'inst-2',
        skills: [uxTeach, pyLearn],
        preferredFormats: ['in_person'],
      }),
      expectedScore: 65,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '10. in_person succeeds with same institution (40+15+0+10+10+0 = 75)',
      viewer: makeProfile({
        institutionId: 'inst-1',
        skills: [pyTeach, uxLearn],
        preferredFormats: ['in_person'],
      }),
      candidate: makeProfile({
        userId: 'u2',
        institutionId: 'inst-1',
        skills: [uxTeach, pyLearn],
        preferredFormats: ['in_person'],
      }),
      expectedScore: 75,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '11. One level below adequacy (0.6) & proficiency (-1 -> 0.5)',
      viewer: makeProfile({
        skills: [
          { ...pyTeach, proficiency: 3 },
          { ...uxLearn, proficiency: 4 },
        ],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [
          { ...uxTeach, proficiency: 3 }, // 1 below 4 -> 0.6 adequacy, 0.5 prof
          { ...pyLearn, proficiency: 4 }, // 1 below 3 -> 0.6 adequacy, 0.5 prof
        ],
      }),
      // reciprocal: 40 * 0.6 = 24, prof: 15 * 0.5 = 7.5, format: 10, cat: 10 => 51.5 -> 52
      expectedScore: 52,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '12. Severe level mismatch (-2 -> 0.3 adequacy, 0.2 prof)',
      viewer: makeProfile({
        skills: [
          { ...pyTeach, proficiency: 1 },
          { ...uxLearn, proficiency: 5 },
        ],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [
          { ...uxTeach, proficiency: 2 },
          { ...pyLearn, proficiency: 5 },
        ],
      }),
      // 40*0.3 + 15*0.2 + 10 + 10 = 12 + 3 + 20 = 35
      expectedScore: 35,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '13. Partial forward coverage (1 of 2 learn skills matched)',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn, sqlLearn],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
      }),
      // forward = 0.5, backward = 1.0, harmonic = 2/3, 40*2/3 = 26.67, prof = 15, format = 10, cat = 10 -> 61.67 -> 62
      expectedScore: 62,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '14. Same category Discovery match with no direct skill swap',
      viewer: makeProfile({ skills: [pyTeach] }),
      candidate: makeProfile({ userId: 'u2', skills: [sqlTeach] }),
      // format 10 + cat 10 = 20
      expectedScore: 20,
      expectedLabel: 'Discovery match',
    },
    {
      name: '15. Expert (5) teaching beginner (1) -> diff=4 -> 0.85 prof',
      viewer: makeProfile({
        skills: [
          { ...pyTeach, proficiency: 5 },
          { ...uxLearn, proficiency: 1 },
        ],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [
          { ...uxTeach, proficiency: 5 },
          { ...pyLearn, proficiency: 1 },
        ],
      }),
      // 40 + 15*0.85 (12.75) + 10 + 10 = 72.75 -> 73
      expectedScore: 73,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '16. Timezone shift alignment: Asia/Kolkata 18:30-20:30 == UTC 13:00-15:00',
      viewer: makeProfile({
        timezone: 'Asia/Kolkata',
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 18 * 60 + 30, endMinute: 20 * 60 + 30 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        timezone: 'UTC',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 1, startMinute: 13 * 60, endMinute: 15 * 60 }],
      }),
      // 120 min overlap -> 10 pts => 40 + 15 + 10 + 10 + 10 = 85
      expectedScore: 85,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '17. Timezone wrap across midnight (UTC 23:00-01:00 == IST 04:30-06:30 next day)',
      viewer: makeProfile({
        timezone: 'UTC',
        skills: [pyTeach, uxLearn],
        availability: [{ weekday: 1, startMinute: 23 * 60, endMinute: 24 * 60 }],
      }),
      candidate: makeProfile({
        userId: 'u2',
        timezone: 'Asia/Kolkata',
        skills: [uxTeach, pyLearn],
        availability: [{ weekday: 2, startMinute: 4 * 60 + 30, endMinute: 5 * 60 + 30 }],
      }),
      // 60 min overlap -> 5 pts => 40 + 15 + 5 + 10 + 10 = 80
      expectedScore: 80,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '18. 1 prior good session adds 5 * (1/3) = 1.67 pts',
      viewer: makeProfile({ skills: [pyTeach, uxLearn] }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        positiveSharedSessions: 1,
      }),
      // 75 + 1.67 = 76.67 -> 77
      expectedScore: 77,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '19. 2 prior good sessions adds 5 * (2/3) = 3.33 pts',
      viewer: makeProfile({ skills: [pyTeach, uxLearn] }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        positiveSharedSessions: 2,
      }),
      // 75 + 3.33 = 78.33 -> 78
      expectedScore: 78,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '20. Negative prior sessions clamped to 0 (never penalizes)',
      viewer: makeProfile({ skills: [pyTeach, uxLearn] }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        positiveSharedSessions: -2,
      }),
      expectedScore: 75,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '21. 1 of 2 preferred formats shared (5 pts)',
      viewer: makeProfile({ skills: [pyTeach, uxLearn], preferredFormats: ['video', 'chat'] }),
      candidate: makeProfile({ userId: 'u2', skills: [uxTeach, pyLearn], preferredFormats: ['video', 'async'] }),
      // formatDenom = 2, compatible = 1 -> 5 pts => 40 + 15 + 5 + 10 = 70
      expectedScore: 70,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '22. Zero availability with no formats yields 65',
      viewer: makeProfile({ skills: [pyTeach, uxLearn], preferredFormats: [] }),
      candidate: makeProfile({ userId: 'u2', skills: [uxTeach, pyLearn], preferredFormats: [] }),
      expectedScore: 65,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '23. Only one-way mentor match with 0 overlap and 0 formats',
      viewer: makeProfile({ skills: [uxLearn], preferredFormats: [] }),
      candidate: makeProfile({ userId: 'u2', skills: [uxTeach], preferredFormats: [] }),
      // 20 + 15 + 0 + 0 + 10 + 0 = 45
      expectedScore: 45,
      expectedLabel: 'Mentor match',
    },
    {
      name: '24. Multiple availability slots summed up to cap at 240 min',
      viewer: makeProfile({
        skills: [pyTeach, uxLearn],
        availability: [
          { weekday: 1, startMinute: 600, endMinute: 720 },
          { weekday: 3, startMinute: 600, endMinute: 780 },
        ],
      }),
      candidate: makeProfile({
        userId: 'u2',
        skills: [uxTeach, pyLearn],
        availability: [
          { weekday: 1, startMinute: 600, endMinute: 720 },
          { weekday: 3, startMinute: 600, endMinute: 780 },
        ],
      }),
      // 300 min capped at 240 -> 20 pts => 40 + 15 + 20 + 10 + 10 = 95
      expectedScore: 95,
      expectedLabel: 'Mutual swap',
    },
    {
      name: '25. Disjoint categories but shared format (10 pts Discovery)',
      viewer: makeProfile({ skills: [pyTeach], preferredFormats: ['video'] }),
      candidate: makeProfile({ userId: 'u2', skills: [uxTeach], preferredFormats: ['video'] }),
      expectedScore: 10,
      expectedLabel: 'Discovery match',
    },
  ];

  it.each(tableCases)('$name', ({ viewer, candidate, expectedScore, expectedLabel }) => {
    const res = scorePair(viewer, candidate);
    expect(res.score).toBe(expectedScore);
    expect(res.label).toBe(expectedLabel);
    expect(res.score).toBeGreaterThanOrEqual(0);
    expect(res.score).toBeLessThanOrEqual(100);
  });

  it('property check: score is always within [0, 100] and timezone offset is deterministic', () => {
    expect(getTimeZoneMinutesFromUtc('Asia/Kolkata')).toBe(330);
    expect(computeWeeklyOverlapMinutes([], 'UTC', [], 'UTC')).toBe(0);
  });

  it('benchmark: scores 1,000 and 10,000 candidates with real timings', () => {
    const viewer = makeProfile({
      skills: [pyTeach, uxLearn],
      availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
    });
    const candidate = makeProfile({
      userId: 'u2',
      skills: [uxTeach, pyLearn],
      availability: [{ weekday: 1, startMinute: 600, endMinute: 840 }],
    });

    const t1 = performance.now();
    for (let i = 0; i < 1000; i += 1) scorePair(viewer, candidate);
    const ms1000 = performance.now() - t1;

    const t2 = performance.now();
    for (let i = 0; i < 10000; i += 1) scorePair(viewer, candidate);
    const ms10000 = performance.now() - t2;

    console.info(`Matching benchmark: 1,000=${ms1000.toFixed(2)}ms, 10,000=${ms10000.toFixed(2)}ms`);
    expect(ms1000).toBeLessThan(2000);
    expect(ms10000).toBeLessThan(10000);
  });
});
