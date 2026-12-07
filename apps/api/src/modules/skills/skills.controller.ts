import type { NextFunction, Request, Response } from 'express';
import type { SkillsService } from './skills.service.js';

export class SkillsController {
  constructor(private readonly service: SkillsService) {}

  listCategories = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const categories = await this.service.listCategories();
      res.status(200).json({ categories });
    } catch (err) {
      next(err);
    }
  };

  listSkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const skills = await this.service.listSkills({ categoryId, q });
      res.status(200).json({ skills });
    } catch (err) {
      next(err);
    }
  };

  trending = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const skills = await this.service.getTrendingSkills(10);
      res.status(200).json({ skills });
    } catch (err) {
      next(err);
    }
  };

  suggest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const suggestion = await this.service.suggestSkill(req.body);
      res.status(201).json({ suggestion });
    } catch (err) {
      next(err);
    }
  };

  getMySkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const skills = await this.service.getMySkills(req.user!.id);
      res.status(200).json({ skills });
    } catch (err) {
      next(err);
    }
  };

  putMySkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const skills = await this.service.replaceMySkills(req.user!.id, req.body.skills);
      res.status(200).json({ skills });
    } catch (err) {
      next(err);
    }
  };
}
