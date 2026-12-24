// Types, statuses and weight bands are admin-configurable (see master.ts), so they are plain codes here.
export type ShipmentType = string;
export type ShipmentStatus = string;
export type WeightBand = string;

export interface PostOffice {
  id: string;
  country: string; // ISO code, default NL
  zipCode: string; // unique per country
  name: string;
  street?: string;
  city?: string;
  municipality?: string;
  province?: string;
  lat?: number;
  lon?: number;
}

export interface Shipment {
  id: string;
  shipmentNumber: string; // unique
  type: ShipmentType;
  status: ShipmentStatus;
  weightKg: number;
  weightBand: WeightBand;
  originId: string; // post office
  destinationId: string; // post office
  locationId: string; // post office currently holding the shipment
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentFilter {
  status?: ShipmentStatus;
  locationId?: string;
  weightBand?: WeightBand;
  type?: ShipmentType;
  country?: string; // country of the origin post office
  shipmentNumber?: string;
  page?: number;
  pageSize?: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
