import { Page, PostOffice, Shipment } from '../domain/models.js';
import { PageDto } from './common.dto.js';
import { PostOfficeDto } from './post-office.dto.js';
import { ShipmentDto } from './shipment.dto.js';

export function toPostOfficeDto(office: PostOffice): PostOfficeDto {
  return {
    id: office.id,
    country: office.country,
    zipCode: office.zipCode,
    name: office.name,
    ...(office.street !== undefined ? { street: office.street } : {}),
    ...(office.city !== undefined ? { city: office.city } : {}),
    ...(office.municipality !== undefined
      ? { municipality: office.municipality }
      : {}),
    ...(office.province !== undefined ? { province: office.province } : {}),
    ...(office.lat !== undefined ? { lat: office.lat } : {}),
    ...(office.lon !== undefined ? { lon: office.lon } : {}),
  };
}

export function toShipmentDto(shipment: Shipment): ShipmentDto {
  return {
    id: shipment.id,
    shipmentNumber: shipment.shipmentNumber,
    type: shipment.type,
    status: shipment.status,
    weightKg: shipment.weightKg,
    weightBand: shipment.weightBand,
    originId: shipment.originId,
    destinationId: shipment.destinationId,
    locationId: shipment.locationId,
    createdAt: shipment.createdAt,
    updatedAt: shipment.updatedAt,
  };
}

export function toShipmentPageDto(page: Page<Shipment>): PageDto<ShipmentDto> {
  return {
    items: page.items.map(toShipmentDto),
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
  };
}
