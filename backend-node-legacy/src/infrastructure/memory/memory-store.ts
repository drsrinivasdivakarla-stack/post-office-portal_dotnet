import {
  DataStore,
  buildStats,
  OfficeInput,
  ShipmentInput,
} from '../../application/ports/data-store.js';
import { MasterKind } from '../../domain/master.js';
import { ShipmentFilter } from '../../domain/models.js';
import { Store } from './store.js';

/** In-memory adapter for the application persistence port. */
export class MemoryStore implements DataStore {
  readonly mode = 'memory' as const;

  constructor(public readonly store: Store) {}

  async init() {}
  async listOffices(country?: string) {
    return this.store.listOffices(country);
  }
  async getOffice(id: string) {
    return this.store.getOffice(id);
  }
  async addOffice(input: OfficeInput) {
    return this.store.addOffice(input);
  }
  async updateOffice(id: string, input: OfficeInput) {
    return this.store.updateOffice(id, input);
  }
  async removeOffice(id: string) {
    this.store.removeOffice(id);
  }

  async listShipments(filter: ShipmentFilter) {
    return this.store.listShipments(filter);
  }
  async getShipment(id: string) {
    return this.store.getShipment(id);
  }
  async addShipment(input: ShipmentInput) {
    return this.store.addShipment(input);
  }
  async updateShipment(id: string, input: ShipmentInput) {
    return this.store.updateShipment(id, input);
  }
  async removeShipment(id: string) {
    this.store.removeShipment(id);
  }

  async getMaster() {
    return this.store.master;
  }
  async updateMaster(kind: MasterKind, items: unknown) {
    this.store.updateMaster(kind, items);
  }
  async countryAdded() {}
  async countryRemoved() {}

  async stats(country?: string) {
    return buildStats(
      this.store.master,
      this.store.listOffices(country),
      this.store.listOffices(),
      this.store.allShipments({ country }),
    );
  }
}
