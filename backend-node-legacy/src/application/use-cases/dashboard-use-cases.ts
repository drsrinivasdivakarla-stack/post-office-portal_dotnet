import { DataStore } from '../ports/data-store.js';

export class DashboardUseCases {
  constructor(private readonly store: DataStore) {}

  getStats(country?: string) {
    return this.store.stats(country);
  }
}
