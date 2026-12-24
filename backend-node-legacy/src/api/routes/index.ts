import express, { NextFunction, Request, Response } from 'express';
import { DataStore } from '../../application/ports/data-store.js';
import { PostOfficeUseCases } from '../../application/use-cases/post-office-use-cases.js';
import { CountryUseCases } from '../../application/use-cases/country-use-cases.js';
import { DashboardUseCases } from '../../application/use-cases/dashboard-use-cases.js';
import { MasterDataUseCases } from '../../application/use-cases/master-data-use-cases.js';
import { ShipmentUseCases } from '../../application/use-cases/shipment-use-cases.js';
import {
  createSession,
  removeSession,
  requireAdmin,
  requireAuthentication,
} from '../middleware/auth.middleware.js';
import { HttpError } from '../../domain/errors.js';
import { MASTER_KINDS } from '../../domain/master.js';
import {
  toPostOfficeDto,
  toShipmentDto,
  toShipmentPageDto,
} from '../../dto/index.js';

const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined);

// Demo accounts only; replace with real auth / SSO.
const USERS: Record<string, { password: string; role: 'ADMIN' | 'USER' }> = {
  admin: { password: 'admin@123', role: 'ADMIN' },
  user: { password: 'user@123', role: 'USER' },
};
type Handler = (req: Request, res: Response) => unknown;
const h =
  (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };

export function createApiRouter(ds: DataStore, requireAuth = true) {
  const router = express.Router();
  const shipments = new ShipmentUseCases(ds);
  const postOffices = new PostOfficeUseCases(ds);
  const countries = new CountryUseCases(ds);
  const dashboard = new DashboardUseCases(ds);
  const masterData = new MasterDataUseCases(ds);

  // Authentication endpoints are public so users can sign in and out.
  router.post('/auth/login', (req, res) => {
    const { username, password } = req.body ?? {};
    const user =
      typeof username === 'string' && Object.hasOwn(USERS, username)
        ? USERS[username]
        : undefined;
    if (!user || user.password !== password)
      throw new HttpError(401, 'Invalid username or password');

    const token = createSession(username, user.role);
    res.json({ token, username, role: user.role });
  });

  router.post('/auth/logout', (req, res) => {
    removeSession(req.headers.authorization);
    res.status(204).end();
  });

  if (requireAuth) {
    router.use(requireAuthentication);
  }

  const adminOnly = requireAuth
    ? requireAdmin
    : (_req: Request, _res: Response, next: NextFunction) => next();

  router.get('/countries', (_req, res) => res.json(countries.list()));
  router.get('/countries/suggest/:code', adminOnly, (req, res) =>
    res.json(countries.suggest(req.params.code)),
  );
  router.post(
    '/countries',
    adminOnly,
    h(async (req, res) => {
      res.status(201).json(await countries.add(req.body ?? {}));
    }),
  );
  router.delete(
    '/countries/:code',
    adminOnly,
    h(async (req, res) => {
      await countries.remove(req.params.code);
      res.status(204).end();
    }),
  );
  router.get(
    '/lookup/:country/:zip',
    h(async (req, res) =>
      res.json(await countries.lookup(req.params.country, req.params.zip)),
    ),
  );

  router.get(
    '/master',
    h(async (_req, res) => res.json(await masterData.list())),
  );
  router.put(
    '/master/:kind',
    adminOnly,
    h(async (req, res) => {
      const kind = req.params.kind;
      if (!MASTER_KINDS.includes(kind as (typeof MASTER_KINDS)[number]))
        throw new HttpError(404, 'Unknown master data list');
      res.json(
        await masterData.replace(
          kind as (typeof MASTER_KINDS)[number],
          req.body,
        ),
      );
    }),
  );
  router.get(
    '/stats',
    h(async (req, res) => {
      const stats = await dashboard.getStats(str(req.query.country));
      res.json({ ...stats, recent: stats.recent.map(toShipmentDto) });
    }),
  );

  router.get(
    '/post-offices',
    h(async (req, res) =>
      res.json(
        (await postOffices.list(str(req.query.country))).map(toPostOfficeDto),
      ),
    ),
  );
  router.get(
    '/post-offices/:id',
    h(async (req, res) =>
      res.json(toPostOfficeDto(await postOffices.get(req.params.id))),
    ),
  );
  router.post(
    '/post-offices',
    h(async (req, res) =>
      res
        .status(201)
        .json(toPostOfficeDto(await postOffices.create(req.body ?? {}))),
    ),
  );
  router.put(
    '/post-offices/:id',
    h(async (req, res) =>
      res.json(
        toPostOfficeDto(
          await postOffices.update(req.params.id, req.body ?? {}),
        ),
      ),
    ),
  );
  router.delete(
    '/post-offices/:id',
    h(async (req, res) => {
      await postOffices.remove(req.params.id);
      res.status(204).end();
    }),
  );

  router.get(
    '/shipments',
    h(async (req, res) => {
      const query = req.query;
      const status = str(query.status);
      const type = str(query.type);
      const weightBand = str(query.weightBand);
      const page = await shipments.list({
        status,
        type,
        weightBand,
        locationId: str(query.locationId),
        country: str(query.country),
        shipmentNumber: str(query.shipmentNumber),
        page: Number(query.page) || 1,
        pageSize: Number(query.pageSize) || 10,
      });
      res.json(toShipmentPageDto(page));
    }),
  );
  router.get(
    '/shipments/:id',
    h(async (req, res) =>
      res.json(toShipmentDto(await shipments.get(req.params.id))),
    ),
  );
  router.post(
    '/shipments',
    h(async (req, res) => {
      const shipment = await shipments.create(req.body ?? {});
      res.status(201).json(toShipmentDto(shipment));
    }),
  );
  router.put(
    '/shipments/:id',
    h(async (req, res) =>
      res.json(
        toShipmentDto(await shipments.update(req.params.id, req.body ?? {})),
      ),
    ),
  );
  router.delete(
    '/shipments/:id',
    h(async (req, res) => {
      await shipments.remove(req.params.id);
      res.status(204).end();
    }),
  );

  return router;
}
