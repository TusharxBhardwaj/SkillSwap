export interface ReputationConfig {
  priorMean: number;
  priorWeight: number;
}

export const REPUTATION_CONFIG: ReputationConfig = {
  priorMean: 4.0,
  priorWeight: 5,
};

/**
 * Bayesian average: (priorWeight * priorMean + sumRatings) / (priorWeight + reviewCount)
 * Prevents a single 5-star review (4.17) from outranking 30 consistent 4.8-star reviews (4.69).
 */
export function computeBayesianReputation(
  reviewCount: number,
  sumRatings: number,
  config: ReputationConfig = REPUTATION_CONFIG,
): number {
  if (reviewCount <= 0) return 0;
  const raw =
    (config.priorWeight * config.priorMean + sumRatings) / (config.priorWeight + reviewCount);
  return Math.round(raw * 100) / 100;
}

export function deriveUserBadges(stats: {
  verifiedStudent: boolean;
  completedSessions: number;
  reviewCount: number;
  reputationScore: number;
}): string[] {
  const badges: string[] = [];
  if (stats.verifiedStudent) badges.push('Verified Student');
  if (stats.completedSessions >= 10) badges.push('10+ Sessions');
  if (stats.reviewCount >= 5 && stats.reputationScore >= 4.5) badges.push('Top Rated');
  return badges;
}
