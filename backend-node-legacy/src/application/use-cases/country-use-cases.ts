import { DataStore } from '../ports/data-store.js';
import {
  COUNTRIES,
  CountryDraft,
  DEFAULT_COUNTRY,
  addCountry,
  getCountry,
  lookupPostal,
  removeCountry,
  suggestCountry,
} from '../../countries.js';
import { HttpError } from '../../domain/errors.js';

export class CountryUseCases {
  constructor(private readonly store: DataStore) {}

  list() {
    return Object.values(COUNTRIES).map((country) => ({
      code: country.code,
      name: country.name,
      postalLabel: country.postalLabel,
      example: country.example,
      pattern: country.pattern.source,
      hasLookup: !!country.lookup,
      isDefault: country.code === DEFAULT_COUNTRY,
      provider: country.provider ?? null,
      builtin: !!country.builtin,
    }));
  }

  suggest(code: string) {
    return suggestCountry(code);
  }
  lookup(country: string, zip: string) {
    return lookupPostal(country, zip);
  }

  async add(input: Partial<CountryDraft> & { code?: string }) {
    const country = addCountry(input);
    try {
      await this.store.countryAdded(country);
    } catch (error) {
      removeCountry(country.code);
      throw error;
    }
    return { code: country.code, name: country.name };
  }

  async remove(rawCode: string) {
    const code = rawCode.toUpperCase();
    if (getCountry(code).builtin)
      throw new HttpError(400, 'Built-in countries cannot be removed');
    if ((await this.store.listOffices(code)).length)
      throw new HttpError(409, 'This country still has post offices');
    await this.store.countryRemoved(code);
    removeCountry(code);
  }
}
