import { randomUUID } from 'node:crypto';
import {
  DEFAULT_COUNTRY,
  getCountry,
  normalizePostal,
} from '../../countries.js';
import { HttpError } from '../../domain/errors.js';
import { MasterData, MasterKind } from '../../domain/master.js';
import type {
  OfficeInput,
  ShipmentInput,
} from '../../application/ports/data-store.js';
export { HttpError };
import {
  Page,
  PostOffice,
  Shipment,
  ShipmentFilter,
} from '../../domain/models.js';

export type {
  OfficeInput,
  ShipmentInput,
} from '../../application/ports/data-store.js';

export function pickAddress(i: OfficeInput) {
  const out: Partial<PostOffice> = {};
  for (const k of ['street', 'city', 'municipality', 'province'] as const)
    if (typeof i[k] === 'string') out[k] = i[k]!.trim();
  for (const k of ['lat', 'lon'] as const)
    if (typeof i[k] === 'number') out[k] = i[k];
  return out;
}
export class Store {
  private offices = new Map<string, PostOffice>();
  private shipments = new Map<string, Shipment>();
  master = new MasterData();

  updateMaster(kind: MasterKind, items: unknown) {
    this.master.replace(
      kind,
      items,
      (code) =>
        [...this.shipments.values()].some(
          (s) => (kind === 'types' ? s.type : s.status) === code,
        ) && kind !== 'weightBands',
    );
    if (kind === 'weightBands') {
      for (const s of this.shipments.values())
        s.weightBand = this.master.bandOf(s.weightKg);
    }
  }

  // ---- Post offices ----
  listOffices(country?: string): PostOffice[] {
    return [...this.offices.values()]
      .filter((o) => !country || o.country === country)
      .sort((a, b) => a.zipCode.localeCompare(b.zipCode));
  }

  getOffice(id: string): PostOffice {
    const o = this.offices.get(id);
    if (!o) throw new HttpError(404, 'Post office not found');
    return o;
  }

  addOffice(input: OfficeInput): PostOffice {
    const name = input.name?.trim();
    if (!input.zipCode || !name)
      throw new HttpError(400, 'zipCode and name are required');
    const country = getCountry(input.country).code;
    const zipCode = normalizePostal(country, input.zipCode);
    this.assertZipFree(country, zipCode);
    this.assertNameFree(name);
    const office: PostOffice = {
      id: randomUUID(),
      country,
      zipCode,
      name,
      ...pickAddress(input),
    };
    this.offices.set(office.id, office);
    return office;
  }

  updateOffice(id: string, input: OfficeInput): PostOffice {
    const office = this.getOffice(id);
    const name = input.name?.trim() ?? office.name;
    if (!name) throw new HttpError(400, 'name cannot be empty');
    if (
      input.country !== undefined &&
      getCountry(input.country).code !== office.country
    ) {
      throw new HttpError(
        400,
        'Country cannot be changed once the post office is added',
      );
    }
    if (
      input.zipCode !== undefined &&
      normalizePostal(office.country, input.zipCode) !== office.zipCode
    ) {
      throw new HttpError(
        400,
        'ZIP code cannot be changed once the post office is added',
      );
    }
    if (name.toLowerCase() !== office.name.toLowerCase())
      this.assertNameFree(name);
    const updated = { ...office, name, ...pickAddress(input) };
    this.offices.set(id, updated);
    return updated;
  }

  removeOffice(id: string): void {
    this.getOffice(id);
    const inUse = [...this.shipments.values()].some(
      (s) => s.originId === id || s.destinationId === id || s.locationId === id,
    );
    if (inUse) throw new HttpError(409, 'Post office still has shipments');
    this.offices.delete(id);
  }

