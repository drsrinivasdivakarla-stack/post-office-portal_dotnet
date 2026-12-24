import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { HttpError } from '../../domain/errors.js';

/** Register middleware shared by all HTTP routes. */
export function registerCommonMiddleware(app: Express) {
  app.use(cors());
  app.use(express.json());
}

/** Last middleware in the app: converts thrown errors into API responses. */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (
    error instanceof HttpError ||
    (error as HttpError)?.name === 'HttpError'
  ) {
    const httpError = error as HttpError;
    return res.status(httpError.status).json({ error: httpError.message });
  }

  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
}
