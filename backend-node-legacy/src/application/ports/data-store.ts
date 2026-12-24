import { CountryConfig } from '../../countries.js';
import { MasterData, MasterKind } from '../../domain/master.js';
import {
  Page,
  PostOffice,
  Shipment,
  ShipmentFilter,
} from '../../domain/models.js';

/** Application-facing persistence contract, implemented by infrastructure adapters. */
export interface DataStore {
  readonly mode: 'memory' | 'postgres';
  init(): Promise<void>;

  listOffices(country?: string): Promise<PostOffice[]>;
  getOffice(id: string): Promise<PostOffice>;
  addOffice(input: OfficeInput): Promise<PostOffice>;
  updateOffice(id: string, input: OfficeInput): Promise<PostOffice>;
  removeOffice(id: string): Promise<void>;

  listShipments(filter: ShipmentFilter): Promise<Page<Shipment>>;
  getShipment(id: string): Promise<Shipment>;
  addShipment(input: ShipmentInput): Promise<Shipment>;
  updateShipment(id: string, input: ShipmentInput): Promise<Shipment>;
  removeShipment(id: string): Promise<void>;

  getMaster(): Promise<MasterData>;
  updateMaster(kind: MasterKind, items: unknown): Promise<void>;
  countryAdded(country: CountryConfig): Promise<void>;
  countryRemoved(code: string): Promise<void>;
  stats(country?: string): Promise<Stats>;
}

export interface OfficeInput {
  zipCode?: string;
  name?: string;
  country?: string;
  street?: string;
  city?: string;
  municipality?: string;
  province?: string;
  lat?: number;
  lon?: number;
}

export interface ShipmentInput {
  shipmentNumber?: string;
  type?: Shipment['type'];
  status?: Shipment['status'];
  weightKg?: number;
  originId?: string;
  destinationId?: string;
  locationId?: string;
}

export interface Bucket {
  key: string;
  count: number;
}
export type Stats = ReturnType<typeof buildStats>;

/** Dashboard summary calculation is application-level and storage independent. */
export function buildStats(
  master: MasterData,
  officesInScope: PostOffice[],
  allOffices: PostOffice[],
  shipments: Shipment[],
) {
  const count = (
    keys: string[],
    pick: (shipment: Shipment) => string,
  ): Bucket[] =>
    keys.map((key) => ({
      key,
      count: shipments.filter((shipment) => pick(shipment) === key).length,
    }));
  const zips = new Map(allOffices.map((office) => [office.id, office.zipCode]));
  const routes = new Map<string, number>();
  for (const shipment of shipments) {
    const route = `${zips.get(shipment.originId)} → ${zips.get(shipment.destinationId)}`;
    routes.set(route, (routes.get(route) ?? 0) + 1);
  }
  return {
    total: shipments.length,
    offices: officesInScope.length,
    delivered: shipments.filter((shipment) => master.isFinal(shipment.status))
      .length,
    inTransit: shipments.filter((shipment) => !master.isFinal(shipment.status))
      .length,
    byStatus: count(
      master.statuses.map((item) => item.code),
      (shipment) => shipment.status,
    ),
    byType: count(
      master.types.map((item) => item.code),
      (shipment) => shipment.type,
    ),
    byWeightBand: count(
      master.weightBands.map((item) => item.code),
      (shipment) => shipment.weightBand,
    ),
    byLocation: officesInScope.map((office) => ({
      key: `${office.zipCode} - ${office.name}`,
      count: shipments.filter((shipment) => shipment.locationId === office.id)
        .length,
    })),
    byRoute: [...routes]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    avgWeightKg: shipments.length
      ? Math.round(
          (shipments.reduce((total, shipment) => total + shipment.weightKg, 0) /
            shipments.length) *
            10,
        ) / 10
      : 0,
    recent: shipments.slice(0, 5),
  };
}
