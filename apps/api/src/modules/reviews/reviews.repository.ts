import type { Pool, PoolClient } from 'pg';

export class ReviewsRepository {
  constructor(private readonly pool: Pool) {}

  async getSessionAndParticipants(sessionId: string) {
    const res = await this.pool.query<{
      id: string;
      status: string;
      ends_at: Date;
      participant_ids: string[];
    }>(
      `SELECT s.id, s.status, s.ends_at,
              ARRAY_AGG(sp.user_id) AS participant_ids
       FROM sessions s
       JOIN session_participants sp ON sp.session_id = s.id
       WHERE s.id = $1
       GROUP BY s.id`,
      [sessionId],
    );
    return res.rows[0] ?? null;
  }

  async upsertReview(
    client: PoolClient,
    input: {
      sessionId: string;
      reviewerId: string;
      revieweeId: string;
      rating: number;
      comment: string;
    },
  ) {
    const res = await client.query<{
      id: string;
      session_id: string;
      reviewer_id: string;
      reviewee_id: string;
      rating: number;
      comment: string;
      created_at: Date;
    }>(
      `INSERT INTO reviews (session_id, reviewer_id, reviewee_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, session_id, reviewer_id, reviewee_id, rating, comment, created_at`,
      [input.sessionId, input.reviewerId, input.revieweeId, input.rating, input.comment],
    );
    return res.rows[0]!;
  }

  async getRevieweeStats(client: PoolClient, revieweeId: string) {
    const res = await client.query<{
      review_count: string;
      sum_ratings: string;
      completed_sessions: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM reviews WHERE reviewee_id = $1) AS review_count,
         (SELECT COALESCE(SUM(rating), 0) FROM reviews WHERE reviewee_id = $1) AS sum_ratings,
         (SELECT COUNT(DISTINCT s.id)
          FROM sessions s
          JOIN session_participants sp ON sp.session_id = s.id
          WHERE sp.user_id = $1 AND s.status = 'completed') AS completed_sessions`,
      [revieweeId],
    );
    const row = res.rows[0];
    return {
      reviewCount: Number(row?.review_count ?? 0),
      sumRatings: Number(row?.sum_ratings ?? 0),
      completedSessions: Number(row?.completed_sessions ?? 0),
    };
  }

  async upsertReputation(
    client: PoolClient,
    userId: string,
    score: number,
    reviewCount: number,
    completedSessions: number,
  ): Promise<void> {
    await client.query(
      `INSERT INTO reputation (user_id, score, review_count, completed_sessions)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
         SET score = EXCLUDED.score,
             review_count = EXCLUDED.review_count,
             completed_sessions = EXCLUDED.completed_sessions,
             updated_at = NOW()`,
      [userId, score, reviewCount, completedSessions],
    );
  }

  async listVisibleReviewsForUser(revieweeId: string, viewerId: string) {
    // Double-blind rule: visible if viewer is the reviewer, OR peer also submitted a review, OR 7 days passed since session end
    const res = await this.pool.query<{
      id: string;
      session_id: string;
      reviewer_id: string;
      reviewer_name: string;
      rating: number;
      comment: string;
      created_at: Date;
    }>(
      `SELECT r.id, r.session_id, r.reviewer_id, p.display_name AS reviewer_name,
              r.rating, r.comment, r.created_at
       FROM reviews r
       JOIN sessions s ON s.id = r.session_id
       JOIN profiles p ON p.user_id = r.reviewer_id
       WHERE r.reviewee_id = $1
         AND (
           r.reviewer_id = $2
           OR s.ends_at < NOW() - INTERVAL '7 days'
           OR EXISTS (
             SELECT 1 FROM reviews r2
             WHERE r2.session_id = r.session_id AND r2.reviewer_id = r.reviewee_id
           )
         )
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [revieweeId, viewerId],
    );

    const repRes = await this.pool.query<{
      score: string;
      review_count: number;
      completed_sessions: number;
    }>('SELECT score, review_count, completed_sessions FROM reputation WHERE user_id = $1 LIMIT 1', [
      revieweeId,
    ]);

    return {
      reputation: {
        score: Number(repRes.rows[0]?.score ?? 0),
        reviewCount: repRes.rows[0]?.review_count ?? 0,
        completedSessions: repRes.rows[0]?.completed_sessions ?? 0,
      },
      reviews: res.rows.map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        reviewerId: r.reviewer_id,
        reviewerName: r.reviewer_name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.created_at.toISOString(),
      })),
    };
  }
}
