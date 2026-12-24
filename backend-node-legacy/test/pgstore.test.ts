import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Db, PgStore } from '../src/pgstore.js';

/** Runs the API on the PostgreSQL store, using an in-process PostgreSQL engine. */
let db: PGlite, app: ReturnType<typeof createApp>, a: string, b: string, inOffice: string;

const wrap = (pg: PGlite): Db => ({
  query: (t, p) => pg.query(t, p as any[]),
  transaction: (fn) => pg.transaction((tx) => fn({ query: (t, p) => tx.query(t, p as any[]) })),
});

beforeEach(async () => {
  db = new PGlite();
  for (const f of ['01_schema.sql', '02_master_data.sql']) await db.exec(readFileSync(new URL(`../db/${f}`, import.meta.url), 'utf8'));
  const store = new PgStore(wrap(db), 'PO_SAMPLE');
  await store.init();
  app = createApp(store, false);
  a = (await request(app).post('/api/post-offices').send({ zipCode: '1011ab', name: 'Amsterdam', city: 'Amsterdam' }).expect(201)).body.id;
  b = (await request(app).post('/api/post-offices').send({ zipCode: '3011AD', name: 'Rotterdam' }).expect(201)).body.id;
  inOffice = (await request(app).post('/api/post-offices').send({ country: 'IN', zipCode: '110001', name: 'Delhi GPO' }).expect(201)).body.id;
});

const ship = (over: object = {}) =>
  request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 1, originId: a, destinationId: b, ...over });

