/** @deprecated Import the in-memory domain implementation directly. */
export { Store, pickAddress, seed } from './infrastructure/memory/store.js';
export type {
  OfficeInput,
  ShipmentInput,
} from './application/ports/data-store.js';
export { HttpError } from './domain/errors.js';
