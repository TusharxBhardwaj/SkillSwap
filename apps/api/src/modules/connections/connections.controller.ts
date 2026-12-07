import type { NextFunction, Request, Response } from 'express';
import type { ConnectionsService } from './connections.service.js';

export class ConnectionsController {
  constructor(private readonly service: ConnectionsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const connection = await this.service.requestConnection(
        req.user!.id,
        req.body.addresseeId,
        req.body.message,
      );
      res.status(201).json({ connection });
    } catch (err) {
      next(err);
    }
  };

  respond = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const connection = await this.service.respondConnection(
        req.user!.id,
        String(req.params.id),
        req.body.action,
      );
      res.status(200).json({ connection });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const connections = await this.service.listConnections(req.user!.id);
      res.status(200).json({ connections });
    } catch (err) {
      next(err);
    }
  };

  block = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.blockUser(req.user!.id, String(req.params.userId));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  unblock = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.unblockUser(req.user!.id, String(req.params.userId));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
