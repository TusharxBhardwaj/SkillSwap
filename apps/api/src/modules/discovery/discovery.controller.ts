import type { NextFunction, Request, Response } from 'express';
import type { DiscoveryService } from './discovery.service.js';

export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  home = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.getHome(req.user!.id);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  };
}