  private assertNameFree(name: string) {
    if (
      [...this.offices.values()].some(
        (o) => o.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new HttpError(409, 'A post office with this name already exists');
    }
  }

  private assertZipFree(country: string, zip: string) {
    if (
      [...this.offices.values()].some(
        (o) => o.country === country && o.zipCode === zip,
      )
    ) {
      throw new HttpError(409, 'ZIP code already exists');
    }
  }

  // ---- Shipments ----
  listShipments(f: ShipmentFilter = {}): Page<Shipment> {
    const page = Math.max(1, Math.floor(f.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(f.pageSize ?? 10)));
    const all = this.allShipments(f);
    return {
      items: all.slice((page - 1) * pageSize, page * pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  /** All shipments matching the filter (no paging), newest first. */
  allShipments(f: ShipmentFilter = {}): Shipment[] {
    const q = f.shipmentNumber?.trim().toLowerCase();
    return [...this.shipments.values()]
      .filter(
        (s) =>
          !f.country || this.offices.get(s.originId)?.country === f.country,
      )
      .filter((s) => !f.status || s.status === f.status)
      .filter((s) => !f.locationId || s.locationId === f.locationId)
      .filter((s) => !f.weightBand || s.weightBand === f.weightBand)
      .filter((s) => !f.type || s.type === f.type)
      .filter((s) => !q || s.shipmentNumber.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getShipment(id: string): Shipment {
    const s = this.shipments.get(id);
    if (!s) throw new HttpError(404, 'Shipment not found');
    return s;
  }

  addShipment(input: ShipmentInput): Shipment {
    const { type, weightKg, originId, destinationId } = input;
    if (!type || !this.master.hasType(type))
      throw new HttpError(400, 'Invalid type');
    this.assertWeight(weightKg);
    if (!originId || !destinationId)
      throw new HttpError(400, 'originId and destinationId are required');
    this.getOffice(originId);
    this.getOffice(destinationId);
    const status = input.status ?? this.master.defaultStatus();
    if (!this.master.hasStatus(status))
      throw new HttpError(400, 'Invalid status');
    const locationId = input.locationId ?? originId;
    this.getOffice(locationId);
    if (input.shipmentNumber)
      throw new HttpError(400, 'Shipment number is generated automatically');
    const number = this.nextNumber(this.getOffice(originId).country); // only created now, at save time
    const now = new Date().toISOString();
    const s: Shipment = {
      id: randomUUID(),
      shipmentNumber: number,
      type,
      status,
      weightKg: weightKg!,
      weightBand: this.master.bandOf(weightKg!),
      originId,
      destinationId,
      locationId,
      createdAt: now,
      updatedAt: now,
    };
    this.shipments.set(s.id, s);
    return s;
  }

  updateShipment(id: string, input: ShipmentInput): Shipment {
    const cur = this.getShipment(id);
    const next = { ...cur };
    if (
      input.shipmentNumber !== undefined &&
      input.shipmentNumber !== cur.shipmentNumber
    ) {
      throw new HttpError(400, 'Shipment number cannot be changed');
    }
    if (input.type !== undefined) {
      if (!this.master.hasType(input.type))
        throw new HttpError(400, 'Invalid type');
      next.type = input.type;
    }
    if (input.status !== undefined) {
      if (!this.master.hasStatus(input.status))
        throw new HttpError(400, 'Invalid status');
      next.status = input.status;
    }
    if (input.weightKg !== undefined) {
      this.assertWeight(input.weightKg);
      next.weightKg = input.weightKg;
      next.weightBand = this.master.bandOf(input.weightKg);
    }
    for (const k of ['originId', 'destinationId', 'locationId'] as const) {
      if (input[k] !== undefined) {
        this.getOffice(input[k]!);
        next[k] = input[k]!;
      }
    }
    next.updatedAt = new Date().toISOString();
    this.shipments.set(id, next);
    return next;
  }

  removeShipment(id: string): void {
    this.getShipment(id);
    this.shipments.delete(id);
  }

  private assertWeight(w: unknown) {
    if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0)
      throw new HttpError(400, 'weightKg must be a positive number');
  }

  /** Shipment number = country code + running number per country, e.g. NL-000001. */
  private seq = new Map<string, number>();
  private nextNumber(country: string): string {
    let n: string;
    do {
      const next = (this.seq.get(country) ?? 0) + 1;
      this.seq.set(country, next);
      n = `${country}-${String(next).padStart(6, '0')}`;
    } while ([...this.shipments.values()].some((s) => s.shipmentNumber === n));
    return n;
  }
}

export function seed(store: Store): void {
  const a = store.addOffice({
    zipCode: '1011AB',
    name: 'Amsterdam Post Office',
    street: 'De Ruijterkade',
    city: 'Amsterdam',
    municipality: 'Amsterdam',
    province: 'Noord-Holland',
    country: 'NL',
    lat: 52.3778,
    lon: 4.9057,
  });
  const b = store.addOffice({
    zipCode: '3011AD',
    name: 'Rotterdam Post Office',
    street: 'Coolsingel',
    city: 'Rotterdam',
    municipality: 'Rotterdam',
    province: 'Zuid-Holland',
    country: 'NL',
    lat: 51.9228,
    lon: 4.4791,
  });
  const c = store.addOffice({
    zipCode: '3511AA',
    name: 'Utrecht Post Office',
    street: 'Zakkendragerssteeg',
    city: 'Utrecht',
    municipality: 'Utrecht',
    province: 'Utrecht',
    country: 'NL',
    lat: 52.0926,
    lon: 5.1155,
  });
  const offices = [a, b, c];
  const statuses = store.master.statuses.map((s) => s.code);
  const weights = [0.2, 0.5, 2, 4.5, 7, 12];
  for (let i = 0; i < 25; i++) {
    const origin = offices[i % 3],
      dest = offices[(i + 1) % 3];
    const status = statuses[i % 3];
    store.addShipment({
      type: i % 2 ? 'PACKAGE' : 'LETTER',
      weightKg: weights[i % weights.length],
      originId: origin.id,
      destinationId: dest.id,
      status,
      locationId: status === statuses[0] ? origin.id : dest.id,
    });
  }
  const d = store.addOffice({
    country: 'IN',
    zipCode: '110001',
    name: 'New Delhi GPO',
    street: 'Baroda House',
    city: 'Central Delhi',
    municipality: 'New Delhi',
    province: 'Delhi',
  });
  const m = store.addOffice({
    country: 'IN',
    zipCode: '400001',
    name: 'Mumbai GPO',
    street: 'Mumbai G.P.O.',
    city: 'Mumbai',
    municipality: 'Mumbai',
    province: 'Maharashtra',
  });
  for (let i = 0; i < 8; i++) {
    const status = statuses[i % 3];
    store.addShipment({
      type: i % 2 ? 'PACKAGE' : 'LETTER',
      weightKg: weights[i % weights.length],
      originId: i % 2 ? d.id : m.id,
      destinationId: i % 2 ? m.id : d.id,
      status,
      locationId:
        status === statuses[0] ? (i % 2 ? d.id : m.id) : i % 2 ? m.id : d.id,
    });
  }
}
