import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Store } from '../src/store.js';

let store: Store, app: ReturnType<typeof createApp>, a: string, b: string;

beforeEach(() => {
  store = new Store();
  app = createApp(store, false);
  a = store.addOffice({ zipCode: '1011AB', name: 'A' }).id;
  b = store.addOffice({ zipCode: '3011AD', name: 'B' }).id;
});

describe('weight bands', () => {
  it('maps kg to band', () => {
    expect(store.master.bandOf(0.9)).toBe('LT_1KG');
    expect(store.master.bandOf(1)).toBe('BETWEEN_1_5KG');
    expect(store.master.bandOf(5)).toBe('BETWEEN_1_5KG');
    expect(store.master.bandOf(5.1)).toBe('GT_5KG');
  });
});

describe('post offices', () => {
  it('rejects duplicate zip', async () => {
    await request(app).post('/api/post-offices').send({ zipCode: '1011 ab', name: 'X' }).expect(409);
  });
  it('cannot delete office with shipments', async () => {
    store.addShipment({ type: 'LETTER', weightKg: 0.1, originId: a, destinationId: b });
    await request(app).delete(`/api/post-offices/${a}`).expect(409);
    await request(app).delete(`/api/post-offices/${store.addOffice({ zipCode: '3511AA', name: 'C' }).id}`).expect(204);
  });
});

describe('post office rules', () => {
  it('rejects duplicate name (case-insensitive) and ZIP change', async () => {
    await request(app).post('/api/post-offices').send({ zipCode: '2511CV', name: 'a' }).expect(409);
    await request(app).put(`/api/post-offices/${a}`).send({ zipCode: '2511CV' }).expect(400);
    await request(app).put(`/api/post-offices/${a}`).send({ name: 'B' }).expect(409);
    await request(app).put(`/api/post-offices/${a}`).send({ zipCode: '1011 ab', name: 'A renamed' }).expect(200);
  });
});

describe('multi-country', () => {
  it('lists countries with NL default and validates per country', async () => {
    const c = await request(app).get('/api/countries').expect(200);
    expect(c.body.find((x: any) => x.isDefault).code).toBe('NL');
    await request(app).post('/api/post-offices').send({ country: 'IN', zipCode: '1011AB', name: 'Bad' }).expect(400);
    const ok = await request(app).post('/api/post-offices').send({ country: 'IN', zipCode: '110001', name: 'Delhi GPO' }).expect(201);
    expect(ok.body.country).toBe('IN');
    await request(app).post('/api/post-offices').send({ country: 'IN', zipCode: '110001', name: 'Other' }).expect(409);
    await request(app).put(`/api/post-offices/${ok.body.id}`).send({ country: 'NL' }).expect(400);
    await request(app).post('/api/post-offices').send({ country: 'FR', zipCode: '75001', name: 'Paris' }).expect(400);
  });
});

describe('country scope', () => {
  it('filters offices, shipments and stats by country', async () => {
    const d = store.addOffice({ country: 'IN', zipCode: '110001', name: 'Delhi' }).id;
    store.addShipment({ type: 'LETTER', weightKg: 1, originId: a, destinationId: b });
    store.addShipment({ type: 'LETTER', weightKg: 1, originId: d, destinationId: d });
    expect((await request(app).get('/api/post-offices?country=IN')).body).toHaveLength(1);
    expect((await request(app).get('/api/shipments?country=NL')).body.total).toBe(1);
    expect((await request(app).get('/api/shipments')).body.total).toBe(2);
    expect((await request(app).get('/api/stats?country=IN')).body).toMatchObject({ total: 1, offices: 1 });
  });
});

