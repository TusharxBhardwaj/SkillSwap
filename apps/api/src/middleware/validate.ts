import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { ValidationError } from './errorHandler.js';

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const details: Record<string, unknown> = {};

    if (schemas.params) {
      const res = schemas.params.safeParse(req.params);
      if (!res.success) details.params = res.error.flatten().fieldErrors;
      else req.params = res.data as Record<string, string>;
    }

    if (schemas.query) {
      const res = schemas.query.safeParse(req.query);
      if (!res.success) details.query = res.error.flatten().fieldErrors;
      else req.query = res.data as Request['query'];
    }

    if (schemas.body) {
      const res = schemas.body.safeParse(req.body);
      if (!res.success) details.body = res.error.flatten().fieldErrors;
      else req.body = res.data;
    }

    if (Object.keys(details).length > 0) {
      next(new ValidationError('Invalid request data', details));
      return;
    }

    next();
  };
}
