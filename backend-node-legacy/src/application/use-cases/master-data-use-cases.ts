import { DataStore } from '../ports/data-store.js';
import { MasterKind } from '../../domain/master.js';

export class MasterDataUseCases {
  constructor(private readonly store: DataStore) {}

  async list() {
    return (await this.store.getMaster()).all();
  }

  async replace(kind: MasterKind, items: unknown) {
    await this.store.updateMaster(kind, items);
    return (await this.store.getMaster()).all();
  }
}
