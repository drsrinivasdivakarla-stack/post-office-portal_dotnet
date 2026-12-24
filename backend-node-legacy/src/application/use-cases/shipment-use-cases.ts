import { DataStore, ShipmentInput } from '../ports/data-store.js';
import { HttpError } from '../../domain/errors.js';
import { ShipmentFilter } from '../../domain/models.js';

/** Shipment application operations. The HTTP layer does not access persistence directly. */
export class ShipmentUseCases {
  constructor(private readonly store: DataStore) {}

  async list(filter: ShipmentFilter) {
    const master = await this.store.getMaster();
    if (filter.status && !master.hasStatus(filter.status))
      throw new HttpError(400, 'Invalid status');
    if (filter.type && !master.hasType(filter.type))
      throw new HttpError(400, 'Invalid type');
    if (filter.weightBand && !master.hasBand(filter.weightBand))
      throw new HttpError(400, 'Invalid weightBand');
    return this.store.listShipments(filter);
  }

  get(id: string) {
    return this.store.getShipment(id);
  }
  create(input: ShipmentInput) {
    return this.store.addShipment(input);
  }
  update(id: string, input: ShipmentInput) {
    return this.store.updateShipment(id, input);
  }
  remove(id: string) {
    return this.store.removeShipment(id);
  }
}
