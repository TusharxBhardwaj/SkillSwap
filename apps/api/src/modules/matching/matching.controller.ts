import type { NextFunction, Request, Response } from 'express';
import type { MatchesFilter, MatchingService } from './matching.service.js';

export class MatchingController {
  constructor(private readonly service: MatchingService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = req.query as unknown as MatchesFilter;
      const result = await this.service.getMatches(req.user!.id, q);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  explanation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.getExplanation(req.user!.id, String(req.params.userId));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
