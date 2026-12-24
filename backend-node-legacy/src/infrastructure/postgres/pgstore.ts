import pg from 'pg';
import {
  CountryConfig,
  getCountry,
  normalizePostal,
  registerStoredCountry,
} from '../../countries.js';
import {
  buildStats,
  DataStore,
  OfficeInput,
  ShipmentInput,
} from '../../application/ports/data-store.js';
import { HttpError } from '../../domain/errors.js';
import { MasterData, MasterKind } from '../../domain/master.js';
import {
  Page,
  PostOffice,
  Shipment,
  ShipmentFilter,
} from '../../domain/models.js';
import { pickAddress } from '../memory/store.js';

/** Minimal database access, so tests can use another PostgreSQL engine. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}
export interface Db extends Queryable {
  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

export class PgPoolDb implements Db {
  constructor(private pool: pg.Pool) {}
  query(text: string, params?: unknown[]) {
    return this.pool.query(text, params as any[]);
  }
  async transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      const r = await fn({ query: (t, p) => c.query(t, p as any[]) });
      await c.query('COMMIT');
      return r;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (d: unknown) => new Date(d as string).toISOString();
const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

function mapPgError(e: any): unknown {
  if (e instanceof HttpError) return e;
  if (e?.code === '23505') {
    if (String(e.constraint).includes('zip'))
      return new HttpError(409, 'ZIP code already exists');
    if (String(e.constraint).includes('name'))
      return new HttpError(409, 'A post office with this name already exists');
    return new HttpError(409, 'This value already exists');
  }
  if (e?.code === '23503')
    return new HttpError(409, 'A related record is missing or still in use');
  if (e?.code === '22003')
    return new HttpError(400, 'A number is out of range');
  return e;
}

export class PgStore implements DataStore {
  readonly mode = 'postgres' as const;
  private md = new MasterData();

  constructor(
    private db: Db,
    private schema = 'PO_SAMPLE',
  ) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema))
      throw new Error(`Invalid schema name: ${schema}`);
  }

  private t(table: string) {
    return `"${this.schema}".${table}`;
  }

  async init() {
    await this.db.query('SELECT 1');
    await this.loadMaster();
    const { rows } = await this.db.query(
      `SELECT * FROM ${this.t('countries')} WHERE NOT is_builtin`,
    );
    for (const r of rows) {
      registerStoredCountry({
        code: r.code,
        name: r.name,
        postalLabel: r.postal_label,
        example: r.example,
        pattern: r.pattern,
        provider: r.lookup_provider,
      });
    }
  }

  // ---------- mapping ----------
  private office(r: any): PostOffice {
    return {
      id: r.id,
      country: r.country_code,
      zipCode: r.zip_code,
      name: r.name,
      street: opt(r.street),
      city: opt(r.city),
      municipality: opt(r.municipality),
      province: opt(r.province),
      lat: opt(r.lat),
      lon: opt(r.lon),
    };
  }
  private shipment(r: any): Shipment {
    return {
      id: r.id,
      shipmentNumber: r.shipment_number,
      type: r.type_code,
      status: r.status_code,
      weightKg: Number(r.weight_kg),
      weightBand: r.weight_band_code,
      originId: r.origin_id,
      destinationId: r.destination_id,
      locationId: r.location_id,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
    };
  }

  // ---------- post offices ----------
  async listOffices(country?: string) {
    const { rows } = await this.db.query(
      `SELECT * FROM ${this.t('post_offices')} WHERE ($1::text IS NULL OR country_code = $1) ORDER BY zip_code`,
      [country ?? null],
    );
    return rows.map((r) => this.office(r));
  }

  async getOffice(id: string) {
    const rows = UUID.test(id)
      ? (
          await this.db.query(
            `SELECT * FROM ${this.t('post_offices')} WHERE id = $1`,
            [id],
          )
        ).rows
      : [];
    if (!rows.length) throw new HttpError(404, 'Post office not found');
    return this.office(rows[0]);
  }

  async addOffice(input: OfficeInput) {
    const name = input.name?.trim();
    if (!input.zipCode || !name)
      throw new HttpError(400, 'zipCode and name are required');
    const country = getCountry(input.country).code;
    const zip = normalizePostal(country, input.zipCode);
    const a = pickAddress(input);
    try {
      const { rows } = await this.db.query(
        `INSERT INTO ${this.t('post_offices')} (country_code, zip_code, name, street, city, municipality, province, lat, lon)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [
          country,
          zip,
          name,
          a.street ?? null,
          a.city ?? null,
          a.municipality ?? null,
          a.province ?? null,
          a.lat ?? null,
          a.lon ?? null,
        ],
      );
      return this.office(rows[0]);
    } catch (e) {
      throw mapPgError(e);
    }
  }

  async updateOffice(id: string, input: OfficeInput) {
    const cur = await this.getOffice(id);
    const name = input.name?.trim() ?? cur.name;
    if (!name) throw new HttpError(400, 'name cannot be empty');
    if (
      input.country !== undefined &&
      getCountry(input.country).code !== cur.country
    ) {
      throw new HttpError(
        400,
        'Country cannot be changed once the post office is added',
      );
    }
    if (
      input.zipCode !== undefined &&
      normalizePostal(cur.country, input.zipCode) !== cur.zipCode
    ) {
      throw new HttpError(
        400,
        'ZIP code cannot be changed once the post office is added',
      );
    }
    const n = { ...cur, ...pickAddress(input), name };
    try {
      const { rows } = await this.db.query(
        `UPDATE ${this.t('post_offices')} SET name=$2, street=$3, city=$4, municipality=$5, province=$6, lat=$7, lon=$8, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [
          id,
          n.name,
          n.street ?? null,
          n.city ?? null,
          n.municipality ?? null,
          n.province ?? null,
          n.lat ?? null,
          n.lon ?? null,
        ],
      );
      return this.office(rows[0]);
    } catch (e) {
      throw mapPgError(e);
    }
  }

  async removeOffice(id: string) {
    await this.getOffice(id);
    const used = await this.db.query(
      `SELECT 1 FROM ${this.t('shipments')} WHERE origin_id=$1 OR destination_id=$1 OR location_id=$1 LIMIT 1`,
      [id],
    );
    if (used.rows.length)
      throw new HttpError(409, 'Post office still has shipments');
    await this.db.query(`DELETE FROM ${this.t('post_offices')} WHERE id=$1`, [
      id,
    ]);
  }

  // ---------- shipments ----------
  private shipmentWhere(f: ShipmentFilter) {
    const params: unknown[] = [];
    const where: string[] = [];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (f.country) add('o.country_code = ?', f.country);
    if (f.status) add('s.status_code = ?', f.status);
    if (f.locationId) add('s.location_id = ?', f.locationId);
    if (f.weightBand) add('s.weight_band_code = ?', f.weightBand);
    if (f.type) add('s.type_code = ?', f.type);
    const q = f.shipmentNumber?.trim();
    if (q)
      add(
        `s.shipment_number ILIKE ? ESCAPE '\\'`,
        `%${q.replace(/[\\%_]/g, '\\$&')}%`,
      );
    return {
      params,
      where: where.length ? `WHERE ${where.join(' AND ')}` : '',
    };
  }

  private fromShipments() {
    return `FROM ${this.t('shipments')} s JOIN ${this.t('post_offices')} o ON o.id = s.origin_id`;
  }

  async listShipments(f: ShipmentFilter): Promise<Page<Shipment>> {
    const page = Math.max(1, Math.floor(f.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(f.pageSize ?? 10)));
    if (f.locationId && !UUID.test(f.locationId))
      return { items: [], total: 0, page, pageSize };
    const { params, where } = this.shipmentWhere(f);
    const total = (
      await this.db.query(
        `SELECT count(*)::int AS n ${this.fromShipments()} ${where}`,
        params,
      )
    ).rows[0].n;
    const { rows } = await this.db.query(
      `SELECT s.* ${this.fromShipments()} ${where} ORDER BY s.created_at DESC, s.shipment_number DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return { items: rows.map((r) => this.shipment(r)), total, page, pageSize };
  }

  async getShipment(id: string) {
    const rows = UUID.test(id)
      ? (
          await this.db.query(
            `SELECT * FROM ${this.t('shipments')} WHERE id=$1`,
            [id],
          )
        ).rows
      : [];
    if (!rows.length) throw new HttpError(404, 'Shipment not found');
    return this.shipment(rows[0]);
  }

  private assertWeight(w: unknown) {
    if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0)
      throw new HttpError(400, 'weightKg must be a positive number');
  }

  async addShipment(input: ShipmentInput) {
    const m = this.md;
    const { type, weightKg, originId, destinationId } = input;
    if (!type || !m.hasType(type)) throw new HttpError(400, 'Invalid type');
    this.assertWeight(weightKg);
    if (!originId || !destinationId)
      throw new HttpError(400, 'originId and destinationId are required');
    const origin = await this.getOffice(originId);
    await this.getOffice(destinationId);
    const status = input.status ?? m.defaultStatus();
    if (!m.hasStatus(status)) throw new HttpError(400, 'Invalid status');
    const locationId = input.locationId ?? originId;
    await this.getOffice(locationId);
    if (input.shipmentNumber)
      throw new HttpError(400, 'Shipment number is generated automatically');
    try {
      // number and shipment are saved together: if saving fails, the number is not used up
      return await this.db.transaction(async (q) => {
        const num = (
          await q.query(
            `SELECT ${this.t('next_shipment_number')}($1::char(2)) AS n`,
            [origin.country],
          )
        ).rows[0].n;
        const { rows } = await q.query(
          `INSERT INTO ${this.t('shipments')} (shipment_number, type_code, status_code, weight_kg, weight_band_code, origin_id, destination_id, location_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [
            num,
            type,
            status,
            weightKg,
            m.bandOf(weightKg!),
            originId,
            destinationId,
            locationId,
          ],
        );
        return this.shipment(rows[0]);
      });
    } catch (e) {
      throw mapPgError(e);
    }
  }

  async updateShipment(id: string, input: ShipmentInput) {
    const m = this.md;
    const cur = await this.getShipment(id);
    const next = { ...cur };
    if (
      input.shipmentNumber !== undefined &&
      input.shipmentNumber !== cur.shipmentNumber
    ) {
      throw new HttpError(400, 'Shipment number cannot be changed');
    }
    if (input.type !== undefined) {
      if (!m.hasType(input.type)) throw new HttpError(400, 'Invalid type');
      next.type = input.type;
    }
    if (input.status !== undefined) {
      if (!m.hasStatus(input.status))
        throw new HttpError(400, 'Invalid status');
      next.status = input.status;
    }
    if (input.weightKg !== undefined) {
      this.assertWeight(input.weightKg);
      next.weightKg = input.weightKg;
    }
    next.weightBand = m.bandOf(next.weightKg);
    for (const k of ['originId', 'destinationId', 'locationId'] as const) {
      if (input[k] !== undefined) {
        await this.getOffice(input[k]!);
        next[k] = input[k]!;
      }
    }
    try {
      const { rows } = await this.db.query(
        `UPDATE ${this.t('shipments')} SET type_code=$2, status_code=$3, weight_kg=$4, weight_band_code=$5,
           origin_id=$6, destination_id=$7, location_id=$8, updated_at=now() WHERE id=$1 RETURNING *`,
        [
          id,
          next.type,
          next.status,
          next.weightKg,
          next.weightBand,
          next.originId,
          next.destinationId,
          next.locationId,
        ],
      );
      return this.shipment(rows[0]);
    } catch (e) {
      throw mapPgError(e);
    }
  }

  async removeShipment(id: string) {
    await this.getShipment(id);
    await this.db.query(`DELETE FROM ${this.t('shipments')} WHERE id=$1`, [id]);
  }

  // ---------- master data ----------
  private async loadMaster() {
    const [types, statuses, bands] = await Promise.all([
      this.db.query(
        `SELECT * FROM ${this.t('shipment_types')} ORDER BY sort_order, code`,
      ),
      this.db.query(
        `SELECT * FROM ${this.t('shipment_statuses')} ORDER BY sort_order, code`,
      ),
      this.db.query(
        `SELECT * FROM ${this.t('weight_bands')} ORDER BY sort_order, code`,
      ),
    ]);
    if (!types.rows.length || !statuses.rows.length || !bands.rows.length) {
      throw new Error('Master data is empty. Run "npm run db:init" first.');
    }
    this.md = MasterData.fromLists({
      types: types.rows.map((r) => ({ code: r.code, label: r.label })),
      statuses: statuses.rows.map((r) => ({
        code: r.code,
        label: r.label,
        final: r.is_final,
      })),
      weightBands: bands.rows.map((r) => ({
        code: r.code,
        label: r.label,
        maxKg: r.max_kg === null ? null : Number(r.max_kg),
        inclusive: r.inclusive,
      })),
    });
  }

  async getMaster() {
    return this.md;
  }

  async updateMaster(kind: MasterKind, items: unknown) {
    const next = MasterData.fromLists(this.md);
    const usedCol =
      kind === 'types'
        ? 'type_code'
        : kind === 'statuses'
          ? 'status_code'
          : null;
    const used = new Set<string>(
      usedCol
        ? (
            await this.db.query(
              `SELECT DISTINCT ${usedCol} AS c FROM ${this.t('shipments')}`,
            )
          ).rows.map((r) => r.c)
        : [],
    );
    next.replace(kind, items, (code) => used.has(code)); // throws if invalid
    const table = {
      types: 'shipment_types',
      statuses: 'shipment_statuses',
      weightBands: 'weight_bands',
    }[kind];
    const list = next[kind] as any[];
    const keep = list.map((i) => i.code);

    try {
      await this.db.transaction(async (q) => {
        const T = this.t(table);
        // park all names first, so renames/swaps never clash with the unique name rule
        await q.query(`UPDATE ${T} SET label = left('~' || code, 40)`);
        if (kind === 'weightBands')
          await q.query(
            `UPDATE ${T} SET sort_order = 100000 WHERE NOT (code = ANY($1::text[]))`,
            [keep],
          );
        for (const [i, it] of list.entries()) {
          if (kind === 'types') {
            await q.query(
              `INSERT INTO ${T} (code,label,sort_order) VALUES ($1,$2,$3)
              ON CONFLICT (code) DO UPDATE SET label=EXCLUDED.label, sort_order=EXCLUDED.sort_order`,
              [it.code, it.label, i + 1],
            );
          } else if (kind === 'statuses') {
            await q.query(
              `INSERT INTO ${T} (code,label,is_final,sort_order) VALUES ($1,$2,$3,$4)
              ON CONFLICT (code) DO UPDATE SET label=EXCLUDED.label, is_final=EXCLUDED.is_final, sort_order=EXCLUDED.sort_order`,
              [it.code, it.label, it.final, i + 1],
            );
          } else {
            await q.query(
              `INSERT INTO ${T} (code,label,max_kg,inclusive,sort_order) VALUES ($1,$2,$3,$4,$5)
              ON CONFLICT (code) DO UPDATE SET label=EXCLUDED.label, max_kg=EXCLUDED.max_kg, inclusive=EXCLUDED.inclusive, sort_order=EXCLUDED.sort_order`,
              [it.code, it.label, it.maxKg, it.inclusive, i + 1],
            );
          }
        }
        if (kind === 'weightBands') {
          // put every shipment into its (new) band, then drop the removed bands
          await q.query(`UPDATE ${this.t('shipments')} s SET weight_band_code = (
              SELECT b.code FROM ${T} b
              WHERE b.max_kg IS NULL OR (CASE WHEN b.inclusive THEN s.weight_kg <= b.max_kg ELSE s.weight_kg < b.max_kg END)
              ORDER BY b.sort_order LIMIT 1)`);
        }
        await q.query(`DELETE FROM ${T} WHERE NOT (code = ANY($1::text[]))`, [
          keep,
        ]);
      });
    } catch (e) {
      throw mapPgError(e);
    }
    this.md = next;
  }

  // ---------- countries ----------
  async countryAdded(c: CountryConfig) {
    await this.db.query(
      `INSERT INTO ${this.t('countries')} (code, name, postal_label, example, pattern, lookup_provider, is_builtin, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,false,false)`,
      [
        c.code,
        c.name,
        c.postalLabel,
        c.example,
        c.pattern.source,
        c.provider ?? null,
      ],
    );
  }

  async countryRemoved(code: string) {
    await this.db.transaction(async (q) => {
      await q.query(
        `DELETE FROM ${this.t('shipment_counters')} WHERE country_code=$1`,
        [code],
      );
      await q.query(
        `DELETE FROM ${this.t('countries')} WHERE code=$1 AND NOT is_builtin`,
        [code],
      );
    });
  }

  // ---------- dashboard ----------
  async stats(country?: string) {
    const { params, where } = this.shipmentWhere({ country });
    const { rows } = await this.db.query(
      `SELECT s.* ${this.fromShipments()} ${where} ORDER BY s.created_at DESC, s.shipment_number DESC`,
      params,
    );
    return buildStats(
      this.md,
      await this.listOffices(country),
      await this.listOffices(),
      rows.map((r) => this.shipment(r)),
    );
  }
}
