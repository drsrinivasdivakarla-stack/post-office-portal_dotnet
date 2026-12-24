/** @deprecated Import the application port or infrastructure adapter directly. */
export {
  DataStore,
  buildStats,
  Bucket,
  Stats,
} from './application/ports/data-store.js';
export { MemoryStore } from './infrastructure/memory/memory-store.js';
