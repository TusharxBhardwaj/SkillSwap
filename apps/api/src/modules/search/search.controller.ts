import type { NextFunction, Request, Response } from 'express';
import type { SearchQueryInput } from '@skillswap/shared';
import type { SearchService } from './search.service.js';

export class SearchController {
  constructor(private readonly service: SearchService) {}

  search = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const results = await this.service.search(
        req.user!.id,
        req.query as unknown as SearchQueryInput,
      );
      res.status(200).json(results);
    } catch (err) {
      next(err);
    }
  };

  suggest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = String(req.query.q ?? '');
      const suggestions = await this.service.suggest(req.user!.id, q);
      res.status(200).json({ suggestions });
    } catch (err) {
      next(err);
    }
  };

  getHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const history = await this.service.getHistory(req.user!.id);
      res.status(200).json({ history });
    } catch (err) {
      next(err);
    }
  };

  clearHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.clearHistory(req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
