import type { NextFunction, Request, Response } from 'express';
import type { AdminService } from './admin.service.js';

export class AdminController {
  constructor(private readonly service: AdminService) {}

  listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = Number(req.query.page ?? 1);
      const limit = Number(req.query.limit ?? 20);
      const result = await this.service.listUsers({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        page,
        limit,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  updateUserStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.service.updateUserStatus(
        req.user!.id,
        String(req.params.id),
        req.body.status,
        req.body.reason ?? '',
        req.ip,
      );
      res.status(200).json({ user: updated });
    } catch (err) {
      next(err);
    }
  };

  updateUserRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.service.updateUserRole(
        req.user!.id,
        String(req.params.id),
        req.body.role,
        req.body.password,
        req.ip,
      );
      res.status(200).json({ user: updated });
    } catch (err) {
      next(err);
    }
  };

  listReports = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.status(200).json({ reports: await this.service.listReports(status) });
    } catch (err) {
      next(err);
    }
  };

  resolveReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const report = await this.service.resolveReport(
        req.user!.id,
        String(req.params.id),
        req.body.status,
        req.body.notes,
        req.ip,
      );
      res.status(200).json({ report });
    } catch (err) {
      next(err);
    }
  };

  listSkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.status(200).json({ skills: await this.service.listSkills(status) });
    } catch (err) {
      next(err);
    }
  };

  updateSkill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const skill = await this.service.updateSkillStatus(
        req.user!.id,
        String(req.params.id),
        req.body.status,
        req.ip,
      );
      res.status(200).json({ skill });
    } catch (err) {
      next(err);
    }
  };

  analytics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30)));
      res.status(200).json(await this.service.getAnalytics(days));
    } catch (err) {
      next(err);
    }
  };

  activity = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({ activity: await this.service.getActivity() });
    } catch (err) {
      next(err);
    }
  };

  systemHealth = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json(await this.service.getSystemHealth());
    } catch (err) {
      next(err);
    }
  };

  dbOverview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({ tables: await this.service.getDbOverview(req.user!.id, req.ip) });
    } catch (err) {
      next(err);
    }
  };

  dbTable = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
      const data = await this.service.inspectTable(
        req.user!.id,
        String(req.params.name),
        page,
        limit,
        req.ip,
      );
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  };

  dbErrors = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({ errors: await this.service.getDbErrors() });
    } catch (err) {
      next(err);
    }
  };
}
