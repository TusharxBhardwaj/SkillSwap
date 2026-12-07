import type { NextFunction, Request, Response } from 'express';
import type { GroupsService } from './groups.service.js';

export class GroupsController {
  constructor(private readonly service: GroupsService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const group = await this.service.createGroup(req.user!.id, req.body);
      res.status(201).json({ group });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const groups = await this.service.listGroups(req.user!.id, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        visibility:
          req.query.visibility === 'public' || req.query.visibility === 'private'
            ? req.query.visibility
            : undefined,
      });
      res.status(200).json({ groups });
    } catch (err) {
      next(err);
    }
  };

  detail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const group = await this.service.getGroupDetail(String(req.params.id), req.user!.id);
      res.status(200).json({ group });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const group = await this.service.updateGroup(String(req.params.id), req.user!.id, req.body);
      res.status(200).json({ group });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.deleteGroup(String(req.params.id), req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  join = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.joinGroup(String(req.params.id), req.user!.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  invite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.inviteMember(String(req.params.id), req.user!.id, req.body.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  approve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.approveMember(
        String(req.params.id),
        req.user!.id,
        String(req.params.userId),
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  leave = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.removeMember(String(req.params.id), req.user!.id, req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.removeMember(
        String(req.params.id),
        req.user!.id,
        String(req.params.userId),
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  updateRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.updateMemberRole(
        String(req.params.id),
        req.user!.id,
        String(req.params.userId),
        req.body.role,
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  listPosts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const posts = await this.service.listPosts(String(req.params.id), req.user!.id);
      res.status(200).json({ posts });
    } catch (err) {
      next(err);
    }
  };

  createPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const post = await this.service.createPost(
        String(req.params.id),
        req.user!.id,
        req.body.body,
      );
      res.status(201).json({ post });
    } catch (err) {
      next(err);
    }
  };
}
