import type { NextFunction, Request, Response } from 'express';
import type { SessionsService } from './sessions.service.js';

export class SessionsController {
  constructor(private readonly service: SessionsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.createSession(req.user!.id, req.body);
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const sessions = await this.service.listMySessions(req.user!.id);
      res.status(200).json({ sessions });
    } catch (err) {
      next(err);
    }
  };

  detail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.getSessionDetail(req.user!.id, String(req.params.id));
      res.status(200).json({ session });
    } catch (err) {
      next(err);
    }
  };

  respond = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.respondSession(
        req.user!.id,
        String(req.params.id),
        req.body.response,
        req.body.version,
      );
      res.status(200).json({ session });
    } catch (err) {
      next(err);
    }
  };

  reschedule = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.rescheduleSession(
        req.user!.id,
        String(req.params.id),
        req.body.startsAt,
        req.body.endsAt,
        req.body.version,
      );
      res.status(200).json({ session });
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.cancelSession(
        req.user!.id,
        String(req.params.id),
        req.body.version,
        req.body.reason,
      );
      res.status(200).json({ session });
    } catch (err) {
      next(err);
    }
  };

  complete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.service.confirmComplete(
        req.user!.id,
        String(req.params.id),
        req.body.version,
      );
      res.status(200).json({ session });
    } catch (err) {
      next(err);
    }
  };

  ics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const content = await this.service.getIcs(req.user!.id, String(req.params.id));
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="skillswap-${String(req.params.id)}.ics"`);
      res.status(200).send(content);
    } catch (err) {
      next(err);
    }
  };
}