describe('postgres store', () => {
  it('reports its storage mode', async () => {
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok', storage: 'postgres' });
  });

  it('post office rules', async () => {
    const list = (await request(app).get('/api/post-offices?country=NL')).body;
    expect(list.map((o: any) => o.zipCode)).toEqual(['1011AB', '3011AD']);
    await request(app).post('/api/post-offices').send({ zipCode: '1011 AB', name: 'Other' }).expect(409);
    await request(app).post('/api/post-offices').send({ zipCode: '2511CV', name: 'amsterdam' }).expect(409);
    await request(app).post('/api/post-offices').send({ zipCode: '12345', name: 'Bad' }).expect(400);
    await request(app).put(`/api/post-offices/${a}`).send({ zipCode: '2511CV' }).expect(400);
    const u = await request(app).put(`/api/post-offices/${a}`).send({ name: 'Amsterdam Centraal', city: 'Amsterdam' }).expect(200);
    expect(u.body).toMatchObject({ name: 'Amsterdam Centraal', zipCode: '1011AB', country: 'NL' });
    await request(app).get('/api/post-offices/not-a-uuid').expect(404);
  });

  it('numbers shipments per country and blocks number changes', async () => {
    const s1 = (await ship().expect(201)).body;
    const s2 = (await ship({ type: 'PACKAGE', weightKg: 3 }).expect(201)).body;
    const s3 = (await ship({ originId: inOffice, destinationId: inOffice }).expect(201)).body;
    expect([s1.shipmentNumber, s2.shipmentNumber, s3.shipmentNumber]).toEqual(['NL-000001', 'NL-000002', 'IN-000001']);
    expect(s2.weightBand).toBe('BETWEEN_1_5KG');
    expect(s1.status).toBe('ORIGIN_PROCESSED');
    await ship({ shipmentNumber: 'X' }).expect(400);
    await ship({ type: 'BOX' }).expect(400);
    await request(app).put(`/api/shipments/${s1.id}`).send({ shipmentNumber: 'X' }).expect(400);
  });

  it('updates, moves, filters, pages and deletes shipments', async () => {
    for (let i = 0; i < 12; i++) await ship({ weightKg: i < 6 ? 0.5 : 9 }).expect(201);
    const p = (await request(app).get('/api/shipments?page=2&pageSize=5')).body;
    expect(p).toMatchObject({ total: 12, page: 2, pageSize: 5 });
    expect(p.items).toHaveLength(5);
    expect((await request(app).get('/api/shipments?weightBand=GT_5KG')).body.total).toBe(6);
    expect((await request(app).get('/api/shipments?shipmentNumber=000003')).body.total).toBe(1);
    expect((await request(app).get(`/api/shipments?locationId=${a}`)).body.total).toBe(12);
    expect((await request(app).get('/api/shipments?country=IN')).body.total).toBe(0);
    await request(app).get('/api/shipments?status=NOPE').expect(400);

    const id = p.items[0].id;
    const u = (await request(app).put(`/api/shipments/${id}`).send({ status: 'DELIVERED', locationId: b, weightKg: 4 }).expect(200)).body;
    expect(u).toMatchObject({ status: 'DELIVERED', locationId: b, weightBand: 'BETWEEN_1_5KG' });
    expect((await request(app).get('/api/shipments?status=DELIVERED')).body.total).toBe(1);

    await request(app).delete(`/api/post-offices/${a}`).expect(409);
    await request(app).delete(`/api/shipments/${id}`).expect(204);
    await request(app).get(`/api/shipments/${id}`).expect(404);
  });

  it('master data: add, in-use protection, swap names, re-band', async () => {
    const put = (k: string, body: unknown) => request(app).put(`/api/master/${k}`).send(body as object);
    const t = (await put('types', [{ code: 'LETTER', label: 'Letter' }, { code: 'PACKAGE', label: 'Package' }, { label: 'Parcel Post' }]).expect(200)).body;
    expect(t.types.map((x: any) => x.code)).toEqual(['LETTER', 'PACKAGE', 'PARCEL_POST']);
    await ship({ type: 'PARCEL_POST' }).expect(201);
    await put('types', [{ code: 'LETTER', label: 'Letter' }, { code: 'PACKAGE', label: 'Package' }]).expect(409);
    // swap two names in one save
    await put('types', [{ code: 'LETTER', label: 'Package' }, { code: 'PACKAGE', label: 'Letter' }, { code: 'PARCEL_POST', label: 'Parcel Post' }]).expect(200);
    expect((await request(app).get('/api/master')).body.types[0].label).toBe('Package');

    await put('statuses', [{ code: 'ORIGIN_PROCESSED', label: 'A' }, { code: 'DESTINATION_PROCESSED', label: 'B' }, { code: 'DELIVERED', label: 'C' }]).expect(400); // no final step
    await put('statuses', [{ label: 'Open', final: true }]).expect(409); // used statuses cannot be removed

    const s = (await ship({ weightKg: 3 }).expect(201)).body;
    await put('weightBands', [{ code: 'LT_1KG', label: 'Light', maxKg: 2, inclusive: false }, { code: 'BETWEEN_1_5KG', label: 'Heavy', maxKg: null }]).expect(200);
    expect((await request(app).get(`/api/shipments/${s.id}`)).body.weightBand).toBe('BETWEEN_1_5KG');
    await put('weightBands', [{ code: 'LT_1KG', label: 'Light', maxKg: 5, inclusive: true }, { label: 'Rest' }]).expect(200);
    expect((await request(app).get(`/api/shipments/${s.id}`)).body.weightBand).toBe('LT_1KG');
    // data is really in the database
    expect((await db.query(`SELECT count(*)::int n FROM "PO_SAMPLE".weight_bands`)).rows[0].n).toBe(2);
  });

  it('countries are saved in the database; admin rules still apply', async () => {
    await request(app).post('/api/countries').send({ code: 'DE' }).expect(201);
    expect((await db.query(`SELECT lookup_provider FROM "PO_SAMPLE".countries WHERE code='DE'`)).rows[0].lookup_provider).toBe('Zippopotam.us');
    const o = (await request(app).post('/api/post-offices').send({ country: 'DE', zipCode: '10115', name: 'Berlin Mitte' }).expect(201)).body;
    await request(app).delete('/api/countries/DE').expect(409);
    await request(app).delete(`/api/post-offices/${o.id}`).expect(204);
    await request(app).delete('/api/countries/DE').expect(204);
    expect((await db.query(`SELECT count(*)::int n FROM "PO_SAMPLE".countries WHERE code='DE'`)).rows[0].n).toBe(0);
  });

  it('dashboard stats', async () => {
    await ship().expect(201);
    await ship({ status: 'DELIVERED', locationId: b }).expect(201);
    await ship({ originId: inOffice, destinationId: inOffice }).expect(201);
    const all = (await request(app).get('/api/stats')).body;
    expect(all).toMatchObject({ total: 3, delivered: 1, inTransit: 2, offices: 3 });
    const nl = (await request(app).get('/api/stats?country=NL')).body;
    expect(nl).toMatchObject({ total: 2, offices: 2 });
    expect(nl.byLocation.find((x: any) => x.key.startsWith('3011AD')).count).toBe(1);
    expect(nl.byRoute[0].key).toBe('1011AB \u2192 3011AD');
  });
});
