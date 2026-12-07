import type { NextFunction, Request, Response } from 'express';
import type { ChatService } from './chat.service.js';

export class ChatController {
  constructor(private readonly service: ChatService) {}

  listConversations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const conversations = await this.service.listConversations(req.user!.id);
      res.status(200).json({ conversations });
    } catch (err) {
      next(err);
    }
  };

  getMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const before = req.query.before ? Number(req.query.before) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 30;
      const page = await this.service.getMessages(
        String(req.params.id),
        req.user!.id,
        before,
        limit,
      );
      res.status(200).json(page);
    } catch (err) {
      next(err);
    }
  };

  markRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.markRead(
        String(req.params.id),
        req.user!.id,
        req.body.lastReadMessageId,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
