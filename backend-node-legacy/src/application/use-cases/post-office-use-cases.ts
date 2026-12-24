import { DataStore, OfficeInput } from '../ports/data-store.js';

/** Post office application operations, independent of HTTP and database details. */
export class PostOfficeUseCases {
  constructor(private readonly store: DataStore) {}

  list(country?: string) {
    return this.store.listOffices(country);
  }
  get(id: string) {
    return this.store.getOffice(id);
  }
  create(input: OfficeInput) {
    return this.store.addOffice(input);
  }
  update(id: string, input: OfficeInput) {
    return this.store.updateOffice(id, input);
  }
  remove(id: string) {
    return this.store.removeOffice(id);
  }
}
