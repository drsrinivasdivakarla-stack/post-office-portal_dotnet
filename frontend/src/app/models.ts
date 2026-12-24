export type ShipmentType = string;
export type ShipmentStatus = string;
export type WeightBand = string;

export interface TypeItem { code?: string; label: string; }
export interface StatusItem { code?: string; label: string; final: boolean; }
export interface BandItem { code?: string; label: string; maxKg: number | null; inclusive: boolean; }
export interface MasterData { types: TypeItem[]; statuses: StatusItem[]; weightBands: BandItem[]; }
export type MasterKind = keyof MasterData;

export interface PostOffice {
  id: string; zipCode: string; name: string;
  street?: string; city?: string; municipality?: string; province?: string; country?: string;
  lat?: number; lon?: number;
}
export interface Country {
  code: string; name: string; postalLabel: string; example: string;
  pattern: string; hasLookup: boolean; isDefault: boolean; provider?: string | null; builtin?: boolean;
}

export interface Shipment {
  id: string;
  shipmentNumber: string;
  type: ShipmentType;
  status: ShipmentStatus;
  weightKg: number;
  weightBand: WeightBand;
  originId: string;
  destinationId: string;
  locationId: string;
}

export type ShipmentInput = Partial<Omit<Shipment, 'id' | 'weightBand'>>;

export interface Page<T> { items: T[]; total: number; page: number; pageSize: number; }

export interface ShipmentQuery {
  status?: string; locationId?: string; weightBand?: string; type?: string;
  shipmentNumber?: string; page: number; pageSize: number;
}