describe('admin countries', () => {
  it('suggests, adds, uses and removes a country', async () => {
    const s = await request(app).get('/api/countries/suggest/de').expect(200);
    expect(s.body).toMatchObject({ code: 'DE', name: 'Germany', hasLookup: true });
    await request(app).get('/api/countries/suggest/ZZ').expect(400);
    await request(app).post('/api/countries').send({ code: 'DE' }).expect(201);
    await request(app).post('/api/countries').send({ code: 'DE' }).expect(409);
    const o = await request(app).post('/api/post-offices').send({ country: 'DE', zipCode: '10115', name: 'Berlin Mitte' }).expect(201);
    await request(app).post('/api/post-offices').send({ country: 'DE', zipCode: 'ABC', name: 'Bad' }).expect(400);
    await request(app).delete('/api/countries/DE').expect(409);
    await request(app).delete(`/api/post-offices/${o.body.id}`).expect(204);
    await request(app).delete('/api/countries/DE').expect(204);
    await request(app).delete('/api/countries/NL').expect(400);
  });
});

describe('shipment numbers', () => {
  it('are generated per country and cannot be set or changed', async () => {
    const d = store.addOffice({ country: 'IN', zipCode: '110001', name: 'Delhi' }).id;
    const n1 = await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 1, originId: a, destinationId: b }).expect(201);
    const n2 = await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 1, originId: d, destinationId: d }).expect(201);
    const n3 = await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 1, originId: a, destinationId: b }).expect(201);
    expect([n1.body.shipmentNumber, n2.body.shipmentNumber, n3.body.shipmentNumber]).toEqual(['NL-000001', 'IN-000001', 'NL-000002']);
    await request(app).post('/api/shipments').send({ shipmentNumber: 'X', type: 'LETTER', weightKg: 1, originId: a, destinationId: b }).expect(400);
    await request(app).put(`/api/shipments/${n1.body.id}`).send({ shipmentNumber: 'X' }).expect(400);
    await request(app).post('/api/shipments').send({ type: 'BAD', weightKg: 1, originId: a, destinationId: b }).expect(400);
    const n4 = await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 1, originId: a, destinationId: b }).expect(201);
    expect(n4.body.shipmentNumber).toBe('NL-000003'); // failed save did not use up a number
  });
});

describe('master data', () => {
  const put = (kind: string, body: unknown) => request(app).put(`/api/master/${kind}`).send(body as object);
  it('adds a type, which is then usable; used types cannot be removed', async () => {
    const m = (await put('types', [{ code: 'LETTER', label: 'Letter' }, { code: 'PACKAGE', label: 'Package' }, { label: 'Parcel Post' }]).expect(200)).body;
    expect(m.types[2].code).toBe('PARCEL_POST');
    await request(app).post('/api/shipments').send({ type: 'PARCEL_POST', weightKg: 1, originId: a, destinationId: b }).expect(201);
    await put('types', [{ code: 'LETTER', label: 'Letter' }, { code: 'PACKAGE', label: 'Package' }]).expect(409);
    await put('types', [{ label: 'Same' }, { label: 'same' }]).expect(400);
  });
  it('validates statuses and re-bands shipments when weight bands change', async () => {
    await put('statuses', [{ label: 'Open', final: false }]).expect(400);
    const s = (await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: 3, originId: a, destinationId: b }).expect(201)).body;
    expect(s.weightBand).toBe('BETWEEN_1_5KG');
    await put('weightBands', [{ code: 'LT_1KG', label: 'Light', maxKg: 2, inclusive: false }, { code: 'BETWEEN_1_5KG', label: 'Heavy', maxKg: null }]).expect(200);
    expect((await request(app).get(`/api/shipments/${s.id}`)).body.weightBand).toBe('BETWEEN_1_5KG');
    await put('weightBands', [{ code: 'A', label: 'A', maxKg: 5 }, { code: 'B', label: 'B', maxKg: 5 }, { label: 'C' }]).expect(400);
    await put('weightBands', [{ label: 'All', maxKg: 5 }]).expect(400);
  });
});

describe('post office address', () => {
  it('validates Dutch postcode and stores address', async () => {
    await request(app).post('/api/post-offices').send({ zipCode: '12345', name: 'X' }).expect(400);
    const r = await request(app).post('/api/post-offices').send({ zipCode: '2511 cv', name: 'Den Haag', city: 'Den Haag', street: 'Spui' }).expect(201);
    expect(r.body).toMatchObject({ zipCode: '2511CV', city: 'Den Haag', street: 'Spui' });
  });
  it('rejects bad postcode lookup without calling the service', async () => {
    await request(app).get('/api/lookup/NL/abc').expect(400);
    await request(app).get('/api/lookup/XX/1234').expect(400);
  });
});

