import type { Pool } from 'pg';
import type { CreateReviewInput } from '@skillswap/shared';
import { withTransaction } from '../../db/tx.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../middleware/errorHandler.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { computeBayesianReputation } from './reputation.js';
import { ReviewsRepository } from './reviews.repository.js';

export class ReviewsService {
  private readonly repo: ReviewsRepository;

  constructor(
    private readonly pool: Pool,
    private readonly notifier: NotificationDispatcher,
  ) {
    this.repo = new ReviewsRepository(pool);
  }

  async submitReview(sessionId: string, reviewerId: string, input: CreateReviewInput) {
    if (reviewerId === input.revieweeId) {
      throw new ValidationError('You cannot review yourself');
    }

    const session = await this.repo.getSessionAndParticipants(sessionId);
    if (!session) throw new NotFoundError('Session not found');

    if (session.status !== 'completed') {
      throw new ConflictError('SESSION_NOT_COMPLETED', 'Reviews can only be submitted for completed sessions');
    }

    if (
      !session.participant_ids.includes(reviewerId) ||
      !session.participant_ids.includes(input.revieweeId)
    ) {
      throw new ForbiddenError('Both reviewer and reviewee must be session participants');
    }

    const created = await withTransaction(this.pool, async (client) => {
      const review = await this.repo.upsertReview(client, {
        sessionId,
        reviewerId,
        revieweeId: input.revieweeId,
        rating: input.rating,
        comment: input.comment ?? '',
      });

      const stats = await this.repo.getRevieweeStats(client, input.revieweeId);
      const score = computeBayesianReputation(stats.reviewCount, stats.sumRatings);
      await this.repo.upsertReputation(
        client,
        input.revieweeId,
        score,
        stats.reviewCount,
        stats.completedSessions,
      );

      await this.notifier.notify(
        input.revieweeId,
        'review_received',
        { sessionId, reviewId: review.id },
        client,
      );

      return review;
    });

    return created;
  }

  async getUserReviews(revieweeId: string, viewerId: string) {
    return this.repo.listVisibleReviewsForUser(revieweeId, viewerId);
  }
}
