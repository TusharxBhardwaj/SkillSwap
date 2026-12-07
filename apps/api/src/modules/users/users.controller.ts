import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '../../middleware/errorHandler.js';
import type { UsersService } from './users.service.js';

export class UsersController {
  constructor(private readonly service: UsersService) {}

  getMyProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.service.getMyProfile(req.user!.id);
      res.status(200).json({ profile });
    } catch (err) {
      next(err);
    }
  };

  updateMyProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.service.updateMyProfile(req.user!.id, req.body);
      res.status(200).json({ profile });
    } catch (err) {
      next(err);
    }
  };

  replaceAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.service.replaceAvailability(req.user!.id, req.body.slots);
      res.status(200).json({ profile });
    } catch (err) {
      next(err);
    }
  };

  uploadAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        throw new ValidationError('Avatar image file is required');
      }
      const result = await this.service.uploadAvatar(req.user!.id, req.file.buffer);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.service.updateSettings(req.user!.id, req.body);
      res.status(200).json({ profile });
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.changePassword(
        req.user!.id,
        req.body.currentPassword,
        req.body.newPassword,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  exportMyData = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.exportMyData(req.user!.id);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  };

  deleteMyAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.deleteMyAccount(req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  getPublicProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.service.getPublicProfile(String(req.params.id), req.user?.id);
      res.status(200).json({ profile });
    } catch (err) {
      next(err);
    }
  };
}
