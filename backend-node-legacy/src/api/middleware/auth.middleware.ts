import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../domain/errors.js';

export type Role = 'ADMIN' | 'USER';
type Session = { username: string; role: Role };

const sessions = new Map<string, Session>();

export function createSession(username: string, role: Role) {
  const token = randomUUID();
  sessions.set(token, { username, role });
  return token;
}

export function removeSession(authorization: string | undefined) {
  sessions.delete((authorization ?? '').replace('Bearer ', ''));
}

export function requireAuthentication(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = (req.headers.authorization ?? '').replace('Bearer ', '');
  const session = sessions.get(token);
  if (!session) throw new HttpError(401, 'Not authenticated');

  res.locals.role = session.role;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (res.locals.role !== 'ADMIN')
    throw new HttpError(403, 'Only an admin can do this');
  next();
}