describe('shipments', () => {
  it('creates, updates (move + status) and deletes', async () => {
    const c = await request(app).post('/api/shipments').send({ type: 'PACKAGE', weightKg: 3, originId: a, destinationId: b }).expect(201);
    expect(c.body.weightBand).toBe('BETWEEN_1_5KG');
    expect(c.body.status).toBe('ORIGIN_PROCESSED');
    const u = await request(app).put(`/api/shipments/${c.body.id}`).send({ status: 'DELIVERED', locationId: b, weightKg: 6 }).expect(200);
    expect(u.body).toMatchObject({ status: 'DELIVERED', locationId: b, weightBand: 'GT_5KG' });
    await request(app).delete(`/api/shipments/${c.body.id}`).expect(204);
    await request(app).get(`/api/shipments/${c.body.id}`).expect(404);
  });
  it('validates input', async () => {
    await request(app).post('/api/shipments').send({ type: 'BOX', weightKg: 1, originId: a, destinationId: b }).expect(400);
    await request(app).post('/api/shipments').send({ type: 'LETTER', weightKg: -1, originId: a, destinationId: b }).expect(400);
  });
  it('pages and filters', async () => {
    for (let i = 0; i < 12; i++)
      store.addShipment({ type: 'LETTER', weightKg: i < 6 ? 0.5 : 9, originId: a, destinationId: b, locationId: i < 4 ? a : b, status: i < 3 ? 'DELIVERED' : 'ORIGIN_PROCESSED' });
    const p = await request(app).get('/api/shipments?page=2&pageSize=5').expect(200);
    expect(p.body).toMatchObject({ total: 12, page: 2, pageSize: 5 });
    expect(p.body.items).toHaveLength(5);
    expect((await request(app).get('/api/shipments?status=DELIVERED')).body.total).toBe(3);
    expect((await request(app).get(`/api/shipments?locationId=${a}`)).body.total).toBe(4);
    expect((await request(app).get('/api/shipments?weightBand=GT_5KG')).body.total).toBe(6);
    expect((await request(app).get('/api/shipments?shipmentNumber=NL-000003')).body.total).toBe(1);
    await request(app).get('/api/shipments?status=NOPE').expect(400);
  });
});

describe('auth', () => {
  it('blocks unauthenticated, allows after login', async () => {
    const secured = createApp(store);
    const login = (u: string, p: string) => request(secured).post('/api/auth/login').send({ username: u, password: p });
    const adm = (await login('admin', 'admin@123').expect(200)).body;
    const usr = (await login('user', 'user@123').expect(200)).body;
    expect([adm.role, usr.role]).toEqual(['ADMIN', 'USER']);
    await request(secured).post('/api/countries').set('Authorization', `Bearer ${usr.token}`).send({ code: 'FR' }).expect(403);
    await request(secured).put('/api/master/types').set('Authorization', `Bearer ${usr.token}`).send([{ label: 'X' }]).expect(403);
    await request(secured).get('/api/master').set('Authorization', `Bearer ${usr.token}`).expect(200);
    await request(secured).post('/api/countries').set('Authorization', `Bearer ${adm.token}`).send({ code: 'FR' }).expect(201);
    await request(secured).delete('/api/countries/FR').set('Authorization', `Bearer ${adm.token}`).expect(204);
    await request(secured).get('/api/shipments').expect(401);
    await request(secured).post('/api/auth/login').send({ username: 'admin', password: 'bad' }).expect(401);
    const l = await request(secured).post('/api/auth/login').send({ username: 'admin', password: 'admin@123' }).expect(200);
    await request(secured).get('/api/shipments').set('Authorization', `Bearer ${l.body.token}`).expect(200);
  });
  it('returns stats', async () => {
    store.addShipment({ type: 'LETTER', weightKg: 0.1, originId: a, destinationId: b });
    const r = await request(app).get('/api/stats').expect(200);
    expect(r.body).toMatchObject({ total: 1, inTransit: 1, delivered: 0, offices: 2 });
  });
});
