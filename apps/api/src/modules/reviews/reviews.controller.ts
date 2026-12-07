import type { NextFunction, Request, Response } from 'express';
import type { ReviewsService } from './reviews.service.js';

export class ReviewsController {
  constructor(private readonly service: ReviewsService) {}

  submit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const review = await this.service.submitReview(
        String(req.params.id),
        req.user!.id,
        req.body,
      );
      res.status(201).json({ review });
    } catch (err) {
      next(err);
    }
  };

  listForUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.getUserReviews(String(req.params.id), req.user!.id);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  };
}
