import { ShipmentStatus, ShipmentType } from '../domain/models.js';

export interface ShipmentDto {
  id: string;
  shipmentNumber: string;
  type: ShipmentType;
  status: ShipmentStatus;
  weightKg: number;
  weightBand: string;
  originId: string;
  destinationId: string;
  locationId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateShipmentDto {
  shipmentNumber?: string;
  type?: ShipmentType;
  status?: ShipmentStatus;
  weightKg?: number;
  originId?: string;
  destinationId?: string;
  locationId?: string;
}

export type UpdateShipmentDto = CreateShipmentDto;
